(() => {
  // One design unit = page width / 960 (the boards are 960 wide). Measured
  // without the scrollbar so layouts match the boards exactly. Narrow screens
  // use the fixed value from the stylesheet.
  function syncDesignUnit() {
    const root = document.documentElement;
    const width = root.clientWidth;
    if (width > 700) {
      root.style.setProperty("--u-view", `${width / 960}px`);
    } else {
      root.style.removeProperty("--u-view");
    }
  }
  syncDesignUnit();
  window.addEventListener("resize", syncDesignUnit);
  // The scrollbar appearing or disappearing changes the width without a resize event.
  if ("ResizeObserver" in window) {
    new ResizeObserver(syncDesignUnit).observe(document.documentElement);
  }

  const PRODUCTS = window.SOFTVEIL_PRODUCTS || [];
  const STORAGE_KEY = "softveil_store_state_v1";
  const NOTES_STORAGE_PREFIX = "softveil_notes_";
  const FREE_SHIPPING_THRESHOLD = 75;

  const DEFAULT_STATE = {
    route: "home",
    shopCategory: "all",
    shopSort: "featured",
    cart: [],
    account: null, // { uid, name, email, notes, provider }
    savedIds: [],
    orders: []
  };

  let state = loadState();
  let activeProduct = null;
  let homeStorySlide = 0;
  let activeSizeIdx = 0;
  let activeQty = 1;
  const DEFAULT_TITLE = "Softveil — the quiet ritual of skincare";
  const ROUTES = ["home", "shop", "about", "account", "cart", "product"];
  let authMode = "signin";
  let toastTimer = null;

  // =========================================================================
  // Persistence
  // =========================================================================
  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULT_STATE };
      const parsed = JSON.parse(raw);
      return {
        ...DEFAULT_STATE,
        ...parsed,
        cart: Array.isArray(parsed.cart) ? parsed.cart : [],
        savedIds: Array.isArray(parsed.savedIds) ? parsed.savedIds : [],
        orders: Array.isArray(parsed.orders) ? parsed.orders : []
      };
    } catch {
      return { ...DEFAULT_STATE };
    }
  }

  function saveState() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          cart: state.cart,
          account: state.account,
          savedIds: state.savedIds,
          orders: state.orders
        })
      );
    } catch {
      // Ignore storage quota / private mode errors
    }
  }

  const STORY_SLIDES = [
    [
      "Softveil is built around the quiet ritual of skincare. We create everyday essentials designed to work together as one routine, with a focus on caring for your skin and making more considered choices about what goes into each product and its packaging."
    ],
    [
      "Our collection is made for people of different ages, skin types, and levels of experience with skincare. Used together, the products are designed to boost hydration and radiance, smooth the look of uneven texture, support firmness and elasticity, and soften the appearance of fine lines and wrinkles.",
      "From the first cleanse to the last layer of moisture, each step has a purpose, make care kind."
    ]
  ];

  // =========================================================================
  // Routing / Tab Switching
  // =========================================================================
  function parseHash() {
    const raw = window.location.hash.replace(/^#/, "").toLowerCase();
    const [route, slug] = raw.split("/");
    if (route === "product" && slug && getProductBySlug(slug)) {
      return { route, slug };
    }
    if (ROUTES.includes(route) && route !== "product") {
      return { route, slug: null };
    }
    return { route: "home", slug: null };
  }

  function setRoute(route, pushHash = true, slug = null) {
    if (!ROUTES.includes(route)) route = "home";
    if (route === "product") {
      activeProduct = getProductBySlug(slug);
      if (!activeProduct) route = "home";
    }
    state.route = route;
    document.body.dataset.route = route;

    closeSearchOverlay();
    closeCartDrawer();

    if (pushHash) {
      const targetHash =
        route === "product" ? `#product/${activeProduct.slug}` : `#${route}`;
      if (window.location.hash !== targetHash) {
        window.history.pushState(null, "", targetHash);
      }
    }

    document.querySelectorAll(".view").forEach((el) => {
      const isTarget = el.id === `view-${route}`;
      el.hidden = !isTarget;
      el.classList.toggle("active", isTarget);
    });

    const nav = document.getElementById("site-nav");
    nav.classList.toggle("nav-solid", route !== "home");

    document.querySelectorAll(".nav-link[data-route]").forEach((btn) => {
      const isActive =
        btn.dataset.route === route || (route === "product" && btn.dataset.route === "shop");
      btn.classList.toggle("active", isActive);
    });

    document.title = DEFAULT_TITLE;
    if (route === "home") requestAnimationFrame(syncBestsellersArrows);
    if (route === "product") renderProductPage();
    if (route === "shop") renderShopGrid();
    if (route === "cart") renderCartPage();
    if (route === "account") renderAccountView();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function setAuthMode(mode) {
    authMode = mode === "register" ? "register" : "signin";
    document.querySelectorAll(".auth-tab").forEach((t) => {
      const active = t.dataset.authMode === authMode;
      t.classList.toggle("active", active);
      t.setAttribute("aria-selected", String(active));
    });
    const isRegister = authMode === "register";
    document.getElementById("auth-name-field").hidden = !isRegister;
    document.getElementById("auth-password").autocomplete = isRegister
      ? "new-password"
      : "current-password";
    document.getElementById("auth-submit-btn").textContent = isRegister
      ? "CREATE ACCOUNT"
      : "SIGN IN";
    setAuthFeedback({});
  }

  // =========================================================================
  // Helpers
  // =========================================================================
  function formatMoney(amount) {
    return `$${Number(amount).toFixed(2)}`;
  }

  function formatStars(count) {
    return "★".repeat(Math.max(1, Math.min(5, count || 5)));
  }

  function showToast(message) {
    const toast = document.getElementById("toast");
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.hidden = true;
    }, 2500);
  }

  function getProductById(id) {
    return PRODUCTS.find((p) => p.id === id) || null;
  }

  function getProductBySlug(slug) {
    return PRODUCTS.find((p) => p.slug === slug) || null;
  }

  function formatSize(label) {
    return String(label || "").toLowerCase().replace(/\s+/g, "");
  }

  function toTitleCase(text) {
    return text.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
  }

  // =========================================================================
  // Product Grids (Home & Shop)
  // =========================================================================
  function createProductCard(product) {
    const card = document.createElement("article");
    card.className = "product-card";
    card.tabIndex = 0;
    card.setAttribute("role", "button");
    card.setAttribute("aria-label", `${product.name}, ${formatMoney(product.price)}`);

    const media = document.createElement("div");
    media.className = "product-card-media";
    if (product.image) {
      const img = document.createElement("img");
      img.src = product.image;
      img.alt = product.name;
      media.appendChild(img);
    } else {
      const hint = document.createElement("span");
      hint.className = "product-card-placeholder-hint";
      hint.textContent = "VIEW DETAILS";
      media.appendChild(hint);
    }

    const footer = document.createElement("div");
    footer.className = "product-card-footer";

    const meta = document.createElement("div");
    meta.className = "product-card-meta";

    const stars = document.createElement("div");
    stars.className = "rating";
    stars.setAttribute("aria-label", `Rated ${product.rating.toFixed(1)} out of 5`);
    const starGlyphs = document.createElement("span");
    starGlyphs.className = "stars stars-partial";
    starGlyphs.style.setProperty("--rating-pct", `${(product.rating / 5) * 100}%`);
    starGlyphs.textContent = "★★★★★";
    starGlyphs.setAttribute("aria-hidden", "true");
    const ratingValue = document.createElement("span");
    ratingValue.className = "rating-value";
    ratingValue.textContent = product.rating.toFixed(1);
    ratingValue.setAttribute("aria-hidden", "true");
    stars.appendChild(starGlyphs);
    stars.appendChild(ratingValue);

    const title = document.createElement("h2");
    title.className = "product-card-title";
    title.textContent = product.name;

    meta.appendChild(stars);
    meta.appendChild(title);

    const quick = document.createElement("div");
    quick.className = "product-card-quick";

    const price = document.createElement("span");
    price.className = "product-card-price";
    price.textContent = `$${product.price}`;

    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = "quick-add-btn";
    addBtn.textContent = "+ ADD";
    addBtn.setAttribute("aria-label", `Add ${product.name} to cart`);
    addBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const defaultSize = product.sizes[0];
      addToCart(product.id, defaultSize.label, defaultSize.price, 1);
      showToast(`Added ${toTitleCase(product.name)} to bag`);
    });

    quick.appendChild(price);
    quick.appendChild(addBtn);

    footer.appendChild(meta);
    media.appendChild(quick);

    card.appendChild(media);
    card.appendChild(footer);

    card.addEventListener("click", () => openProductPage(product.id));
    card.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openProductPage(product.id);
      }
    });

    return card;
  }

  const BESTSELLER_ORDER = [
    "cleansing-balm",
    "eye-cream",
    "daily-moisturiser",
    "toner",
    "serum",
    "lip-balm"
  ];

  function createBestsellerCard(product) {
    const card = document.createElement("article");
    card.className = "bestseller-card";
    card.tabIndex = 0;
    card.setAttribute("role", "button");
    card.setAttribute("aria-label", `${product.name}, ${formatMoney(product.price)}`);

    const media = document.createElement("div");
    media.className = "bestseller-media";
    if (product.image) {
      const img = document.createElement("img");
      img.src = product.image;
      img.alt = product.name;
      media.appendChild(img);
    }

    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = "bestseller-hover-bar";
    addBtn.textContent = "ADD TO BAG (+)";
    addBtn.setAttribute("aria-label", `Add ${product.name} to bag`);
    addBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const defaultSize = product.sizes[0];
      addToCart(product.id, defaultSize.label, defaultSize.price, 1);
      showToast(`Added ${toTitleCase(product.name)} to bag`);
    });
    media.appendChild(addBtn);

    const caption = document.createElement("div");
    caption.className = "bestseller-caption";

    const title = document.createElement("h3");
    title.className = "bestseller-title";
    title.textContent = product.name;

    const subtitle = document.createElement("p");
    subtitle.className = "bestseller-subtitle";
    subtitle.textContent = product.subtitle || product.categoryLabel;

    caption.appendChild(title);
    caption.appendChild(subtitle);

    card.appendChild(media);
    card.appendChild(caption);

    card.addEventListener("click", () => openProductPage(product.id));
    card.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openProductPage(product.id);
      }
    });

    return card;
  }

  function syncBestsellersArrows() {
    const track = document.getElementById("home-bestsellers-track");
    const prevBtn = document.getElementById("bestsellers-prev");
    const nextBtn = document.getElementById("bestsellers-next");
    if (!track || !prevBtn || !nextBtn) return;

    const maxScroll = Math.max(0, track.scrollWidth - track.clientWidth);
    prevBtn.hidden = track.scrollLeft <= 4;
    nextBtn.hidden = track.scrollLeft >= maxScroll - 4;
  }

  function renderHomeBestsellers() {
    const track = document.getElementById("home-bestsellers-track");
    if (!track) return;
    track.innerHTML = "";
    const ordered = BESTSELLER_ORDER.map((id) => getProductById(id)).filter(Boolean);
    ordered.forEach((product) => track.appendChild(createBestsellerCard(product)));
    requestAnimationFrame(syncBestsellersArrows);
  }

  function renderHomeStory() {
    const body = document.getElementById("home-story-body");
    const btn = document.getElementById("home-story-toggle");
    if (!body || !btn) return;
    const paragraphs = STORY_SLIDES[homeStorySlide] || STORY_SLIDES[0];
    body.innerHTML = "";
    paragraphs.forEach((text) => {
      const p = document.createElement("p");
      p.textContent = text;
      body.appendChild(p);
    });
    const isSecond = homeStorySlide === 1;
    btn.textContent = isSecond ? "‹" : "›";
    btn.setAttribute(
      "aria-label",
      isSecond ? "Previous brand story slide" : "Next brand story slide"
    );
  }

  function renderShopGrid() {
    const grid = document.getElementById("shop-product-grid");
    let items = [...PRODUCTS];

    if (state.shopCategory !== "all") {
      items = items.filter((p) => p.category === state.shopCategory);
    }

    if (state.shopSort === "price-asc") {
      items.sort((a, b) => a.price - b.price);
    } else if (state.shopSort === "price-desc") {
      items.sort((a, b) => b.price - a.price);
    } else if (state.shopSort === "name-asc") {
      items.sort((a, b) => a.name.localeCompare(b.name));
    }

    grid.innerHTML = "";
    items.forEach((product, idx) => {
      grid.appendChild(createProductCard(product));
      if (idx === 2 && items.length > 3) {
        const plus = document.createElement("span");
        plus.className = "shop-row-plus";
        plus.setAttribute("aria-hidden", "true");
        plus.textContent = "+";
        grid.appendChild(plus);
      }
    });
  }

  // =========================================================================
  // Dedicated Product Pages (#product/<slug>)
  // =========================================================================
  function openProductPage(productId) {
    const product = getProductById(productId);
    if (!product) return;
    activeSizeIdx = 0;
    activeQty = 1;
    setRoute("product", true, product.slug);
  }

  // Product page images: page 1 is the main render, page 2 the front-minimal render.
  function renderProductGallery(product) {
    const media = document.getElementById("product-page-media");
    media.innerHTML = "";
    const name = toTitleCase(product.name);
    const pages = [
      { src: product.image, alt: name },
      { src: product.imageFront, alt: `${name}, front view` }
    ].filter((page) => page.src);
    if (!pages.length) return;

    const track = document.createElement("div");
    track.className = "gallery-track";
    pages.forEach((page, idx) => {
      const img = document.createElement("img");
      img.src = page.src;
      img.alt = page.alt;
      img.className = "gallery-slide";
      if (idx > 0) img.loading = "lazy";
      track.appendChild(img);
    });
    media.appendChild(track);
    if (pages.length < 2) return;

    const dots = document.createElement("div");
    dots.className = "gallery-dots";
    const goTo = (idx) => {
      track.scrollTo({ left: idx * track.clientWidth, behavior: "smooth" });
    };
    const makeArrow = (dir) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `gallery-arrow gallery-arrow-${dir}`;
      btn.setAttribute("aria-label", dir === "prev" ? "Previous image" : "Next image");
      btn.innerHTML =
        dir === "prev"
          ? '<svg viewBox="0 0 10 18" aria-hidden="true"><path d="M8.5 1.5 1.5 9l7 7.5" /></svg>'
          : '<svg viewBox="0 0 10 18" aria-hidden="true"><path d="M1.5 1.5 8.5 9l-7 7.5" /></svg>';
      btn.addEventListener("click", () => {
        const current = Math.round(track.scrollLeft / track.clientWidth);
        goTo(Math.max(0, Math.min(pages.length - 1, current + (dir === "prev" ? -1 : 1))));
      });
      return btn;
    };
    const prev = makeArrow("prev");
    const next = makeArrow("next");

    const dotButtons = pages.map((page, idx) => {
      const dot = document.createElement("button");
      dot.type = "button";
      dot.className = "gallery-dot";
      dot.setAttribute("aria-label", `Show image ${idx + 1} of ${pages.length}`);
      dot.addEventListener("click", () => goTo(idx));
      dots.appendChild(dot);
      return dot;
    });

    const sync = () => {
      const current = Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
      dotButtons.forEach((dot, idx) => dot.classList.toggle("active", idx === current));
      prev.hidden = current === 0;
      next.hidden = current === pages.length - 1;
    };
    track.addEventListener("scroll", () => requestAnimationFrame(sync));

    media.appendChild(prev);
    media.appendChild(next);
    media.appendChild(dots);
    sync();
  }

  function renderProductPage() {
    const product = activeProduct;
    if (!product) return;

    renderProductGallery(product);

    const displayName = toTitleCase(product.name);
    document.getElementById("product-page-title").textContent = displayName;
    document.getElementById("product-page-desc").textContent = product.description;
    document.title = `${displayName} — Softveil`;

    renderProductVariants();
    updateProductQtyDisplay();
    renderRelatedProducts();
  }

  function renderProductVariants() {
    if (!activeProduct) return;
    const selected = activeProduct.sizes[activeSizeIdx] || activeProduct.sizes[0];
    document.getElementById("product-page-price").textContent = formatMoney(selected.price);
    document.getElementById("product-page-size").textContent = formatSize(selected.label);
  }

  function updateProductQtyDisplay() {
    document.getElementById("product-qty-value").textContent = String(activeQty);
  }

  function syncTrackArrows(trackId, prevId, nextId) {
    const track = document.getElementById(trackId);
    const prevBtn = document.getElementById(prevId);
    const nextBtn = document.getElementById(nextId);
    if (!track || !prevBtn || !nextBtn) return;
    const maxScroll = Math.max(0, track.scrollWidth - track.clientWidth);
    prevBtn.hidden = track.scrollLeft <= 4;
    nextBtn.hidden = track.scrollLeft >= maxScroll - 4;
  }

  function syncRelatedArrows() {
    syncTrackArrows("product-related-track", "related-prev", "related-next");
  }

  function renderRelatedProducts() {
    const track = document.getElementById("product-related-track");
    if (!track || !activeProduct) return;
    track.innerHTML = "";
    track.scrollLeft = 0;
    BESTSELLER_ORDER.map((id) => getProductById(id))
      .filter(Boolean)
      .forEach((product) => track.appendChild(createBestsellerCard(product)));
    requestAnimationFrame(syncRelatedArrows);
  }

  // =========================================================================
  // Search Dropdown (top-right)
  // =========================================================================
  function openSearchOverlay() {
    closeCartDrawer();
    const input = document.getElementById("search-input");
    document.getElementById("search-dropdown").hidden = false;
    document.getElementById("search-dropdown-backdrop").hidden = false;
    document.getElementById("nav-search").setAttribute("aria-expanded", "true");
    renderSearchResults(input.value);
    setTimeout(() => input.focus(), 30);
  }

  function closeSearchOverlay() {
    document.getElementById("search-dropdown").hidden = true;
    document.getElementById("search-dropdown-backdrop").hidden = true;
    document.getElementById("nav-search").setAttribute("aria-expanded", "false");
  }

  function getSearchMatches(query) {
    return PRODUCTS.filter(
      (p) =>
        p.name.toLowerCase().includes(query) ||
        p.categoryLabel.toLowerCase().includes(query) ||
        p.description.toLowerCase().includes(query)
    );
  }

  function renderSearchResults(rawQuery) {
    const resultsEl = document.getElementById("search-results");
    const suggestionsEl = document.getElementById("search-suggestions-block");
    const query = (rawQuery || "").trim().toLowerCase();

    resultsEl.innerHTML = "";
    if (!query) {
      suggestionsEl.hidden = false;
      resultsEl.hidden = true;
      return;
    }
    suggestionsEl.hidden = true;
    resultsEl.hidden = false;

    const matches = getSearchMatches(query);
    if (!matches.length) {
      const empty = document.createElement("p");
      empty.className = "empty-state-note";
      empty.textContent = `No formulations matched "${rawQuery}".`;
      resultsEl.appendChild(empty);
      return;
    }

    matches.forEach((product) => {
      const row = document.createElement("div");
      row.className = "search-result-row";
      row.tabIndex = 0;

      const left = document.createElement("div");
      left.className = "search-result-left";

      const thumb = document.createElement("div");
      thumb.className = "thumb-placeholder";
      if (product.image) {
        const img = document.createElement("img");
        img.src = product.image;
        img.alt = product.name;
        thumb.appendChild(img);
      } else {
        thumb.textContent = "IMG";
      }

      const info = document.createElement("div");
      info.innerHTML = `
        <div class="product-card-title">${product.name}</div>
        <div class="stars" style="font-size:0.7rem;margin-top:3px;">${formatStars(product.rating)} · ${formatMoney(product.price)}</div>
      `;

      left.appendChild(thumb);
      left.appendChild(info);

      const addBtn = document.createElement("button");
      addBtn.type = "button";
      addBtn.className = "quick-add-btn";
      addBtn.textContent = "+ ADD";
      addBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        const def = product.sizes[0];
        addToCart(product.id, def.label, def.price, 1);
        showToast(`Added ${product.name} to cart`);
      });

      row.appendChild(left);
      row.appendChild(addBtn);

      row.addEventListener("click", () => {
        closeSearchOverlay();
        openProductPage(product.id);
      });
      row.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          closeSearchOverlay();
          openProductPage(product.id);
        }
      });

      resultsEl.appendChild(row);
    });
  }

  // =========================================================================
  // Cart & Checkout
  // =========================================================================
  function getCartCount() {
    return state.cart.reduce((sum, item) => sum + item.qty, 0);
  }

  function getCartSubtotal() {
    return state.cart.reduce((sum, item) => sum + item.price * item.qty, 0);
  }

  function syncCartBadges() {
    const count = getCartCount();
    document.getElementById("cart-count").textContent = String(count);
    document.getElementById("drawer-cart-count").textContent = String(count);
    document.getElementById("drawer-cart-noun").textContent = count === 1 ? "item" : "items";
    const pageCount = document.getElementById("cart-page-count");
    if (pageCount) pageCount.textContent = String(count);
  }

  function syncAllCartViews() {
    syncCartBadges();
    renderCartDrawer();
    renderCartPage();
  }

  function addToCart(productId, sizeLabel, price, qty) {
    const existing = state.cart.find(
      (item) => item.productId === productId && item.size === sizeLabel
    );
    if (existing) {
      existing.qty += qty;
    } else {
      state.cart.push({ productId, size: sizeLabel, price, qty });
    }
    saveState();
    syncAllCartViews();
  }

  function updateCartItemQty(index, delta) {
    const item = state.cart[index];
    if (!item) return;
    item.qty += delta;
    if (item.qty <= 0) {
      state.cart.splice(index, 1);
    }
    saveState();
    syncAllCartViews();
  }

  function removeCartItem(index) {
    state.cart.splice(index, 1);
    saveState();
    syncAllCartViews();
  }

  function renderCartPage() {
    const emptyEl = document.getElementById("cart-page-empty");
    const layoutEl = document.getElementById("cart-page-layout");
    const itemsEl = document.getElementById("cart-page-items");
    if (!emptyEl || !layoutEl || !itemsEl) return;

    itemsEl.innerHTML = "";
    if (!state.cart.length) {
      emptyEl.hidden = false;
      layoutEl.hidden = true;
      return;
    }

    emptyEl.hidden = true;
    layoutEl.hidden = false;

    state.cart.forEach((item, index) => {
      const product = getProductById(item.productId);
      if (!product) return;

      const card = document.createElement("article");
      card.className = "cart-page-item";

      const thumb = document.createElement("div");
      thumb.className = "cart-page-thumb";
      if (product.image) {
        const img = document.createElement("img");
        img.src = product.image;
        img.alt = product.name;
        thumb.appendChild(img);
      }
      thumb.addEventListener("click", () => openProductPage(product.id));

      const details = document.createElement("div");

      const title = document.createElement("h2");
      title.className = "cart-page-item-title";
      title.textContent = product.name;
      title.addEventListener("click", () => openProductPage(product.id));

      const meta = document.createElement("p");
      meta.className = "cart-page-item-meta";
      meta.textContent = `${item.size} · ${formatMoney(item.price)} each`;

      const actions = document.createElement("div");
      actions.className = "cart-page-item-actions";

      const stepper = document.createElement("div");
      stepper.className = "cart-qty-mini";

      const minus = document.createElement("button");
      minus.type = "button";
      minus.textContent = "−";
      minus.setAttribute("aria-label", `Decrease ${product.name} quantity`);
      minus.addEventListener("click", () => updateCartItemQty(index, -1));

      const qtySpan = document.createElement("span");
      qtySpan.textContent = String(item.qty);

      const plus = document.createElement("button");
      plus.type = "button";
      plus.textContent = "+";
      plus.setAttribute("aria-label", `Increase ${product.name} quantity`);
      plus.addEventListener("click", () => updateCartItemQty(index, 1));

      stepper.appendChild(minus);
      stepper.appendChild(qtySpan);
      stepper.appendChild(plus);

      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "cart-remove-btn";
      removeBtn.textContent = "REMOVE";
      removeBtn.addEventListener("click", () => removeCartItem(index));

      actions.appendChild(stepper);
      actions.appendChild(removeBtn);

      details.appendChild(title);
      details.appendChild(meta);
      details.appendChild(actions);

      const lineTotal = document.createElement("div");
      lineTotal.className = "cart-page-line-total";
      lineTotal.textContent = formatMoney(item.price * item.qty);

      card.appendChild(thumb);
      card.appendChild(details);
      card.appendChild(lineTotal);
      itemsEl.appendChild(card);
    });

    const subtotal = getCartSubtotal();
    const qualifiesFree = subtotal >= FREE_SHIPPING_THRESHOLD;
    const shippingCost = qualifiesFree ? 0 : 8;
    const total = subtotal + shippingCost;

    document.getElementById("cart-page-subtotal").textContent = formatMoney(subtotal);
    document.getElementById("cart-page-shipping-cost").textContent = qualifiesFree
      ? "COMPLIMENTARY"
      : formatMoney(shippingCost);
    document.getElementById("cart-page-total").textContent = formatMoney(total);

    const shippingNote = document.getElementById("cart-page-shipping-note");
    shippingNote.textContent = qualifiesFree
      ? "Complimentary standard shipping unlocked."
      : `Add ${formatMoney(FREE_SHIPPING_THRESHOLD - subtotal)} more for complimentary shipping.`;
  }

  function openCartDrawer() {
    closeSearchOverlay();
    renderCartDrawer();
    document.getElementById("cart-dropdown").hidden = false;
    document.getElementById("cart-dropdown-backdrop").hidden = false;
    document.getElementById("nav-cart").setAttribute("aria-expanded", "true");
  }

  function closeCartDrawer() {
    document.getElementById("cart-dropdown").hidden = true;
    document.getElementById("cart-dropdown-backdrop").hidden = true;
    document.getElementById("nav-cart").setAttribute("aria-expanded", "false");
  }

  function toggleCartDrawer() {
    if (document.getElementById("cart-dropdown").hidden) {
      openCartDrawer();
    } else {
      closeCartDrawer();
    }
  }

  function renderCartDrawer() {
    const container = document.getElementById("cart-items-container");
    const footer = document.getElementById("cart-checkout-container");
    container.innerHTML = "";

    if (!state.cart.length) {
      footer.hidden = true;
      const empty = document.createElement("div");
      empty.className = "cart-empty";
      empty.innerHTML = `<p>Your cart is currently empty.</p>`;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn-outline";
      btn.textContent = "EXPLORE SHOP";
      btn.addEventListener("click", () => {
        closeCartDrawer();
        setRoute("shop");
      });
      empty.appendChild(btn);
      container.appendChild(empty);
      return;
    }

    footer.hidden = false;

    state.cart.forEach((item, index) => {
      const product = getProductById(item.productId);
      if (!product) return;

      const row = document.createElement("div");
      row.className = "cart-item-row";

      const thumb = document.createElement("div");
      thumb.className = "cart-item-thumb";
      if (product.image) {
        const img = document.createElement("img");
        img.src = product.image;
        img.alt = product.name;
        img.style.width = "100%";
        img.style.height = "100%";
        img.style.objectFit = "cover";
        thumb.appendChild(img);
      } else {
        thumb.textContent = "IMG";
      }

      const info = document.createElement("div");
      info.className = "cart-item-info";
      info.innerHTML = `
        <p class="cart-item-title">${product.name.toLowerCase()}</p>
        <p class="cart-item-variant">${formatSize(item.size)}</p>
      `;

      const controls = document.createElement("div");
      controls.className = "cart-item-controls";

      const stepper = document.createElement("div");
      stepper.className = "cart-qty-mini";

      const minus = document.createElement("button");
      minus.type = "button";
      minus.textContent = "-";
      minus.setAttribute("aria-label", `Decrease ${product.name} quantity`);
      minus.addEventListener("click", () => updateCartItemQty(index, -1));

      const qtySpan = document.createElement("span");
      qtySpan.textContent = String(item.qty);

      const plus = document.createElement("button");
      plus.type = "button";
      plus.textContent = "+";
      plus.setAttribute("aria-label", `Increase ${product.name} quantity`);
      plus.addEventListener("click", () => updateCartItemQty(index, 1));

      stepper.appendChild(minus);
      stepper.appendChild(qtySpan);
      stepper.appendChild(plus);

      controls.appendChild(stepper);
      info.appendChild(controls);

      const lineTotal = document.createElement("div");
      lineTotal.className = "cart-item-price";
      lineTotal.textContent = formatMoney(item.price * item.qty);

      row.appendChild(thumb);
      row.appendChild(info);
      row.appendChild(lineTotal);
      container.appendChild(row);
    });

    const subtotal = getCartSubtotal();
    document.getElementById("cart-subtotal").textContent = formatMoney(subtotal);

    const shippingNote = document.getElementById("cart-shipping-note");
    if (subtotal >= FREE_SHIPPING_THRESHOLD) {
      shippingNote.textContent = "Complimentary standard shipping unlocked.";
    } else {
      const remaining = FREE_SHIPPING_THRESHOLD - subtotal;
      shippingNote.textContent = `Add ${formatMoney(remaining)} more for complimentary shipping.`;
    }
  }

  function openCheckoutModal() {
    closeCartDrawer();
    const form = document.getElementById("checkout-form");
    const confirm = document.getElementById("checkout-confirmation");
    form.hidden = false;
    confirm.hidden = true;

    if (state.account) {
      document.getElementById("chk-name").value = state.account.name || "";
      document.getElementById("chk-email").value = state.account.email || "";
    }
    document.getElementById("checkout-total").textContent = formatMoney(getCartSubtotal());
    document.getElementById("checkout-modal-backdrop").hidden = false;
  }

  function closeCheckoutModal() {
    document.getElementById("checkout-modal-backdrop").hidden = true;
  }

  // =========================================================================
  // Account View & Firebase Auth (Google + Email/Password)
  // =========================================================================
  function getAuthInstance() {
    return window.softveilAuth || null;
  }

  function loadUserNotes(uid) {
    if (!uid) return "";
    try {
      return localStorage.getItem(`${NOTES_STORAGE_PREFIX}${uid}`) || "";
    } catch {
      return "";
    }
  }

  function saveUserNotes(uid, notes) {
    if (!uid) return;
    try {
      localStorage.setItem(`${NOTES_STORAGE_PREFIX}${uid}`, notes || "");
    } catch {
      // Ignore storage errors
    }
  }

  function setAccountFromFirebaseUser(user) {
    if (!user) {
      state.account = null;
      return;
    }
    const providerId = user.providerData && user.providerData[0]
      ? user.providerData[0].providerId
      : "password";
    const fallbackName = user.email
      ? user.email.split("@")[0].replace(/[._-]/g, " ")
      : "Member";

    state.account = {
      uid: user.uid,
      name: user.displayName || fallbackName,
      email: user.email || "",
      notes: loadUserNotes(user.uid),
      provider: providerId
    };
  }

  function formatFirebaseAuthError(err) {
    const code = err && err.code ? err.code : "";
    switch (code) {
      case "auth/invalid-email":
        return "Please enter a valid email address.";
      case "auth/user-not-found":
      case "auth/wrong-password":
      case "auth/invalid-credential":
        return "Incorrect email or password.";
      case "auth/email-already-in-use":
        return "An account already exists with this email. Try signing in instead.";
      case "auth/weak-password":
        return "Password must be at least 6 characters.";
      case "auth/too-many-requests":
        return "Too many attempts. Please wait a moment and try again.";
      case "auth/popup-closed-by-user":
        return "Google sign-in popup was closed before completing.";
      case "auth/popup-blocked":
        return "Popup was blocked by your browser. Please allow popups for this site.";
      case "auth/unauthorized-domain":
        return "This domain is not authorized in Firebase Auth. Open via http://localhost:8000 or add it in Firebase Console.";
      case "auth/operation-not-allowed":
        return "This sign-in provider is not enabled in your Firebase project.";
      default:
        return (err && err.message) || "Authentication failed. Please try again.";
    }
  }

  function setAuthFeedback({ error = "", status = "" }) {
    const errEl = document.getElementById("auth-error");
    const statusEl = document.getElementById("auth-status");
    if (error) {
      errEl.textContent = error;
      errEl.hidden = false;
    } else {
      errEl.hidden = true;
    }
    if (status) {
      statusEl.textContent = status;
      statusEl.hidden = false;
    } else {
      statusEl.hidden = true;
    }
  }

  function setAuthLoading(isLoading, label) {
    const googleBtn = document.getElementById("google-signin-btn");
    const submitBtn = document.getElementById("auth-submit-btn");
    googleBtn.disabled = isLoading;
    submitBtn.disabled = isLoading;
    if (label) {
      submitBtn.textContent = label;
    } else {
      submitBtn.textContent = authMode === "register" ? "CREATE ACCOUNT" : "SIGN IN";
    }
  }

  function renderAccountView() {
    const authPanel = document.getElementById("account-auth-panel");
    const profilePanel = document.getElementById("account-profile-panel");

    if (!state.account) {
      authPanel.hidden = false;
      profilePanel.hidden = true;
      return;
    }

    authPanel.hidden = true;
    profilePanel.hidden = false;

    const firstName = (state.account.name || "Friend").split(" ")[0];
    const providerLabel = state.account.provider === "google.com"
      ? "SIGNED IN WITH GOOGLE"
      : "SIGNED IN WITH EMAIL";
    document.getElementById("profile-provider-badge").textContent = providerLabel;
    document.getElementById("profile-greeting").textContent = `Hello, ${firstName}`;
    document.getElementById("profile-name").value = state.account.name || "";
    document.getElementById("profile-email").value = state.account.email || "";
    document.getElementById("profile-notes").value = state.account.notes || "";

    // Saved products
    const savedList = document.getElementById("account-saved-list");
    savedList.innerHTML = "";
    if (!state.savedIds.length) {
      savedList.innerHTML = `<p class="empty-state-note">No saved products yet. Open any item and click Save.</p>`;
    } else {
      state.savedIds.forEach((id) => {
        const product = getProductById(id);
        if (!product) return;
        const item = document.createElement("div");
        item.className = "account-list-item";
        item.innerHTML = `<span>${product.name} · ${formatMoney(product.price)}</span>`;

        const actions = document.createElement("div");
        actions.style.display = "flex";
        actions.style.gap = "8px";

        const viewBtn = document.createElement("button");
        viewBtn.type = "button";
        viewBtn.className = "quick-add-btn";
        viewBtn.textContent = "VIEW";
        viewBtn.addEventListener("click", () => openProductPage(product.id));

        const remBtn = document.createElement("button");
        remBtn.type = "button";
        remBtn.className = "cart-remove-btn";
        remBtn.textContent = "REMOVE";
        remBtn.addEventListener("click", () => {
          state.savedIds = state.savedIds.filter((s) => s !== id);
          saveState();
          renderAccountView();
        });

        actions.appendChild(viewBtn);
        actions.appendChild(remBtn);
        item.appendChild(actions);
        savedList.appendChild(item);
      });
    }

    // Order history
    const ordersList = document.getElementById("account-orders-list");
    ordersList.innerHTML = "";
    if (!state.orders.length) {
      ordersList.innerHTML = `<p class="empty-state-note">No orders placed yet.</p>`;
    } else {
      state.orders.forEach((order) => {
        const item = document.createElement("div");
        item.className = "account-list-item";
        item.innerHTML = `
          <div>
            <strong>${order.id}</strong>
            <div style="font-size:0.72rem;color:var(--ink-muted);margin-top:2px;">
              ${order.date} · ${order.itemCount} item(s)
            </div>
          </div>
          <span>${formatMoney(order.total)}</span>
        `;
        ordersList.appendChild(item);
      });
    }
  }

  // =========================================================================
  // Event Wiring
  // =========================================================================
  function bindEvents() {
    // Route buttons
    document.getElementById("brand-home-btn").addEventListener("click", () => setRoute("home"));
    document.getElementById("hero-shop-btn").addEventListener("click", () => setRoute("shop"));

    document.querySelectorAll("[data-route]").forEach((btn) => {
      btn.addEventListener("click", () => setRoute(btn.dataset.route));
    });

    window.addEventListener("hashchange", () => {
      const { route, slug } = parseHash();
      setRoute(route, false, slug);
    });

    // Shop filters & sorting (optional controls)
    const categoryFiltersEl = document.getElementById("category-filters");
    if (categoryFiltersEl) {
      categoryFiltersEl.addEventListener("click", (e) => {
        const pill = e.target.closest(".filter-pill");
        if (!pill) return;
        state.shopCategory = pill.dataset.category;
        document.querySelectorAll(".filter-pill").forEach((b) =>
          b.classList.toggle("active", b === pill)
        );
        renderShopGrid();
      });
    }

    const shopSortEl = document.getElementById("shop-sort");
    if (shopSortEl) {
      shopSortEl.addEventListener("change", (e) => {
        state.shopSort = e.target.value;
        renderShopGrid();
      });
    }

    // Search dropdown
    document.getElementById("nav-search").addEventListener("click", () => {
      if (document.getElementById("search-dropdown").hidden) {
        openSearchOverlay();
      } else {
        closeSearchOverlay();
      }
    });
    document.getElementById("footer-search-btn").addEventListener("click", openSearchOverlay);
    document.getElementById("close-search-btn").addEventListener("click", closeSearchOverlay);
    document.getElementById("search-dropdown-backdrop").addEventListener("click", closeSearchOverlay);
    document.getElementById("search-input").addEventListener("input", (e) => {
      renderSearchResults(e.target.value);
    });
    document.getElementById("search-input").addEventListener("keydown", (e) => {
      if (e.key !== "Enter") return;
      const query = e.target.value.trim().toLowerCase();
      const first = query ? getSearchMatches(query)[0] : null;
      if (first) openProductPage(first.id);
    });
    document.getElementById("search-suggestions").addEventListener("click", (e) => {
      const item = e.target.closest(".search-suggestion-item");
      if (!item) return;
      const input = document.getElementById("search-input");
      input.value = item.dataset.query;
      renderSearchResults(input.value);
      input.focus();
    });

    // Product page controls
    document.getElementById("product-qty-minus").addEventListener("click", () => {
      if (activeQty > 1) {
        activeQty -= 1;
        updateProductQtyDisplay();
      }
    });
    document.getElementById("product-qty-plus").addEventListener("click", () => {
      activeQty += 1;
      updateProductQtyDisplay();
    });
    document.getElementById("product-add-to-cart").addEventListener("click", () => {
      if (!activeProduct) return;
      const chosen = activeProduct.sizes[activeSizeIdx] || activeProduct.sizes[0];
      addToCart(activeProduct.id, chosen.label, chosen.price, activeQty);
      showToast(`Added ${activeQty} × ${activeProduct.name} to cart`);
      activeQty = 1;
      updateProductQtyDisplay();
      openCartDrawer();
    });
    const relatedTrack = document.getElementById("product-related-track");
    relatedTrack.addEventListener("scroll", syncRelatedArrows);
    window.addEventListener("resize", syncRelatedArrows);
    document.getElementById("related-prev").addEventListener("click", () => {
      relatedTrack.scrollBy({ left: -Math.max(260, relatedTrack.clientWidth * 0.52), behavior: "smooth" });
    });
    document.getElementById("related-next").addEventListener("click", () => {
      relatedTrack.scrollBy({ left: Math.max(260, relatedTrack.clientWidth * 0.52), behavior: "smooth" });
    });
    // Home carousel, story toggle & lineup banner
    const bestsellersTrack = document.getElementById("home-bestsellers-track");
    if (bestsellersTrack) {
      bestsellersTrack.addEventListener("scroll", syncBestsellersArrows);
      window.addEventListener("resize", syncBestsellersArrows);
    }
    document.getElementById("bestsellers-prev").addEventListener("click", () => {
      if (!bestsellersTrack) return;
      bestsellersTrack.scrollBy({
        left: -Math.max(260, bestsellersTrack.clientWidth * 0.52),
        behavior: "smooth"
      });
    });
    document.getElementById("bestsellers-next").addEventListener("click", () => {
      if (!bestsellersTrack) return;
      bestsellersTrack.scrollBy({
        left: Math.max(260, bestsellersTrack.clientWidth * 0.52),
        behavior: "smooth"
      });
    });
    document.getElementById("home-story-toggle").addEventListener("click", () => {
      homeStorySlide = homeStorySlide === 0 ? 1 : 0;
      renderHomeStory();
    });
    const lineupBanner = document.getElementById("home-lineup-banner");
    lineupBanner.addEventListener("click", () => setRoute("shop"));
    lineupBanner.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        setRoute("shop");
      }
    });

    // Cart dropdown (top-right) & fallback cart page
    document.getElementById("nav-cart").addEventListener("click", toggleCartDrawer);
    document.getElementById("footer-cart-btn").addEventListener("click", openCartDrawer);
    document.getElementById("cart-page-checkout-btn").addEventListener("click", openCheckoutModal);
    document.getElementById("close-cart-btn").addEventListener("click", closeCartDrawer);
    document.getElementById("cart-dropdown-backdrop").addEventListener("click", closeCartDrawer);
    document.getElementById("open-checkout-btn").addEventListener("click", openCheckoutModal);

    // Checkout Modal
    document.getElementById("close-checkout-btn").addEventListener("click", closeCheckoutModal);
    document.getElementById("checkout-modal-backdrop").addEventListener("click", (e) => {
      if (e.target.id === "checkout-modal-backdrop") closeCheckoutModal();
    });
    document.getElementById("checkout-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const name = document.getElementById("chk-name").value.trim();
      const email = document.getElementById("chk-email").value.trim();
      const address = document.getElementById("chk-address").value.trim();
      if (!name || !email || !address) return;

      const orderId = `SV-${Math.floor(100000 + Math.random() * 900000)}`;
      const total = getCartSubtotal();
      const itemCount = getCartCount();

      state.orders.unshift({
        id: orderId,
        date: new Date().toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric"
        }),
        itemCount,
        total
      });

      state.cart = [];
      saveState();
      syncAllCartViews();

      document.getElementById("checkout-form").hidden = true;
      document.getElementById("checkout-confirmation").hidden = false;
      document.getElementById("confirmation-details").textContent =
        `Order ${orderId} for ${formatMoney(total)} has been recorded for ${name} (${email}).`;
    });

    document.getElementById("confirmation-done-btn").addEventListener("click", () => {
      closeCheckoutModal();
      setRoute("shop");
    });

    // Account Auth & Profile (Firebase Google + Email/Password)
    document.querySelectorAll(".auth-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        setAuthMode(tab.dataset.authMode);
      });
    });

    document.getElementById("google-signin-btn").addEventListener("click", async () => {
      const auth = getAuthInstance();
      const provider = window.softveilGoogleProvider;
      if (!auth || !provider) {
        setAuthFeedback({
          error: "Firebase Authentication failed to load. Check your network connection and reload."
        });
        return;
      }

      setAuthFeedback({});
      setAuthLoading(true);
      try {
        const result = await auth.signInWithPopup(provider);
        setAccountFromFirebaseUser(result.user);
        saveState();
        renderAccountView();
        showToast(`Signed in as ${state.account.name}`);
      } catch (err) {
        setAuthFeedback({ error: formatFirebaseAuthError(err) });
      } finally {
        setAuthLoading(false);
      }
    });

    document.getElementById("auth-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const auth = getAuthInstance();
      if (!auth) {
        setAuthFeedback({
          error: "Firebase Authentication failed to load. Check your network connection and reload."
        });
        return;
      }

      const nameInput = document.getElementById("auth-name").value.trim();
      const email = document.getElementById("auth-email").value.trim();
      const password = document.getElementById("auth-password").value;

      if (!email || !email.includes("@")) {
        setAuthFeedback({ error: "Please enter a valid email address." });
        return;
      }
      if (!password || password.length < 6) {
        setAuthFeedback({ error: "Password must be at least 6 characters." });
        return;
      }
      if (authMode === "register" && !nameInput) {
        setAuthFeedback({ error: "Please enter your name to create an account." });
        return;
      }

      setAuthFeedback({});
      setAuthLoading(
        true,
        authMode === "register" ? "CREATING ACCOUNT..." : "SIGNING IN..."
      );

      try {
        let cred;
        if (authMode === "register") {
          cred = await auth.createUserWithEmailAndPassword(email, password);
          if (cred.user && nameInput) {
            await cred.user.updateProfile({ displayName: nameInput });
          }
        } else {
          cred = await auth.signInWithEmailAndPassword(email, password);
        }

        setAccountFromFirebaseUser(cred.user);
        if (authMode === "register" && nameInput && state.account) {
          state.account.name = nameInput;
        }
        saveState();
        renderAccountView();
        document.getElementById("auth-password").value = "";
        showToast(`Signed in as ${state.account.name}`);
      } catch (err) {
        setAuthFeedback({ error: formatFirebaseAuthError(err) });
      } finally {
        setAuthLoading(false);
      }
    });

    document.getElementById("forgot-password-btn").addEventListener("click", async () => {
      const auth = getAuthInstance();
      const email = document.getElementById("auth-email").value.trim();
      if (!auth) {
        setAuthFeedback({
          error: "Firebase Authentication failed to load. Check your network connection and reload."
        });
        return;
      }
      if (!email || !email.includes("@")) {
        setAuthFeedback({
          error: "Enter your email address above first to receive a password reset link."
        });
        document.getElementById("auth-email").focus();
        return;
      }

      setAuthFeedback({});
      try {
        await auth.sendPasswordResetEmail(email);
        setAuthFeedback({
          status: `Password reset email sent to ${email}.`
        });
      } catch (err) {
        setAuthFeedback({ error: formatFirebaseAuthError(err) });
      }
    });

    document.getElementById("profile-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!state.account) return;
      const updatedName = document.getElementById("profile-name").value.trim() || state.account.name;
      const updatedNotes = document.getElementById("profile-notes").value.trim();

      state.account.name = updatedName;
      state.account.notes = updatedNotes;
      saveUserNotes(state.account.uid, updatedNotes);

      const auth = getAuthInstance();
      if (auth && auth.currentUser && updatedName !== auth.currentUser.displayName) {
        try {
          await auth.currentUser.updateProfile({ displayName: updatedName });
        } catch {
          // Keep local update even if profile sync fails
        }
      }

      saveState();
      renderAccountView();
      showToast("Profile updated");
    });

    document.getElementById("sign-out-btn").addEventListener("click", async () => {
      const auth = getAuthInstance();
      if (auth) {
        try {
          await auth.signOut();
        } catch {
          // Proceed with local cleanup
        }
      }
      state.account = null;
      saveState();
      renderAccountView();
      showToast("Signed out");
    });

    // Global keyboard shortcuts
    document.addEventListener("keydown", (e) => {
      const inInput = ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName);

      if (e.key === "Escape") {
        closeSearchOverlay();
        closeCartDrawer();
        closeCheckoutModal();
      } else if (e.key === "/" && !inInput) {
        e.preventDefault();
        openSearchOverlay();
      }
    });
  }

  // =========================================================================
  // Init
  // =========================================================================
  function init() {
    renderHomeBestsellers();
    renderHomeStory();
    syncAllCartViews();
    bindEvents();

    const auth = getAuthInstance();
    if (auth) {
      auth.onAuthStateChanged((user) => {
        setAccountFromFirebaseUser(user);
        saveState();
        if (state.route === "account") {
          renderAccountView();
        }
      });
    }

    const initial = parseHash();
    setRoute(initial.route, false, initial.slug);
  }

  init();
})();


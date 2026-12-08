(() => {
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
  let activeModalProduct = null;
  let activeModalSizeIdx = 0;
  let activeModalQty = 1;
  let activeModalPage = 0;
  let activeModelViewer = null;
  let authMode = "signin";
  let toastTimer = null;
  let popupReady = false;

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

  // =========================================================================
  // Routing / Tab Switching
  // =========================================================================
  function getRouteFromHash() {
    const hash = window.location.hash.replace(/^#/, "").toLowerCase();
    if (["home", "shop", "about", "account"].includes(hash)) {
      return hash;
    }
    return "home";
  }

  function setRoute(route, pushHash = true) {
    if (!["home", "shop", "about", "account"].includes(route)) {
      route = "home";
    }
    state.route = route;

    if (pushHash) {
      const targetHash = route === "home" ? "#home" : `#${route}`;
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
      btn.classList.toggle("active", btn.dataset.route === route);
    });

    if (route === "shop") renderShopGrid();
    if (route === "account") renderAccountView();
    syncCornerAuthPopup();

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // =========================================================================
  // Corner Auth Prompt Pop-up
  // =========================================================================
  const POPUP_DISMISSED_KEY = "softveil_auth_popup_dismissed";

  function isCornerPopupDismissed() {
    try {
      return sessionStorage.getItem(POPUP_DISMISSED_KEY) === "1";
    } catch {
      return false;
    }
  }

  function dismissCornerPopup() {
    try {
      sessionStorage.setItem(POPUP_DISMISSED_KEY, "1");
    } catch {
      // Ignore storage errors
    }
    const popup = document.getElementById("auth-corner-popup");
    if (popup) popup.hidden = true;
  }

  function syncCornerAuthPopup() {
    const popup = document.getElementById("auth-corner-popup");
    if (!popup) return;
    const shouldHide =
      !popupReady ||
      Boolean(state.account) ||
      state.route === "account" ||
      isCornerPopupDismissed();
    popup.hidden = shouldHide;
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
    stars.className = "stars";
    stars.setAttribute("aria-label", `${product.rating} out of 5 stars`);
    stars.textContent = formatStars(product.rating);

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
      showToast(`Added ${product.name} to cart`);
    });

    quick.appendChild(price);
    quick.appendChild(addBtn);

    footer.appendChild(meta);
    footer.appendChild(quick);

    card.appendChild(media);
    card.appendChild(footer);

    card.addEventListener("click", () => openProductModal(product.id));
    card.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openProductModal(product.id);
      }
    });

    return card;
  }

  function renderHomeGrid() {
    const grid = document.getElementById("home-product-grid");
    grid.innerHTML = "";
    PRODUCTS.forEach((product) => grid.appendChild(createProductCard(product)));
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
    items.forEach((product) => grid.appendChild(createProductCard(product)));
  }

  // =========================================================================
  // Product Detail Modal
  // =========================================================================
  function createModelViewerElement(product) {
    const viewer = document.createElement("model-viewer");
    viewer.setAttribute("src", product.model);
    viewer.setAttribute("alt", `${product.name} 3D model`);
    viewer.setAttribute("camera-controls", "");
    viewer.setAttribute("auto-rotate", "");
    viewer.setAttribute("rotation-per-second", "20deg");
    viewer.setAttribute("environment-image", "neutral");
    viewer.setAttribute("shadow-intensity", "0.8");
    viewer.setAttribute("camera-orbit", product.modelOrbit || "0deg 75deg auto");
    viewer.setAttribute("min-camera-orbit", "auto auto 35%");
    viewer.setAttribute("max-camera-orbit", "auto auto 240%");
    viewer.setAttribute("interaction-prompt", "none");
    return viewer;
  }

  function setModalMediaPage(pageIndex) {
    if (!activeModalProduct) return;
    const hasModel = Boolean(activeModalProduct.model);
    const maxPage = hasModel ? 1 : 0;
    activeModalPage = Math.max(0, Math.min(maxPage, pageIndex));

    const renderSlide = document.getElementById("modal-slide-render");
    const modelSlide = document.getElementById("modal-slide-3d");
    const prevBtn = document.getElementById("modal-media-prev");
    const nextBtn = document.getElementById("modal-media-next");
    const toolbar = document.getElementById("modal-3d-toolbar");
    const pagination = document.getElementById("modal-media-pagination");

    if (activeModalPage === 1 && hasModel && !activeModelViewer) {
      activeModelViewer = createModelViewerElement(activeModalProduct);
      modelSlide.appendChild(activeModelViewer);
    }

    const is3D = activeModalPage === 1 && hasModel;
    renderSlide.classList.toggle("is-active", !is3D);
    renderSlide.setAttribute("aria-hidden", String(is3D));
    modelSlide.classList.toggle("is-active", is3D);
    modelSlide.setAttribute("aria-hidden", String(!is3D));

    pagination.hidden = !hasModel;
    prevBtn.hidden = !hasModel;
    nextBtn.hidden = !hasModel;
    prevBtn.disabled = activeModalPage === 0;
    nextBtn.disabled = activeModalPage >= maxPage;
    toolbar.hidden = !is3D;

    document.querySelectorAll(".media-page-tab").forEach((tab) => {
      const active = Number(tab.dataset.mediaPage) === activeModalPage;
      tab.classList.toggle("active", active);
      tab.setAttribute("aria-selected", String(active));
    });
    document.querySelectorAll(".media-dot").forEach((dot) => {
      dot.classList.toggle("active", Number(dot.dataset.mediaPage) === activeModalPage);
    });
  }

  function openProductModal(productId) {
    const product = getProductById(productId);
    if (!product) return;

    activeModalProduct = product;
    activeModalSizeIdx = 0;
    activeModalQty = 1;
    activeModalPage = 0;
    activeModelViewer = null;

    const renderSlide = document.getElementById("modal-slide-render");
    const modelSlide = document.getElementById("modal-slide-3d");
    renderSlide.innerHTML = "";
    modelSlide.innerHTML = "";

    if (product.image) {
      const img = document.createElement("img");
      img.src = product.image;
      img.alt = product.name;
      renderSlide.appendChild(img);
    } else {
      const box = document.createElement("div");
      box.className = "image-placeholder-inner";
      box.innerHTML = "<span>IMAGE COMING SOON</span>";
      renderSlide.appendChild(box);
    }

    setModalMediaPage(0);

    document.getElementById("modal-product-category").textContent = product.categoryLabel;
    document.getElementById("modal-product-title").textContent = product.name;
    document.getElementById("modal-product-stars").textContent = formatStars(product.rating);
    document.getElementById("modal-product-desc").textContent = product.description;

    renderModalVariants();
    updateModalQtyDisplay();
    updateModalSaveButton();

    document.getElementById("product-modal-backdrop").hidden = false;
  }

  function closeProductModal() {
    document.getElementById("product-modal-backdrop").hidden = true;
    document.getElementById("modal-slide-render").innerHTML = "";
    document.getElementById("modal-slide-3d").innerHTML = "";
    document.getElementById("modal-3d-toolbar").hidden = true;
    activeModelViewer = null;
    activeModalProduct = null;
  }

  function renderModalVariants() {
    if (!activeModalProduct) return;
    const container = document.getElementById("modal-size-options");
    container.innerHTML = "";

    activeModalProduct.sizes.forEach((sizeObj, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `variant-btn${idx === activeModalSizeIdx ? " active" : ""}`;
      btn.textContent = sizeObj.label;
      btn.addEventListener("click", () => {
        activeModalSizeIdx = idx;
        renderModalVariants();
      });
      container.appendChild(btn);
    });

    const selected = activeModalProduct.sizes[activeModalSizeIdx] || activeModalProduct.sizes[0];
    document.getElementById("modal-product-price").textContent = formatMoney(selected.price);
  }

  function updateModalQtyDisplay() {
    document.getElementById("modal-qty-value").textContent = String(activeModalQty);
  }

  function updateModalSaveButton() {
    if (!activeModalProduct) return;
    const btn = document.getElementById("modal-toggle-save");
    const isSaved = state.savedIds.includes(activeModalProduct.id);
    btn.classList.toggle("saved", isSaved);
    btn.textContent = isSaved ? "SAVED" : "SAVE";
  }

  // =========================================================================
  // Search Overlay
  // =========================================================================
  function openSearchOverlay() {
    const overlay = document.getElementById("search-overlay");
    const input = document.getElementById("search-input");
    overlay.hidden = false;
    renderSearchResults(input.value);
    setTimeout(() => input.focus(), 30);
  }

  function closeSearchOverlay() {
    document.getElementById("search-overlay").hidden = true;
  }

  function renderSearchResults(rawQuery) {
    const resultsEl = document.getElementById("search-results");
    const query = (rawQuery || "").trim().toLowerCase();

    const matches = query
      ? PRODUCTS.filter(
          (p) =>
            p.name.toLowerCase().includes(query) ||
            p.categoryLabel.toLowerCase().includes(query) ||
            p.description.toLowerCase().includes(query)
        )
      : PRODUCTS;

    resultsEl.innerHTML = "";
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
        openProductModal(product.id);
      });
      row.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          closeSearchOverlay();
          openProductModal(product.id);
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
    syncCartBadges();
    renderCartDrawer();
  }

  function updateCartItemQty(index, delta) {
    const item = state.cart[index];
    if (!item) return;
    item.qty += delta;
    if (item.qty <= 0) {
      state.cart.splice(index, 1);
    }
    saveState();
    syncCartBadges();
    renderCartDrawer();
  }

  function removeCartItem(index) {
    state.cart.splice(index, 1);
    saveState();
    syncCartBadges();
    renderCartDrawer();
  }

  function openCartDrawer() {
    renderCartDrawer();
    document.getElementById("cart-drawer-backdrop").hidden = false;
  }

  function closeCartDrawer() {
    document.getElementById("cart-drawer-backdrop").hidden = true;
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
        img.style.borderRadius = "10px";
        thumb.appendChild(img);
      } else {
        thumb.textContent = "IMG";
      }

      const info = document.createElement("div");
      info.innerHTML = `
        <p class="cart-item-title">${product.name}</p>
        <p class="cart-item-variant">${item.size} · ${formatMoney(item.price)}</p>
      `;

      const controls = document.createElement("div");
      controls.className = "cart-item-controls";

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

      controls.appendChild(stepper);
      controls.appendChild(removeBtn);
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
        viewBtn.addEventListener("click", () => openProductModal(product.id));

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

    window.addEventListener("hashchange", () => setRoute(getRouteFromHash(), false));

    // Shop filters & sorting
    document.getElementById("category-filters").addEventListener("click", (e) => {
      const pill = e.target.closest(".filter-pill");
      if (!pill) return;
      state.shopCategory = pill.dataset.category;
      document.querySelectorAll(".filter-pill").forEach((b) =>
        b.classList.toggle("active", b === pill)
      );
      renderShopGrid();
    });

    document.getElementById("shop-sort").addEventListener("change", (e) => {
      state.shopSort = e.target.value;
      renderShopGrid();
    });

    // Search
    document.getElementById("nav-search").addEventListener("click", openSearchOverlay);
    document.getElementById("footer-search-btn").addEventListener("click", openSearchOverlay);
    document.getElementById("close-search-btn").addEventListener("click", closeSearchOverlay);
    document.getElementById("search-overlay").addEventListener("click", (e) => {
      if (e.target.id === "search-overlay") closeSearchOverlay();
    });
    document.getElementById("search-input").addEventListener("input", (e) => {
      renderSearchResults(e.target.value);
    });
    document.getElementById("search-suggestions").addEventListener("click", (e) => {
      const chip = e.target.closest(".suggestion-chip");
      if (!chip) return;
      const input = document.getElementById("search-input");
      input.value = chip.dataset.query;
      renderSearchResults(input.value);
      input.focus();
    });

    // Product Modal
    document.getElementById("close-product-modal").addEventListener("click", closeProductModal);
    document.getElementById("product-modal-backdrop").addEventListener("click", (e) => {
      if (e.target.id === "product-modal-backdrop") closeProductModal();
    });
    document.getElementById("modal-media-prev").addEventListener("click", () => {
      setModalMediaPage(activeModalPage - 1);
    });
    document.getElementById("modal-media-next").addEventListener("click", () => {
      setModalMediaPage(activeModalPage + 1);
    });
    document.getElementById("modal-media-pagination").addEventListener("click", (e) => {
      const target = e.target.closest("[data-media-page]");
      if (!target) return;
      setModalMediaPage(Number(target.dataset.mediaPage));
    });
    document.getElementById("modal-3d-zoom-in").addEventListener("click", () => {
      if (activeModelViewer && typeof activeModelViewer.zoom === "function") {
        activeModelViewer.zoom(2);
      }
    });
    document.getElementById("modal-3d-zoom-out").addEventListener("click", () => {
      if (activeModelViewer && typeof activeModelViewer.zoom === "function") {
        activeModelViewer.zoom(-2);
      }
    });
    document.getElementById("modal-3d-reset").addEventListener("click", () => {
      if (!activeModelViewer || !activeModalProduct) return;
      activeModelViewer.cameraOrbit = activeModalProduct.modelOrbit || "0deg 75deg auto";
      activeModelViewer.fieldOfView = "auto";
      if (typeof activeModelViewer.resetTurntableRotation === "function") {
        activeModelViewer.resetTurntableRotation();
      }
      if (typeof activeModelViewer.jumpCameraToGoal === "function") {
        activeModelViewer.jumpCameraToGoal();
      }
    });
    document.getElementById("modal-qty-minus").addEventListener("click", () => {
      if (activeModalQty > 1) {
        activeModalQty -= 1;
        updateModalQtyDisplay();
      }
    });
    document.getElementById("modal-qty-plus").addEventListener("click", () => {
      activeModalQty += 1;
      updateModalQtyDisplay();
    });
    document.getElementById("modal-add-to-cart").addEventListener("click", () => {
      if (!activeModalProduct) return;
      const chosen = activeModalProduct.sizes[activeModalSizeIdx] || activeModalProduct.sizes[0];
      addToCart(activeModalProduct.id, chosen.label, chosen.price, activeModalQty);
      showToast(`Added ${activeModalQty} × ${activeModalProduct.name} to cart`);
      closeProductModal();
      openCartDrawer();
    });
    document.getElementById("modal-toggle-save").addEventListener("click", () => {
      if (!activeModalProduct) return;
      const id = activeModalProduct.id;
      if (state.savedIds.includes(id)) {
        state.savedIds = state.savedIds.filter((s) => s !== id);
        showToast(`Removed ${activeModalProduct.name} from saved`);
      } else {
        state.savedIds.push(id);
        showToast(`Saved ${activeModalProduct.name} to your account`);
      }
      saveState();
      updateModalSaveButton();
      if (state.route === "account") renderAccountView();
    });

    // Cart Drawer
    document.getElementById("nav-cart").addEventListener("click", openCartDrawer);
    document.getElementById("close-cart-btn").addEventListener("click", closeCartDrawer);
    document.getElementById("cart-drawer-backdrop").addEventListener("click", (e) => {
      if (e.target.id === "cart-drawer-backdrop") closeCartDrawer();
    });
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
      syncCartBadges();
      renderCartDrawer();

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

    // Corner Auth Prompt Pop-up actions
    document.getElementById("close-corner-popup").addEventListener("click", dismissCornerPopup);

    document.getElementById("corner-signin-btn").addEventListener("click", () => {
      dismissCornerPopup();
      setAuthMode("signin");
      setRoute("account");
      setTimeout(() => document.getElementById("auth-email").focus(), 60);
    });

    document.getElementById("corner-register-btn").addEventListener("click", () => {
      dismissCornerPopup();
      setAuthMode("register");
      setRoute("account");
      setTimeout(() => document.getElementById("auth-name").focus(), 60);
    });

    document.getElementById("corner-google-btn").addEventListener("click", async () => {
      const auth = getAuthInstance();
      const provider = window.softveilGoogleProvider;
      if (!auth || !provider) {
        dismissCornerPopup();
        setRoute("account");
        setAuthFeedback({
          error: "Firebase Authentication failed to load. Check your network connection and reload."
        });
        return;
      }

      try {
        const result = await auth.signInWithPopup(provider);
        setAccountFromFirebaseUser(result.user);
        saveState();
        syncCornerAuthPopup();
        renderAccountView();
        showToast(`Signed in as ${state.account.name}`);
      } catch (err) {
        dismissCornerPopup();
        setRoute("account");
        setAuthFeedback({ error: formatFirebaseAuthError(err) });
      }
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
      const modalOpen = !document.getElementById("product-modal-backdrop").hidden;
      const inInput = ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName);

      if (e.key === "Escape") {
        closeSearchOverlay();
        closeProductModal();
        closeCartDrawer();
        closeCheckoutModal();
      } else if (modalOpen && !inInput && e.key === "ArrowRight") {
        e.preventDefault();
        setModalMediaPage(activeModalPage + 1);
      } else if (modalOpen && !inInput && e.key === "ArrowLeft") {
        e.preventDefault();
        setModalMediaPage(activeModalPage - 1);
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
    renderHomeGrid();
    syncCartBadges();
    bindEvents();

    const auth = getAuthInstance();
    if (auth) {
      auth.onAuthStateChanged((user) => {
        popupReady = true;
        setAccountFromFirebaseUser(user);
        saveState();
        syncCornerAuthPopup();
        if (state.route === "account") {
          renderAccountView();
        }
      });
    }

    setRoute(getRouteFromHash(), false);
    setTimeout(() => {
      popupReady = true;
      syncCornerAuthPopup();
    }, 700);
  }

  init();
})();


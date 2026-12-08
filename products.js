// Softveil Product Catalog
// Product renders live in assets/images/ and interactive 3D GLBs in assets/models/.

window.SOFTVEIL_PRODUCTS = [
  {
    id: "daily-moisturiser",
    name: "DAILY MOISTURISER",
    category: "moisture",
    categoryLabel: "MOISTURE",
    price: 42,
    rating: 5,
    image: "assets/images/face_cream.png",
    model: "assets/models/face_cream.glb",
    modelOrbit: "0deg 75deg auto",
    sizes: [
      { label: "50 ML", price: 42 },
      { label: "100 ML", price: 68 }
    ],
    description:
      "A cushiony, fragrance-free barrier cream formulated to replenish lasting hydration without weight or sheen."
  },
  {
    id: "cleansing-balm",
    name: "CLEANSING BALM",
    category: "cleansers",
    categoryLabel: "CLEANSER",
    price: 36,
    rating: 5,
    image: "assets/images/cleanser.png",
    model: "assets/models/cleanser.glb",
    modelOrbit: "0deg 80deg auto",
    sizes: [
      { label: "90 G", price: 36 },
      { label: "150 G", price: 54 }
    ],
    description:
      "Silky oil-to-milk balm that dissolves mineral sunscreen, makeup, and daily buildup while leaving skin calm."
  },
  {
    id: "serum",
    name: "SERUM",
    category: "treatments",
    categoryLabel: "TREATMENT",
    price: 54,
    rating: 5,
    image: "assets/images/serum.png",
    model: "assets/models/serum.glb",
    modelOrbit: "0deg 80deg auto",
    sizes: [
      { label: "30 ML", price: 54 },
      { label: "50 ML", price: 78 }
    ],
    description:
      "Concentrated soothing essence-serum with peptides and humectants to visibly refine texture and boost bounce."
  },
  {
    id: "toner",
    name: "TONER",
    category: "cleansers",
    categoryLabel: "PREP",
    price: 32,
    rating: 5,
    image: "assets/images/toner.png",
    model: "assets/models/toner.glb",
    modelOrbit: "0deg 80deg auto",
    sizes: [
      { label: "120 ML", price: 32 },
      { label: "200 ML", price: 46 }
    ],
    description:
      "Weightless milky prep toner that balances skin pH after cleansing and primes for layered hydration."
  },
  {
    id: "lip-balm",
    name: "LIP BALM",
    category: "moisture",
    categoryLabel: "LIP CARE",
    price: 18,
    rating: 5,
    image: "assets/images/lip_balm.png",
    model: "assets/models/lip_balm.glb",
    modelOrbit: "0deg 75deg auto",
    sizes: [
      { label: "15 ML", price: 18 }
    ],
    description:
      "Velvety restorative salve that seals in moisture overnight or throughout the day with a quiet satin finish."
  },
  {
    id: "eye-cream",
    name: "EYE CREAM",
    category: "treatments",
    categoryLabel: "EYE CARE",
    price: 46,
    rating: 5,
    image: "assets/images/eye_cream.png",
    model: "assets/models/eye_cream.glb",
    modelOrbit: "0deg 75deg auto",
    sizes: [
      { label: "15 ML", price: 46 },
      { label: "30 ML", price: 74 }
    ],
    description:
      "Cooling cushion cream designed for the delicate orbital contour to soften dryness lines and brighten tired eyes."
  }
];


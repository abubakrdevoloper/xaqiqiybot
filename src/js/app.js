/**
 * TELESHOP Main Application Controller
 * Handles theme, 3-language translations, hero, special sections, advanced filtering/search,
 * product detail modal, wishlist, 3-phone comparison, authentication, account portal, and toasts.
 */
(function () {
  const THEME_KEY = 'teleshop_theme_v1';
  const LANG_KEY = 'teleshop_lang_v1';
  const WISHLIST_KEY = 'teleshop_wishlist_v1';
  const COMPARE_KEY = 'teleshop_compare_v1';
  const RECENT_KEY = 'teleshop_recent_v1';
  const USER_SESSION_KEY = 'teleshop_user_session_v1';
  const USERS_REG_KEY = 'teleshop_demo_users_v1';

  const PAGE_SIZE = 20;

  let currentLang = loadLang();
  let currentTheme = loadTheme();
  let wishlistIds = loadJsonArray(WISHLIST_KEY);
  let compareIds = loadJsonArray(COMPARE_KEY).slice(0, 3);
  let recentIds = loadJsonArray(RECENT_KEY);
  let visibleLimit = PAGE_SIZE;

  const filterState = {
    search: '',
    category: 'all',
    brand: 'all',
    minPrice: '',
    maxPrice: '',
    ram: 'all',
    storage: 'all',
    screen: 'all',
    camera: 'all',
    battery: 'all',
    discountOnly: false,
    inStockOnly: false,
    sort: 'featured',
  };

  function getProducts() {
    return window.TELESHOP_PRODUCTS || [];
  }

  function getProductById(id) {
    return getProducts().find((p) => p.id === id) || null;
  }

  function loadLang() {
    const saved = localStorage.getItem(LANG_KEY);
    return ['en', 'uz', 'ru'].includes(saved) ? saved : 'en';
  }

  function loadTheme() {
    const saved = localStorage.getItem(THEME_KEY);
    return saved === 'light' || saved === 'dark' ? saved : 'dark';
  }

  function loadJsonArray(key) {
    try {
      const parsed = JSON.parse(localStorage.getItem(key) || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore storage quota errors
    }
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function t(path) {
    const dict =
      (window.TELESHOP_TRANSLATIONS && window.TELESHOP_TRANSLATIONS[currentLang]) ||
      window.TELESHOP_TRANSLATIONS.en;
    const parts = path.split('.');
    let cur = dict;
    for (const part of parts) {
      if (cur && typeof cur === 'object' && part in cur) {
        cur = cur[part];
      } else {
        return path;
      }
    }
    return cur;
  }

  function getDict() {
    return (
      (window.TELESHOP_TRANSLATIONS && window.TELESHOP_TRANSLATIONS[currentLang]) ||
      window.TELESHOP_TRANSLATIONS.en
    );
  }

  function showToast(message, type = 'info') {
    const container = document.getElementById('toastContainer');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(8px)';
      toast.style.transition = 'all 0.2s ease';
      setTimeout(() => toast.remove(), 220);
    }, 3200);
  }

  /* ========================================================================
     Theme & Language
     ======================================================================== */
  function applyTheme(theme) {
    currentTheme = theme;
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(THEME_KEY, theme);
  }

  function applyTranslations() {
    document.documentElement.lang = currentLang;
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      const val = t(key);
      if (typeof val === 'string') {
        el.textContent = val;
      }
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      const key = el.getAttribute('data-i18n-placeholder');
      const val = t(key);
      if (typeof val === 'string') {
        el.setAttribute('placeholder', val);
      }
    });
    document.querySelectorAll('.lang-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.lang === currentLang);
    });
    updateAuthButton();
  }

  function setLanguage(lang) {
    if (!['en', 'uz', 'ru'].includes(lang)) return;
    currentLang = lang;
    localStorage.setItem(LANG_KEY, lang);
    applyTranslations();
    renderAllSections();
    renderCatalog();
    renderReviews();
    renderFaq();
    renderWishlistDrawer();
    window.TeleshopCart?.updateUI();
  }

  /* ========================================================================
     Navigation, Hero, Brands
     ======================================================================== */
  function initHeroShowcase() {
    const products = getProducts();
    const picks = [
      products.find((p) => p.name.includes('iPhone 18 Pro Max')) || products[0],
      products.find((p) => p.brand === 'Samsung' && p.category === 'flagship') || products[1],
      products.find((p) => p.brand === 'Xiaomi' && p.category === 'flagship') || products[2],
    ].filter(Boolean);

    if (picks.length === 0) return;

    let activeIdx = 0;
    const imgEl = document.getElementById('heroPhoneImg');
    const footerEl = document.getElementById('heroShowcaseFooter');
    const switcherEl = document.getElementById('heroSwitcher');
    const statCount = document.getElementById('statModelCount');
    if (statCount) statCount.textContent = `${products.length}+`;

    function renderHeroPick(idx) {
      activeIdx = idx;
      const item = picks[idx];
      if (!item) return;
      if (imgEl) {
        imgEl.src = item.image;
        imgEl.alt = item.name;
      }
      if (footerEl) {
        footerEl.innerHTML = `
          <div>
            <div class="showcase-name">${escapeHtml(item.name)}</div>
            <div style="font-size:0.78rem; color:var(--text-muted);">${escapeHtml(item.ram)} • ${escapeHtml(item.storage)} • ${escapeHtml(item.processor)}</div>
          </div>
          <div style="text-align:right;">
            <div class="showcase-price">$${item.priceUsd.toLocaleString('en-US')}</div>
            <button type="button" class="btn btn-sm btn-outline" data-hero-open="${item.id}" data-i18n="product.viewDetails">${t('product.viewDetails')}</button>
          </div>
        `;
        footerEl.querySelector('[data-hero-open]')?.addEventListener('click', () => {
          openProductModal(item.id);
        });
      }
      if (switcherEl) {
        switcherEl.querySelectorAll('.hero-switch-pill').forEach((b, i) => {
          b.classList.toggle('active', i === idx);
        });
      }
    }

    if (switcherEl) {
      switcherEl.innerHTML = picks
        .map(
          (p, i) =>
            `<button type="button" class="hero-switch-pill ${i === 0 ? 'active' : ''}" data-hero-idx="${i}">${escapeHtml(p.model)}</button>`
        )
        .join('');
      switcherEl.querySelectorAll('.hero-switch-pill').forEach((btn) => {
        btn.addEventListener('click', () => renderHeroPick(Number(btn.dataset.heroIdx)));
      });
    }

    renderHeroPick(0);
  }

  function initBrandsUI() {
    const products = getProducts();
    const counts = new Map();
    for (const p of products) {
      counts.set(p.brand, (counts.get(p.brand) || 0) + 1);
    }
    const brands = Array.from(counts.keys()).sort((a, b) => a.localeCompare(b));

    const selectEl = document.getElementById('filterBrand');
    if (selectEl) {
      const firstOption = `<option value="all" data-i18n="filters.allBrands">${escapeHtml(t('filters.allBrands'))}</option>`;
      selectEl.innerHTML =
        firstOption +
        brands.map((b) => `<option value="${escapeHtml(b)}">${escapeHtml(b)} (${counts.get(b)})</option>`).join('');
    }

    const dropdownEl = document.getElementById('brandsDropdownMenu');
    if (dropdownEl) {
      dropdownEl.innerHTML = brands
        .map(
          (b) =>
            `<button type="button" class="dropdown-brand-btn" data-brand-jump="${escapeHtml(b)}">${escapeHtml(b)}</button>`
        )
        .join('');
    }

    const brandsGrid = document.getElementById('brandsGrid');
    if (brandsGrid) {
      brandsGrid.innerHTML = brands
        .map(
          (b) => `
          <button type="button" class="brand-card" data-brand-jump="${escapeHtml(b)}">
            <span class="brand-card-name">${escapeHtml(b)}</span>
            <span class="brand-card-count">${counts.get(b)}</span>
          </button>
        `
        )
        .join('');
    }

    const heroPills = document.getElementById('heroBrandPills');
    if (heroPills) {
      const topBrands = ['Apple', 'Samsung', 'Xiaomi', 'Redmi', 'POCO', 'Google', 'OnePlus', 'Honor', 'Nothing', 'ASUS'];
      heroPills.innerHTML = topBrands
        .filter((b) => counts.has(b))
        .map((b) => `<button type="button" class="brand-pill" data-brand-jump="${escapeHtml(b)}">${escapeHtml(b)}</button>`)
        .join('');
    }

    document.querySelectorAll('[data-brand-jump]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const brand = btn.dataset.brandJump;
        jumpToBrand(brand);
        document.getElementById('brandsDropdown')?.classList.remove('open');
      });
    });
  }

  function jumpToBrand(brand) {
    filterState.brand = brand;
    const brandSel = document.getElementById('filterBrand');
    if (brandSel) brandSel.value = brand;
    visibleLimit = PAGE_SIZE;
    renderCatalog();
    document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
  }

  /* ========================================================================
     Product Card Rendering
     ======================================================================== */
  function createProductCardHtml(p) {
    const isWish = wishlistIds.includes(p.id);
    const isComp = compareIds.includes(p.id);
    const outOfStock = p.stock <= 0;

    return `
      <article class="product-card" data-product-id="${escapeHtml(p.id)}">
        <div class="card-badges">
          ${p.discountPercent > 0 ? `<span class="badge badge-discount">-${p.discountPercent}%</span>` : ''}
          ${p.isNew ? `<span class="badge badge-new">${t('product.newBadge')}</span>` : ''}
          ${p.isBestseller ? `<span class="badge badge-best">${t('product.bestsellerBadge')}</span>` : ''}
        </div>
        <div class="card-top-actions">
          <button type="button" class="card-action-icon ${isWish ? 'wishlist-active' : ''}" data-wish-btn="${escapeHtml(p.id)}" title="${escapeHtml(t(isWish ? 'product.removeFromWishlist' : 'product.addToWishlist'))}" aria-label="${escapeHtml(t('product.addToWishlist'))}">
            ♥
          </button>
          <button type="button" class="card-action-icon ${isComp ? 'active' : ''}" data-comp-btn="${escapeHtml(p.id)}" title="${escapeHtml(t(isComp ? 'product.removeFromCompare' : 'product.addToCompare'))}" aria-label="${escapeHtml(t(isComp ? 'product.removeFromCompare' : 'product.addToCompare'))}">
            ⇄
          </button>
        </div>

        <div class="card-img-box" data-open-detail="${escapeHtml(p.id)}">
          <img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.name)}" loading="lazy" onerror="this.src='public/images/placeholder-phone.svg'">
        </div>

        <div class="card-meta-row">
          <span class="card-brand">${escapeHtml(p.brand)}</span>
          <span class="card-rating">★ ${p.rating.toFixed(1)}</span>
        </div>

        <h3 class="card-title" data-open-detail="${escapeHtml(p.id)}">${escapeHtml(p.name)}</h3>

        <div class="card-specs">
          <span class="spec-chip">${escapeHtml(p.ram)} RAM</span>
          <span class="spec-chip">${escapeHtml(p.storage)}</span>
          <span class="spec-chip">${escapeHtml(p.display)}</span>
        </div>

        <div class="card-price-block">
          <div class="price-row">
            <span class="price-current">$${p.priceUsd.toLocaleString('en-US')}</span>
            ${p.oldPriceUsd > p.priceUsd ? `<span class="price-old">$${p.oldPriceUsd.toLocaleString('en-US')}</span>` : ''}
          </div>
          <div class="price-uzs">${p.priceUzs.toLocaleString('en-US')} UZS</div>
        </div>

        <div class="card-buttons">
          <button type="button" class="btn btn-primary btn-sm" data-add-cart="${escapeHtml(p.id)}" ${outOfStock ? 'disabled' : ''}>
            ${outOfStock ? t('product.outOfStock') : t('product.addToCart')}
          </button>
          <button type="button" class="btn btn-outline btn-sm" data-quick-view="${escapeHtml(p.id)}">${t('product.quickView')}</button>
        </div>
        <div class="card-secondary-row">
          <button type="button" class="btn btn-ghost btn-sm" data-open-detail="${escapeHtml(p.id)}">${t('product.viewDetails')}</button>
        </div>
      </article>
    `;
  }

  function bindCardEvents(rootEl) {
    if (!rootEl) return;
    rootEl.querySelectorAll('[data-open-detail]').forEach((el) => {
      el.addEventListener('click', () => openProductModal(el.dataset.openDetail));
    });
    rootEl.querySelectorAll('[data-quick-view]').forEach((el) => {
      el.addEventListener('click', () => openProductModal(el.dataset.quickView));
    });
    rootEl.querySelectorAll('[data-add-cart]').forEach((el) => {
      el.addEventListener('click', () => window.TeleshopCart?.addItem(el.dataset.addCart, 1));
    });
    rootEl.querySelectorAll('[data-wish-btn]').forEach((el) => {
      el.addEventListener('click', () => toggleWishlist(el.dataset.wishBtn));
    });
    rootEl.querySelectorAll('[data-comp-btn]').forEach((el) => {
      el.addEventListener('click', () => toggleCompare(el.dataset.compBtn));
    });
  }

  function renderGridInto(containerId, list) {
    const el = document.getElementById(containerId);
    if (!el) return;
    el.innerHTML = list.map(createProductCardHtml).join('');
    bindCardEvents(el);
  }

  function renderAllSections() {
    const products = getProducts();
    const featured = products.filter((p) => p.isFeatured).slice(0, 8);
    const arrivals = products.filter((p) => p.isNew).slice(0, 8);
    const bestsellers = products.filter((p) => p.isBestseller).slice(0, 8);
    const discounted = products.filter((p) => p.discountPercent > 0).slice(0, 8);
    const recommended = products
      .filter((p) => p.rating >= 4.7 && p.stock > 0)
      .slice(8, 16);

    renderGridInto('featuredGrid', featured);
    renderGridInto('newArrivalsGrid', arrivals);
    renderGridInto('bestSellersGrid', bestsellers);
    renderGridInto('discountsGrid', discounted);
    renderGridInto('recommendedGrid', recommended.length ? recommended : products.slice(0, 8));
    renderRecentlyViewed();
  }

  function renderRecentlyViewed() {
    const section = document.getElementById('recently-viewed');
    if (!section) return;
    const list = recentIds.map(getProductById).filter(Boolean).slice(0, 4);
    if (list.length === 0) {
      section.hidden = true;
      return;
    }
    section.hidden = false;
    renderGridInto('recentlyViewedGrid', list);
  }

  /* ========================================================================
     Catalog Filtering, Search Suggestions & Sorting
     ======================================================================== */
  function getFilteredProducts() {
    const q = filterState.search.trim().toLowerCase();
    const minP = filterState.minPrice !== '' ? Number(filterState.minPrice) : null;
    const maxP = filterState.maxPrice !== '' ? Number(filterState.maxPrice) : null;
    const ramMin = filterState.ram !== 'all' ? Number(filterState.ram) : null;
    const storageReq = filterState.storage !== 'all' ? Number(filterState.storage) : null;
    const camMin = filterState.camera !== 'all' ? Number(filterState.camera) : null;
    const batMin = filterState.battery !== 'all' ? Number(filterState.battery) : null;

    let list = getProducts().filter((p) => {
      if (filterState.category !== 'all' && p.category !== filterState.category) return false;
      if (filterState.brand !== 'all' && p.brand !== filterState.brand) return false;
      if (minP !== null && !Number.isNaN(minP) && p.priceUsd < minP) return false;
      if (maxP !== null && !Number.isNaN(maxP) && p.priceUsd > maxP) return false;
      if (ramMin !== null && p.ramGb < ramMin) return false;
      if (storageReq !== null) {
        const targetLabel = storageReq === 1024 ? '1 TB' : `${storageReq} GB`;
        const hasVariant =
          p.storageGb === storageReq ||
          (Array.isArray(p.storageVariants) && p.storageVariants.includes(targetLabel));
        if (!hasVariant) return false;
      }
      if (filterState.screen === 'compact' && p.displayInches >= 6.4) return false;
      if (filterState.screen === 'standard' && (p.displayInches < 6.4 || p.displayInches > 6.7)) return false;
      if (filterState.screen === 'large' && p.displayInches <= 6.7) return false;
      if (camMin !== null && p.cameraMp < camMin) return false;
      if (batMin !== null && p.batteryMah < batMin) return false;
      if (filterState.discountOnly && p.discountPercent <= 0) return false;
      if (filterState.inStockOnly && p.stock <= 0) return false;

      if (q) {
        const haystack = `${p.name} ${p.brand} ${p.processor} ${p.ram} ${p.storage} ${p.priceUsd}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    switch (filterState.sort) {
      case 'cheapest':
        list.sort((a, b) => a.priceUsd - b.priceUsd);
        break;
      case 'expensive':
        list.sort((a, b) => b.priceUsd - a.priceUsd);
        break;
      case 'rating':
        list.sort((a, b) => b.rating - a.rating || b.reviewsCount - a.reviewsCount);
        break;
      case 'newest':
        list.sort((a, b) => b.year - a.year || (b.isNew ? 1 : 0) - (a.isNew ? 1 : 0));
        break;
      default:
        list.sort(
          (a, b) =>
            (b.isFeatured ? 2 : 0) + (b.isBestseller ? 1 : 0) - ((a.isFeatured ? 2 : 0) + (a.isBestseller ? 1 : 0))
        );
        break;
    }

    return list;
  }

  function renderCatalog() {
    const filtered = getFilteredProducts();
    const total = filtered.length;
    const countEl = document.getElementById('resultsCountNum');
    if (countEl) countEl.textContent = String(total);

    const grid = document.getElementById('catalogGrid');
    const emptyState = document.getElementById('catalogEmptyState');
    const pagWrap = document.getElementById('catalogPagination');
    const pagInfo = document.getElementById('paginationInfo');
    const loadMoreBtn = document.getElementById('loadMoreBtn');
    const showAllBtn = document.getElementById('showAllBtn');

    if (!grid || !emptyState || !pagWrap) return;

    if (total === 0) {
      grid.innerHTML = '';
      emptyState.hidden = false;
      pagWrap.hidden = true;
      return;
    }

    emptyState.hidden = true;
    const slice = filtered.slice(0, visibleLimit);
    grid.innerHTML = slice.map(createProductCardHtml).join('');
    bindCardEvents(grid);

    const hasMore = slice.length < total;
    pagWrap.hidden = false;
    if (pagInfo) {
      pagInfo.textContent = `${t('filters.showing')} ${slice.length} ${t('filters.of')} ${total}`;
    }
    if (loadMoreBtn) loadMoreBtn.hidden = !hasMore;
    if (showAllBtn) showAllBtn.hidden = !hasMore;
  }

  function renderSearchSuggestions(query) {
    const box = document.getElementById('searchSuggestions');
    if (!box) return;
    const q = query.trim().toLowerCase();
    if (q.length < 2) {
      box.hidden = true;
      box.innerHTML = '';
      return;
    }

    const matches = getProducts()
      .filter((p) => `${p.name} ${p.brand} ${p.processor}`.toLowerCase().includes(q))
      .slice(0, 7);

    if (matches.length === 0) {
      box.hidden = true;
      box.innerHTML = '';
      return;
    }

    box.innerHTML = matches
      .map(
        (m) => `
      <button type="button" class="suggestion-item" data-suggest-id="${escapeHtml(m.id)}">
        <div class="suggestion-left">
          <img class="suggestion-thumb" src="${escapeHtml(m.image)}" alt="${escapeHtml(m.name)}" onerror="this.src='public/images/placeholder-phone.svg'">
          <div>
            <div style="font-weight:700; font-size:0.88rem;">${escapeHtml(m.name)}</div>
            <div style="font-size:0.76rem; color:var(--text-muted);">${escapeHtml(m.ram)} • ${escapeHtml(m.storage)} • ${escapeHtml(m.processor)}</div>
          </div>
        </div>
        <strong style="color:var(--accent);">$${m.priceUsd.toLocaleString('en-US')}</strong>
      </button>
    `
      )
      .join('');
    box.hidden = false;

    box.querySelectorAll('[data-suggest-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        box.hidden = true;
        openProductModal(btn.dataset.suggestId);
      });
    });
  }

  function clearFilters() {
    filterState.search = '';
    filterState.category = 'all';
    filterState.brand = 'all';
    filterState.minPrice = '';
    filterState.maxPrice = '';
    filterState.ram = 'all';
    filterState.storage = 'all';
    filterState.screen = 'all';
    filterState.camera = 'all';
    filterState.battery = 'all';
    filterState.discountOnly = false;
    filterState.inStockOnly = false;
    filterState.sort = 'featured';
    visibleLimit = PAGE_SIZE;

    const setVal = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.value = val;
    };
    setVal('catalogSearch', '');
    setVal('filterBrand', 'all');
    setVal('filterMinPrice', '');
    setVal('filterMaxPrice', '');
    setVal('filterRam', 'all');
    setVal('filterStorage', 'all');
    setVal('filterScreen', 'all');
    setVal('filterCamera', 'all');
    setVal('filterBattery', 'all');
    setVal('sortSelect', 'featured');

    const discEl = document.getElementById('filterDiscountOnly');
    if (discEl) discEl.checked = false;
    const stockEl = document.getElementById('filterInStockOnly');
    if (stockEl) stockEl.checked = false;

    document.querySelectorAll('.cat-tab').forEach((tab) => {
      tab.classList.toggle('active', tab.dataset.category === 'all');
    });

    renderCatalog();
  }

  /* ========================================================================
     Product Detail Modal (Multi-View Gallery, Variants, Specs, Buy Now)
     ======================================================================== */
  function trackRecentlyViewed(id) {
    recentIds = [id, ...recentIds.filter((x) => x !== id)].slice(0, 8);
    saveJson(RECENT_KEY, recentIds);
    renderRecentlyViewed();
  }

  function openProductModal(id) {
    const product = getProductById(id);
    const body = document.getElementById('productModalBody');
    if (!product || !body) return;

    trackRecentlyViewed(id);

    let selectedStorage = (product.storageVariants && product.storageVariants[0]) || product.storage;
    let selectedColor = (product.colors && product.colors[0]) || { name: 'Standard', hex: '#1B1C20' };
    let selectedQty = 1;
    let galleryMode = 'studio';

    function getUnitPrice() {
      if (product.variantPrices && typeof product.variantPrices[selectedStorage] === 'number') {
        return product.variantPrices[selectedStorage];
      }
      return product.priceUsd;
    }

    function renderModalContent() {
      const unitUsd = getUnitPrice();
      const unitUzs = Math.round((unitUsd * 12850) / 10000) * 10000;
      const oldUnitUsd =
        product.discountPercent > 0
          ? Math.round(unitUsd / (1 - product.discountPercent / 100))
          : 0;
      const desc =
        (product.fullDesc && (product.fullDesc[currentLang] || product.fullDesc.en)) || '';
      const outOfStock = product.stock <= 0;

      const bgStyle =
        galleryMode === 'color'
          ? `background: radial-gradient(circle at center, ${selectedColor.hex}2e 0%, #FFFFFF 75%);`
          : galleryMode === 'specs'
            ? 'background: linear-gradient(135deg, #EEF2FF 0%, #F8FAFC 100%);'
            : 'background: #FFFFFF;';
      const imgTransform =
        galleryMode === 'color'
          ? 'transform: scale(1.07) rotate(-2deg);'
          : galleryMode === 'specs'
            ? 'transform: scale(0.92); filter: contrast(1.05);'
            : '';

      body.innerHTML = `
        <div class="pm-grid">
          <div>
            <div class="pm-gallery-main" style="${bgStyle}">
              <img src="${escapeHtml(product.image)}" alt="${escapeHtml(product.name)}" style="${imgTransform}" onerror="this.src='public/images/placeholder-phone.svg'">
              ${
                galleryMode === 'specs'
                  ? `<div style="position:absolute; bottom:12px; left:12px; right:12px; background:rgba(16,17,20,0.88); color:#fff; padding:8px 12px; border-radius:10px; font-size:0.78rem; display:flex; justify-content:space-between;">
                      <span>${escapeHtml(product.display)}</span>
                      <span>${escapeHtml(product.processor)}</span>
                      <span>${escapeHtml(product.battery)}</span>
                    </div>`
                  : ''
              }
            </div>
            <div class="pm-thumbs">
              <button type="button" class="pm-thumb-btn ${galleryMode === 'studio' ? 'active' : ''}" data-gmode="studio">${t('product.galleryStudio')}</button>
              <button type="button" class="pm-thumb-btn ${galleryMode === 'color' ? 'active' : ''}" data-gmode="color">${t('product.galleryColor')}</button>
              <button type="button" class="pm-thumb-btn ${galleryMode === 'specs' ? 'active' : ''}" data-gmode="specs">${t('product.gallerySpecs')}</button>
            </div>
          </div>

          <div>
            <div class="card-meta-row">
              <span class="card-brand">${escapeHtml(product.brand)}</span>
              <span class="card-rating">★ ${product.rating.toFixed(1)} (${product.reviewsCount} ${t('product.reviewsLabel')})</span>
            </div>
            <h2 id="pmTitle" style="margin:6px 0 8px; font-family:var(--font-display);">${escapeHtml(product.name)}</h2>
            <div style="font-size:0.86rem; font-weight:600; color:${outOfStock ? 'var(--danger)' : 'var(--success)'}; margin-bottom:12px;">
              ${outOfStock ? t('product.outOfStock') : `${t('product.inStock')} (${product.stock} ${t('product.unitsLeft')})`}
            </div>

            <div class="price-row" style="margin-bottom:4px;">
              <span class="price-current" style="font-size:1.65rem;">$${unitUsd.toLocaleString('en-US')}</span>
              ${oldUnitUsd > unitUsd ? `<span class="price-old">$${oldUnitUsd.toLocaleString('en-US')}</span>` : ''}
              ${product.discountPercent > 0 ? `<span class="badge badge-discount">-${product.discountPercent}%</span>` : ''}
            </div>
            <div class="price-uzs" style="margin-bottom:14px;">${unitUzs.toLocaleString('en-US')} UZS</div>

            <p style="font-size:0.9rem; color:var(--text-muted); margin:0 0 14px;">${escapeHtml(desc)}</p>

            <div style="font-size:0.82rem; font-weight:700;">${t('product.colors')}: <span style="color:var(--accent);">${escapeHtml(selectedColor.name)}</span></div>
            <div class="pm-variants">
              ${(product.colors || [])
                .map(
                  (c) => `
                  <button type="button" class="variant-chip color-chip ${c.name === selectedColor.name ? 'active' : ''}" data-pm-color="${escapeHtml(c.name)}">
                    <span class="color-dot" style="background:${escapeHtml(c.hex)};"></span>
                    <span>${escapeHtml(c.name)}</span>
                  </button>`
                )
                .join('')}
            </div>

            <div style="font-size:0.82rem; font-weight:700;">${t('product.selectStorage')}</div>
            <div class="pm-variants">
              ${(product.storageVariants || [product.storage])
                .map(
                  (sv) => `
                  <button type="button" class="variant-chip ${sv === selectedStorage ? 'active' : ''}" data-pm-storage="${escapeHtml(sv)}">${escapeHtml(sv)}</button>`
                )
                .join('')}
            </div>

            <div class="pm-qty-row">
              <span style="font-size:0.84rem; font-weight:700;">${t('product.quantity')}:</span>
              <div class="qty-control">
                <button type="button" class="qty-btn" id="pmQtyDec">-</button>
                <span class="qty-val" id="pmQtyVal">${selectedQty}</span>
                <button type="button" class="qty-btn" id="pmQtyInc">+</button>
              </div>
            </div>

            <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-bottom:16px;">
              <button type="button" class="btn btn-primary" id="pmAddCartBtn" ${outOfStock ? 'disabled' : ''}>${t('product.addToCart')}</button>
              <button type="button" class="btn btn-outline" id="pmBuyNowBtn" ${outOfStock ? 'disabled' : ''}>${t('product.buyNow')}</button>
            </div>

            <h4 style="margin:0 0 8px;">${t('product.specifications')}</h4>
            <div class="pm-specs-table">
              <div class="pm-spec-row"><span class="pm-spec-key">${t('product.brand')}</span><span>${escapeHtml(product.brand)}</span></div>
              <div class="pm-spec-row"><span class="pm-spec-key">${t('product.processor')}</span><span>${escapeHtml(product.processor)}</span></div>
              <div class="pm-spec-row"><span class="pm-spec-key">${t('product.ram')}</span><span>${escapeHtml(product.ram)}</span></div>
              <div class="pm-spec-row"><span class="pm-spec-key">${t('product.storage')}</span><span>${escapeHtml(selectedStorage)}</span></div>
              <div class="pm-spec-row"><span class="pm-spec-key">${t('product.display')}</span><span>${escapeHtml(product.display)} (${escapeHtml(product.displayType)})</span></div>
              <div class="pm-spec-row"><span class="pm-spec-key">${t('product.camera')}</span><span>${escapeHtml(product.camera)}</span></div>
              <div class="pm-spec-row"><span class="pm-spec-key">${t('product.battery')}</span><span>${escapeHtml(product.battery)}</span></div>
              <div class="pm-spec-row"><span class="pm-spec-key">${t('product.os')}</span><span>${escapeHtml(product.os)}</span></div>
            </div>
          </div>
        </div>
      `;

      body.querySelectorAll('[data-gmode]').forEach((btn) =>
        btn.addEventListener('click', () => {
          galleryMode = btn.dataset.gmode;
          renderModalContent();
        })
      );
      body.querySelectorAll('[data-pm-color]').forEach((btn) =>
        btn.addEventListener('click', () => {
          const found = (product.colors || []).find((c) => c.name === btn.dataset.pmColor);
          if (found) selectedColor = found;
          renderModalContent();
        })
      );
      body.querySelectorAll('[data-pm-storage]').forEach((btn) =>
        btn.addEventListener('click', () => {
          selectedStorage = btn.dataset.pmStorage;
          renderModalContent();
        })
      );
      document.getElementById('pmQtyDec')?.addEventListener('click', () => {
        if (selectedQty > 1) {
          selectedQty--;
          renderModalContent();
        }
      });
      document.getElementById('pmQtyInc')?.addEventListener('click', () => {
        if (selectedQty < product.stock) {
          selectedQty++;
          renderModalContent();
        } else {
          showToast(t('cart.maxStockReached'), 'error');
        }
      });
      document.getElementById('pmAddCartBtn')?.addEventListener('click', () => {
        window.TeleshopCart?.addItem(product.id, selectedQty, selectedStorage, selectedColor.name);
      });
      document.getElementById('pmBuyNowBtn')?.addEventListener('click', () => {
        const added = window.TeleshopCart?.addItem(
          product.id,
          selectedQty,
          selectedStorage,
          selectedColor.name
        );
        if (added) {
          closeModal('productModal');
          window.TeleshopCheckout?.openCheckout();
        }
      });
    }

    renderModalContent();
    openModal('productModal');
  }

  /* ========================================================================
     Wishlist
     ======================================================================== */
  function toggleWishlist(id) {
    if (wishlistIds.includes(id)) {
      wishlistIds = wishlistIds.filter((x) => x !== id);
      showToast(t('wishlist.removedToast'));
    } else {
      wishlistIds.push(id);
      showToast(t('wishlist.addedToast'), 'success');
    }
    saveJson(WISHLIST_KEY, wishlistIds);
    updateWishlistUI();
    refreshCardActionStates();
  }

  function updateWishlistUI() {
    const badge = document.getElementById('wishlistCount');
    if (badge) {
      badge.textContent = String(wishlistIds.length);
      badge.dataset.zero = wishlistIds.length === 0 ? 'true' : 'false';
    }
    renderWishlistDrawer();
  }

  function renderWishlistDrawer() {
    const body = document.getElementById('wishlistDrawerBody');
    if (!body) return;
    const list = wishlistIds.map(getProductById).filter(Boolean);
    if (list.length === 0) {
      body.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">🤍</div>
          <h3>${t('wishlist.emptyTitle')}</h3>
          <p>${t('wishlist.emptyDesc')}</p>
        </div>
      `;
      return;
    }

    body.innerHTML = list
      .map(
        (p) => `
      <div class="drawer-item">
        <img class="drawer-item-img" src="${escapeHtml(p.image)}" alt="${escapeHtml(p.name)}" onerror="this.src='public/images/placeholder-phone.svg'">
        <div>
          <div class="drawer-item-title">${escapeHtml(p.name)}</div>
          <div class="drawer-item-meta">${escapeHtml(p.ram)} • ${escapeHtml(p.storage)} • $${p.priceUsd.toLocaleString('en-US')}</div>
          <div class="drawer-item-bottom">
            <button type="button" class="btn btn-primary btn-sm" data-wl-move="${escapeHtml(p.id)}" ${p.stock <= 0 ? 'disabled' : ''}>${t('wishlist.moveToCart')}</button>
            <button type="button" class="btn btn-danger-outline btn-sm" data-wl-rem="${escapeHtml(p.id)}">${t('wishlist.remove')}</button>
          </div>
        </div>
      </div>
    `
      )
      .join('');

    body.querySelectorAll('[data-wl-move]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pid = btn.dataset.wlMove;
        if (window.TeleshopCart?.addItem(pid, 1)) {
          wishlistIds = wishlistIds.filter((x) => x !== pid);
          saveJson(WISHLIST_KEY, wishlistIds);
          updateWishlistUI();
          refreshCardActionStates();
        }
      });
    });
    body.querySelectorAll('[data-wl-rem]').forEach((btn) => {
      btn.addEventListener('click', () => toggleWishlist(btn.dataset.wlRem));
    });
  }

  /* ========================================================================
     Comparison (Up to 3 Smartphones)
     ======================================================================== */
  function toggleCompare(id) {
    if (compareIds.includes(id)) {
      compareIds = compareIds.filter((x) => x !== id);
      showToast(t('compare.removedToast'));
    } else {
      if (compareIds.length >= 3) {
        showToast(t('compare.maxReached'), 'error');
        return;
      }
      compareIds.push(id);
      showToast(t('compare.addedToast'), 'success');
    }
    saveJson(COMPARE_KEY, compareIds);
    updateCompareUI();
    refreshCardActionStates();
  }

  function clearCompare() {
    compareIds = [];
    saveJson(COMPARE_KEY, compareIds);
    updateCompareUI();
    refreshCardActionStates();
    renderCompareModal();
  }

  function updateCompareUI() {
    const badge = document.getElementById('compareCount');
    if (badge) {
      badge.textContent = String(compareIds.length);
      badge.dataset.zero = compareIds.length === 0 ? 'true' : 'false';
    }
    const tray = document.getElementById('compareTray');
    const trayCount = document.getElementById('compareTrayCount');
    if (tray && trayCount) {
      tray.hidden = compareIds.length === 0;
      trayCount.textContent = `${compareIds.length}/3`;
    }
  }

  function renderCompareModal() {
    const body = document.getElementById('compareModalBody');
    if (!body) return;
    const list = compareIds.map(getProductById).filter(Boolean);

    if (list.length === 0) {
      body.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">⚖️</div>
          <h3>${t('compare.emptyTitle')}</h3>
          <p>${t('compare.emptyDesc')}</p>
        </div>
      `;
      return;
    }

    const rows = [
      { label: t('product.priceLabel'), getter: (p) => `$${p.priceUsd.toLocaleString('en-US')}` },
      { label: t('product.brand'), getter: (p) => p.brand },
      { label: t('product.display'), getter: (p) => `${p.display} (${p.displayType})` },
      { label: t('product.ram'), getter: (p) => p.ram },
      { label: t('product.storage'), getter: (p) => (p.storageVariants || [p.storage]).join(' / ') },
      { label: t('product.processor'), getter: (p) => p.processor },
      { label: t('product.camera'), getter: (p) => p.camera },
      { label: t('product.battery'), getter: (p) => p.battery },
      { label: t('product.os'), getter: (p) => p.os },
    ];

    const headCols = list
      .map(
        (p) => `
      <th>
        <div class="compare-phone-head">
          <img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.name)}" onerror="this.src='public/images/placeholder-phone.svg'">
          <strong>${escapeHtml(p.name)}</strong>
          <button type="button" class="btn btn-danger-outline btn-sm" data-cmp-remove="${escapeHtml(p.id)}">${t('cart.remove')}</button>
        </div>
      </th>
    `
      )
      .join('');

    const bodyRows = rows
      .map((row) => {
        const vals = list.map((p) => row.getter(p));
        const allSame = vals.every((v) => v === vals[0]);
        const cls = !allSame && list.length > 1 ? 'compare-diff' : '';
        return `
          <tr>
            <th>${escapeHtml(row.label)}</th>
            ${vals.map((v) => `<td class="${cls}">${escapeHtml(v)}</td>`).join('')}
          </tr>
        `;
      })
      .join('');

    body.innerHTML = `
      <div class="compare-table-wrap">
        <table class="compare-table">
          <thead>
            <tr>
              <th>${t('compare.specField')}</th>
              ${headCols}
            </tr>
          </thead>
          <tbody>
            ${bodyRows}
          </tbody>
        </table>
      </div>
    `;

    body.querySelectorAll('[data-cmp-remove]').forEach((btn) => {
      btn.addEventListener('click', () => {
        toggleCompare(btn.dataset.cmpRemove);
        renderCompareModal();
      });
    });
  }

  function refreshCardActionStates() {
    document.querySelectorAll('[data-wish-btn]').forEach((btn) => {
      const isWish = wishlistIds.includes(btn.dataset.wishBtn);
      btn.classList.toggle('wishlist-active', isWish);
      btn.title = t(isWish ? 'product.removeFromWishlist' : 'product.addToWishlist');
    });
    document.querySelectorAll('[data-comp-btn]').forEach((btn) => {
      const isComp = compareIds.includes(btn.dataset.compBtn);
      btn.classList.toggle('active', isComp);
      btn.title = t(isComp ? 'product.removeFromCompare' : 'product.addToCompare');
    });
  }

  /* ========================================================================
     Reviews, FAQ, Footer Info Modal
     ======================================================================== */
  function renderReviews() {
    const grid = document.getElementById('reviewsGrid');
    if (!grid) return;
    const list = getDict().reviewsList || [];
    grid.innerHTML = list
      .map(
        (r) => `
      <article class="review-card">
        <div class="review-stars">${'★'.repeat(r.rating)}</div>
        <p class="review-text">“${escapeHtml(r.text)}”</p>
        <div class="review-author">${escapeHtml(r.author)} — ${escapeHtml(r.city)}</div>
        <div class="review-device">${escapeHtml(r.device)}</div>
      </article>
    `
      )
      .join('');
  }

  function renderFaq() {
    const listEl = document.getElementById('faqList');
    if (!listEl) return;
    const list = getDict().faqList || [];
    listEl.innerHTML = list
      .map(
        (item, idx) => `
      <div class="faq-item">
        <button type="button" class="faq-question" aria-expanded="${idx === 0 ? 'true' : 'false'}" data-faq-idx="${idx}">
          <span>${escapeHtml(item.q)}</span>
          <span>${idx === 0 ? '−' : '+'}</span>
        </button>
        <div class="faq-answer" ${idx === 0 ? '' : 'hidden'}>${escapeHtml(item.a)}</div>
      </div>
    `
      )
      .join('');

    listEl.querySelectorAll('.faq-question').forEach((btn) => {
      btn.addEventListener('click', () => {
        const answer = btn.nextElementSibling;
        const isOpen = btn.getAttribute('aria-expanded') === 'true';
        btn.setAttribute('aria-expanded', String(!isOpen));
        btn.lastElementChild.textContent = isOpen ? '+' : '−';
        if (answer) answer.hidden = isOpen;
      });
    });
  }

  function openInfoModal(type) {
    const titleEl = document.getElementById('infoModalTitle');
    const bodyEl = document.getElementById('infoModalBody');
    if (!titleEl || !bodyEl) return;

    const map = {
      delivery: ['footer.infoDeliveryTitle', 'footer.infoDeliveryBody'],
      return: ['footer.infoReturnTitle', 'footer.infoReturnBody'],
      warranty: ['footer.infoWarrantyTitle', 'footer.infoWarrantyBody'],
      privacy: ['footer.infoPrivacyTitle', 'footer.infoPrivacyBody'],
      terms: ['footer.infoTermsTitle', 'footer.infoTermsBody'],
    };
    const keys = map[type];
    if (!keys) return;
    titleEl.textContent = t(keys[0]);
    bodyEl.innerHTML = `<p style="color:var(--text-muted); margin:0;">${escapeHtml(t(keys[1]))}</p>`;
    openModal('infoModal');
  }

  /* ========================================================================
     Authentication & User Account (No plain-text passwords in localStorage)
     ======================================================================== */
  function getCurrentUser() {
    try {
      const raw = sessionStorage.getItem(USER_SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function setCurrentUser(user) {
    if (user) {
      sessionStorage.setItem(USER_SESSION_KEY, JSON.stringify(user));
    } else {
      sessionStorage.removeItem(USER_SESSION_KEY);
    }
    updateAuthButton();
  }

  function updateAuthButton() {
    const user = getCurrentUser();
    const txt = document.getElementById('authNavText');
    const mob = document.getElementById('mobileAuthBtn');
    const label = user ? user.fullName.split(' ')[0] : t('nav.loginRegister');
    if (txt) txt.textContent = label;
    if (mob) mob.textContent = user ? `${t('nav.myAccount')}: ${label}` : t('nav.loginRegister');
  }

  async function hashPassword(password, salt) {
    if (window.crypto?.subtle) {
      const enc = new TextEncoder().encode(`${salt}:${password}`);
      const buf = await window.crypto.subtle.digest('SHA-256', enc);
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
    return `fallback_${salt}_${password.length}`;
  }

  function openAuthOrAccountModal() {
    const user = getCurrentUser();
    if (user) {
      renderAccountDashboard(user);
    } else {
      renderAuthForm('login');
    }
    openModal('authModal');
  }

  function renderAuthForm(tab = 'login', errorMsg = '') {
    const body = document.getElementById('authModalBody');
    if (!body) return;
    const isReg = tab === 'register';

    body.innerHTML = `
      <h3 id="authModalTitle" style="margin:0 0 14px; font-family:var(--font-display);">
        ${isReg ? t('auth.registerTitle') : t('auth.loginTitle')}
      </h3>
      <div class="auth-tabs">
        <button type="button" class="btn ${!isReg ? 'btn-primary' : 'btn-outline'} btn-sm" id="tabLoginBtn">${t('auth.loginTab')}</button>
        <button type="button" class="btn ${isReg ? 'btn-primary' : 'btn-outline'} btn-sm" id="tabRegBtn">${t('auth.registerTab')}</button>
      </div>
      <div class="notice-box">${t('auth.securityNotice')}</div>
      ${errorMsg ? `<div class="error-banner" role="alert">${escapeHtml(errorMsg)}</div>` : ''}
      <form id="authForm" novalidate>
        ${
          isReg
            ? `<div class="form-group">
                <label for="authFullName">${t('auth.fullName')}</label>
                <input id="authFullName" type="text" class="form-control" required>
              </div>`
            : ''
        }
        <div class="form-group">
          <label for="authEmail">${t('auth.email')}</label>
          <input id="authEmail" type="email" class="form-control" required>
        </div>
        ${
          isReg
            ? `<div class="form-group">
                <label for="authPhone">${t('auth.phone')}</label>
                <input id="authPhone" type="tel" class="form-control" placeholder="+998 90 123 45 67" required>
              </div>`
            : ''
        }
        <div class="form-group">
          <label for="authPassword">${t('auth.password')}</label>
          <div class="password-wrap">
            <input id="authPassword" type="password" class="form-control" required minlength="6">
            <button type="button" class="password-toggle" data-pw-toggle="authPassword">👁</button>
          </div>
        </div>
        ${
          isReg
            ? `<div class="form-group">
                <label for="authConfirm">${t('auth.confirmPassword')}</label>
                <div class="password-wrap">
                  <input id="authConfirm" type="password" class="form-control" required minlength="6">
                  <button type="button" class="password-toggle" data-pw-toggle="authConfirm">👁</button>
                </div>
              </div>`
            : ''
        }
        <button type="submit" class="btn btn-primary btn-block">
          ${isReg ? t('auth.registerBtn') : t('auth.loginBtn')}
        </button>
      </form>
    `;

    document.getElementById('tabLoginBtn')?.addEventListener('click', () => renderAuthForm('login'));
    document.getElementById('tabRegBtn')?.addEventListener('click', () => renderAuthForm('register'));

    body.querySelectorAll('[data-pw-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const inp = document.getElementById(btn.dataset.pwToggle);
        if (inp) inp.type = inp.type === 'password' ? 'text' : 'password';
      });
    });

    document.getElementById('authForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = document.getElementById('authEmail')?.value.trim().toLowerCase() || '';
      const password = document.getElementById('authPassword')?.value || '';

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        renderAuthForm(tab, t('auth.errEmail'));
        return;
      }
      if (password.length < 6) {
        renderAuthForm(tab, t('auth.errPasswordLen'));
        return;
      }

      let sessionUsers = {};
      try {
        const parsed = JSON.parse(sessionStorage.getItem(USERS_REG_KEY) || '{}');
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          sessionUsers = parsed;
        }
      } catch {
        sessionUsers = {};
      }

      if (isReg) {
        const fullName = document.getElementById('authFullName')?.value.trim() || '';
        const phone = document.getElementById('authPhone')?.value.trim() || '';
        const confirm = document.getElementById('authConfirm')?.value || '';
        if (fullName.length < 2 || phone.length < 7) {
          renderAuthForm('register', t('auth.errFields'));
          return;
        }
        if (password !== confirm) {
          renderAuthForm('register', t('auth.errPasswordMatch'));
          return;
        }
        const salt = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const digest = await hashPassword(password, salt);
        const userProfile = { fullName, email, phone };
        sessionUsers[email] = { ...userProfile, salt, digest };
        sessionStorage.setItem(USERS_REG_KEY, JSON.stringify(sessionUsers));
        setCurrentUser(userProfile);
        showToast(t('auth.registerSuccess'), 'success');
        renderAccountDashboard(userProfile);
      } else {
        const stored = sessionUsers[email];
        if (!stored) {
          renderAuthForm('login', t('auth.errInvalidLogin'));
          return;
        }
        const digest = await hashPassword(password, stored.salt);
        if (digest !== stored.digest) {
          renderAuthForm('login', t('auth.errInvalidLogin'));
          return;
        }
        const userProfile = { fullName: stored.fullName, email: stored.email, phone: stored.phone };
        setCurrentUser(userProfile);
        showToast(t('auth.loginSuccess'), 'success');
        renderAccountDashboard(userProfile);
      }
    });
  }

  function renderAccountDashboard(user) {
    const body = document.getElementById('authModalBody');
    if (!body) return;

    const orders = window.TeleshopCheckout ? window.TeleshopCheckout.getSavedOrders() : [];
    const wishProducts = wishlistIds.map(getProductById).filter(Boolean);
    const recentProducts = recentIds.map(getProductById).filter(Boolean);

    body.innerHTML = `
      <div style="display:flex; align-items:center; justify-content:space-between; gap:12px; margin-bottom:16px;">
        <div>
          <h3 id="authModalTitle" style="margin:0; font-family:var(--font-display);">${t('auth.accountTitle')}</h3>
          <div style="font-size:0.86rem; color:var(--text-muted);">${escapeHtml(user.fullName)} • ${escapeHtml(user.email)}</div>
        </div>
        <button type="button" class="btn btn-danger-outline btn-sm" id="logoutBtn">${t('nav.logout')}</button>
      </div>

      <div style="padding:14px; border-radius:12px; background:var(--surface-elevated); border:1px solid var(--border); margin-bottom:14px;">
        <strong>${t('auth.profileTab')}</strong>
        <div style="font-size:0.88rem; margin-top:6px;">${escapeHtml(user.fullName)} • ${escapeHtml(user.phone)} • ${escapeHtml(user.email)}</div>
      </div>

      <div style="margin-bottom:14px;">
        <strong>${t('auth.ordersTab')} (${orders.length})</strong>
        ${
          orders.length === 0
            ? `<p style="font-size:0.86rem; color:var(--text-muted);">${t('auth.noOrdersYet')}</p>`
            : orders
                .slice(0, 5)
                .map(
                  (o) => `
              <div style="padding:10px; border-radius:10px; background:var(--surface-elevated); border:1px solid var(--border); margin-top:8px; font-size:0.84rem;">
                <div style="display:flex; justify-content:space-between;">
                  <strong>${escapeHtml(o.orderId)}</strong>
                  <strong style="color:var(--accent);">$${Number(o.totalUsd).toLocaleString('en-US')}</strong>
                </div>
                <div style="color:var(--text-muted);">${escapeHtml(o.orderDate)} • ${escapeHtml(o.paymentMethod)}</div>
              </div>
            `
                )
                .join('')
        }
      </div>

      <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
        <div style="padding:12px; border-radius:10px; background:var(--surface-elevated); border:1px solid var(--border);">
          <strong>${t('auth.wishlistTab')}</strong>
          <div style="font-size:1.3rem; font-weight:800; color:var(--accent);">${wishProducts.length}</div>
        </div>
        <div style="padding:12px; border-radius:10px; background:var(--surface-elevated); border:1px solid var(--border);">
          <strong>${t('auth.recentTab')}</strong>
          <div style="font-size:1.3rem; font-weight:800; color:var(--accent);">${recentProducts.length}</div>
        </div>
      </div>
    `;

    document.getElementById('logoutBtn')?.addEventListener('click', () => {
      setCurrentUser(null);
      showToast(t('auth.logoutSuccess'));
      closeModal('authModal');
    });
  }

  /* ========================================================================
     Modals & Drawers Helpers
     ======================================================================== */
  function openModal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.hidden = true;
    const anyOpen = Array.from(document.querySelectorAll('.modal-backdrop, .drawer-backdrop')).some(
      (m) => !m.hidden
    );
    if (!anyOpen) {
      document.body.style.overflow = '';
    }
  }

  /* ========================================================================
     Event Binding & Initialization
     ======================================================================== */
  function bindEvents() {
    document.getElementById('themeToggleBtn')?.addEventListener('click', () => {
      applyTheme(currentTheme === 'dark' ? 'light' : 'dark');
    });

    document.querySelectorAll('.lang-btn').forEach((btn) => {
      btn.addEventListener('click', () => setLanguage(btn.dataset.lang));
    });

    document.getElementById('navSearchBtn')?.addEventListener('click', () => {
      const inp = document.getElementById('catalogSearch');
      document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
      setTimeout(() => inp?.focus(), 350);
    });

    const dropdown = document.getElementById('brandsDropdown');
    dropdown?.querySelector('.nav-dropdown-trigger')?.addEventListener('click', (e) => {
      e.stopPropagation();
      dropdown.classList.toggle('open');
    });
    document.addEventListener('click', () => dropdown?.classList.remove('open'));

    const mobileBtn = document.getElementById('mobileMenuBtn');
    const mobileNav = document.getElementById('mobileNav');
    mobileBtn?.addEventListener('click', () => {
      const next = !mobileNav.hidden;
      mobileNav.hidden = next;
      mobileBtn.setAttribute('aria-expanded', String(!next));
    });
    mobileNav?.querySelectorAll('a').forEach((a) => {
      a.addEventListener('click', () => {
        mobileNav.hidden = true;
        mobileBtn?.setAttribute('aria-expanded', 'false');
      });
    });

    document.getElementById('cartNavBtn')?.addEventListener('click', () => {
      window.TeleshopCart?.updateUI();
      openModal('cartDrawer');
    });
    document.getElementById('wishlistNavBtn')?.addEventListener('click', () => {
      renderWishlistDrawer();
      openModal('wishlistDrawer');
    });
    document.getElementById('compareNavBtn')?.addEventListener('click', () => {
      renderCompareModal();
      openModal('compareModal');
    });
    document.getElementById('openCompareTrayBtn')?.addEventListener('click', () => {
      renderCompareModal();
      openModal('compareModal');
    });
    document.getElementById('clearCompareTrayBtn')?.addEventListener('click', clearCompare);
    document.getElementById('clearCompareModalBtn')?.addEventListener('click', clearCompare);

    document.getElementById('authNavBtn')?.addEventListener('click', openAuthOrAccountModal);
    document.getElementById('mobileAuthBtn')?.addEventListener('click', () => {
      if (mobileNav) mobileNav.hidden = true;
      openAuthOrAccountModal();
    });

    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
    });
    document.querySelectorAll('.modal-backdrop, .drawer-backdrop').forEach((backdrop) => {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) closeModal(backdrop.id);
      });
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        document.querySelectorAll('.modal-backdrop, .drawer-backdrop').forEach((m) => {
          if (!m.hidden) closeModal(m.id);
        });
      }
    });

    // Catalog search & filter bindings
    const searchInp = document.getElementById('catalogSearch');
    searchInp?.addEventListener('input', (e) => {
      filterState.search = e.target.value;
      visibleLimit = PAGE_SIZE;
      renderSearchSuggestions(filterState.search);
      renderCatalog();
    });
    document.addEventListener('click', (e) => {
      const box = document.getElementById('searchSuggestions');
      if (box && !e.target.closest('.search-box-wrap')) {
        box.hidden = true;
      }
    });

    const bindSelect = (id, key, isCheckbox = false) => {
      const el = document.getElementById(id);
      el?.addEventListener('change', () => {
        filterState[key] = isCheckbox ? el.checked : el.value;
        visibleLimit = PAGE_SIZE;
        renderCatalog();
      });
    };
    bindSelect('filterBrand', 'brand');
    bindSelect('filterRam', 'ram');
    bindSelect('filterStorage', 'storage');
    bindSelect('filterScreen', 'screen');
    bindSelect('filterCamera', 'camera');
    bindSelect('filterBattery', 'battery');
    bindSelect('sortSelect', 'sort');
    bindSelect('filterDiscountOnly', 'discountOnly', true);
    bindSelect('filterInStockOnly', 'inStockOnly', true);

    ['filterMinPrice', 'filterMaxPrice'].forEach((id) => {
      const el = document.getElementById(id);
      el?.addEventListener('input', () => {
        filterState[id === 'filterMinPrice' ? 'minPrice' : 'maxPrice'] = el.value;
        visibleLimit = PAGE_SIZE;
        renderCatalog();
      });
    });

    document.querySelectorAll('.cat-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.cat-tab').forEach((tEl) => tEl.classList.remove('active'));
        tab.classList.add('active');
        filterState.category = tab.dataset.category;
        visibleLimit = PAGE_SIZE;
        renderCatalog();
      });
    });

    document.getElementById('clearFiltersBtn')?.addEventListener('click', clearFilters);
    document.getElementById('emptyClearBtn')?.addEventListener('click', clearFilters);

    document.getElementById('filterDiscountsBtn')?.addEventListener('click', () => {
      clearFilters();
      filterState.discountOnly = true;
      const cb = document.getElementById('filterDiscountOnly');
      if (cb) cb.checked = true;
      renderCatalog();
      document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
    });

    document.getElementById('loadMoreBtn')?.addEventListener('click', () => {
      visibleLimit += PAGE_SIZE;
      renderCatalog();
    });
    document.getElementById('showAllBtn')?.addEventListener('click', () => {
      visibleLimit = getProducts().length + 50;
      renderCatalog();
    });

    document.querySelectorAll('[data-info]').forEach((btn) => {
      btn.addEventListener('click', () => openInfoModal(btn.dataset.info));
    });

    // Active nav highlight on scroll
    const navLinks = document.querySelectorAll('.nav-links a[data-nav]');
    const sections = Array.from(navLinks)
      .map((a) => document.querySelector(a.getAttribute('href')))
      .filter(Boolean);
    window.addEventListener(
      'scroll',
      () => {
        const scrollY = window.scrollY + 120;
        let activeId = 'home';
        for (const sec of sections) {
          if (sec.offsetTop <= scrollY) {
            activeId = sec.id;
          }
        }
        navLinks.forEach((a) => {
          a.classList.toggle('active', a.getAttribute('href') === `#${activeId}`);
        });
      },
      { passive: true }
    );
  }

  function init() {
    applyTheme(currentTheme);
    initBrandsUI();
    initHeroShowcase();
    applyTranslations();
    renderAllSections();
    renderCatalog();
    renderReviews();
    renderFaq();
    updateWishlistUI();
    updateCompareUI();
    window.TeleshopCart?.updateUI();
    bindEvents();
  }

  window.TeleshopApp = {
    t,
    escapeHtml,
    showToast,
    openModal,
    closeModal,
    getCurrentUser,
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

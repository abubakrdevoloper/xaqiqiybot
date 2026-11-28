/**
 * TELESHOP Shopping Cart Module
 * Handles localStorage persistence, stock limits, variant pricing, and drawer rendering.
 */
(function () {
  const CART_KEY = 'teleshop_cart_v1';
  const UZS_PER_USD = 12850;

  let items = loadCart();

  function loadCart() {
    try {
      const raw = localStorage.getItem(CART_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveCart() {
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(items));
    } catch {
      // Ignore storage quota errors
    }
  }

  function getProduct(id) {
    return (window.TELESHOP_PRODUCTS || []).find((p) => p.id === id) || null;
  }

  function makeKey(id, storage, color) {
    return `${id}__${storage || 'base'}__${color || 'default'}`;
  }

  function getProductTotalQtyInCart(productId) {
    return items
      .filter((i) => i.id === productId)
      .reduce((sum, i) => sum + i.quantity, 0);
  }

  function resolveUnitPriceUsd(product, storage) {
    if (
      storage &&
      product.variantPrices &&
      typeof product.variantPrices[storage] === 'number'
    ) {
      return product.variantPrices[storage];
    }
    return product.priceUsd;
  }

  function resolveOldUnitPriceUsd(product, unitPriceUsd) {
    if (product.discountPercent > 0 && product.oldPriceUsd > product.priceUsd) {
      return Math.round(unitPriceUsd / (1 - product.discountPercent / 100));
    }
    return unitPriceUsd;
  }

  function addItem(productId, quantity = 1, storage = '', color = '') {
    const product = getProduct(productId);
    const app = window.TeleshopApp;
    if (!product || product.stock <= 0) {
      app?.showToast(app?.t('product.outOfStock') || 'Out of stock', 'error');
      return false;
    }

    const chosenStorage =
      storage || (product.storageVariants && product.storageVariants[0]) || product.storage;
    const chosenColor =
      color || (product.colors && product.colors[0] && product.colors[0].name) || '';
    const key = makeKey(productId, chosenStorage, chosenColor);

    const existingTotalForProduct = getProductTotalQtyInCart(productId);
    if (existingTotalForProduct + quantity > product.stock) {
      app?.showToast(app?.t('cart.maxStockReached') || 'Maximum stock reached', 'error');
      return false;
    }

    const existing = items.find((i) => i.key === key);
    if (existing) {
      existing.quantity += quantity;
    } else {
      items.push({
        key,
        id: productId,
        storage: chosenStorage,
        color: chosenColor,
        quantity,
      });
    }

    saveCart();
    updateUI();
    app?.showToast(`${product.name} — ${app?.t('cart.addedToast') || 'Added to cart'}`, 'success');
    return true;
  }

  function updateQuantity(key, delta) {
    const idx = items.findIndex((i) => i.key === key);
    if (idx === -1) return;
    const entry = items[idx];
    const product = getProduct(entry.id);
    const app = window.TeleshopApp;

    if (!product) {
      items.splice(idx, 1);
      saveCart();
      updateUI();
      return;
    }

    const nextQty = entry.quantity + delta;
    if (nextQty <= 0) {
      items.splice(idx, 1);
      saveCart();
      updateUI();
      app?.showToast(app?.t('cart.removedToast') || 'Removed from cart');
      return;
    }

    const otherQty = getProductTotalQtyInCart(entry.id) - entry.quantity;
    if (otherQty + nextQty > product.stock) {
      app?.showToast(app?.t('cart.maxStockReached') || 'Maximum stock reached', 'error');
      return;
    }

    entry.quantity = nextQty;
    saveCart();
    updateUI();
  }

  function removeItem(key) {
    items = items.filter((i) => i.key !== key);
    saveCart();
    updateUI();
    const app = window.TeleshopApp;
    app?.showToast(app?.t('cart.removedToast') || 'Removed from cart');
  }

  function clear(silent = false) {
    items = [];
    saveCart();
    updateUI();
    if (!silent) {
      const app = window.TeleshopApp;
      app?.showToast(app?.t('cart.clearedToast') || 'Cart cleared');
    }
  }

  function getSummary() {
    let totalItems = 0;
    let subtotalOriginalUsd = 0;
    let totalUsd = 0;
    const detailed = [];

    for (const entry of items) {
      const product = getProduct(entry.id);
      if (!product || product.stock <= 0) continue;
      const qty = Math.min(entry.quantity, product.stock);
      const unitUsd = resolveUnitPriceUsd(product, entry.storage);
      const oldUnitUsd = resolveOldUnitPriceUsd(product, unitUsd);
      const lineTotalUsd = unitUsd * qty;
      const lineOrigUsd = oldUnitUsd * qty;

      totalItems += qty;
      totalUsd += lineTotalUsd;
      subtotalOriginalUsd += lineOrigUsd;

      detailed.push({
        key: entry.key,
        id: product.id,
        name: product.name,
        brand: product.brand,
        image: product.image,
        storage: entry.storage,
        color: entry.color,
        quantity: qty,
        stock: product.stock,
        unitUsd,
        oldUnitUsd,
        lineTotalUsd,
      });
    }

    const discountSavingsUsd = Math.max(0, subtotalOriginalUsd - totalUsd);
    const totalUzs = Math.round((totalUsd * UZS_PER_USD) / 10000) * 10000;

    return {
      items: detailed,
      totalItems,
      subtotalOriginalUsd,
      discountSavingsUsd,
      totalUsd,
      totalUzs,
    };
  }

  function renderDrawer() {
    const body = document.getElementById('cartDrawerBody');
    const footer = document.getElementById('cartDrawerFooter');
    if (!body || !footer) return;

    const app = window.TeleshopApp;
    const t = (k) => (app ? app.t(k) : k);
    const summary = getSummary();

    if (summary.items.length === 0) {
      body.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">🛒</div>
          <h3>${t('cart.emptyTitle')}</h3>
          <p>${t('cart.emptyDesc')}</p>
          <button type="button" class="btn btn-primary" id="cartContinueEmptyBtn">${t('cart.continueShopping')}</button>
        </div>
      `;
      footer.innerHTML = '';
      document.getElementById('cartContinueEmptyBtn')?.addEventListener('click', () => {
        app?.closeModal('cartDrawer');
      });
      return;
    }

    body.innerHTML = summary.items
      .map(
        (item) => `
      <div class="drawer-item">
        <img class="drawer-item-img" src="${item.image}" alt="${app.escapeHtml(item.name)}" onerror="this.src='public/images/placeholder-phone.svg'">
        <div>
          <div class="drawer-item-title">${app.escapeHtml(item.name)}</div>
          <div class="drawer-item-meta">${app.escapeHtml(item.storage)}${item.color ? ' • ' + app.escapeHtml(item.color) : ''}</div>
          <div class="drawer-item-bottom">
            <div class="qty-control">
              <button type="button" class="qty-btn" data-cart-dec="${app.escapeHtml(item.key)}" aria-label="Decrease">-</button>
              <span class="qty-val">${item.quantity}</span>
              <button type="button" class="qty-btn" data-cart-inc="${app.escapeHtml(item.key)}" aria-label="Increase">+</button>
            </div>
            <div>
              <strong>$${item.lineTotalUsd.toLocaleString('en-US')}</strong>
            </div>
            <button type="button" class="btn btn-danger-outline btn-sm" data-cart-rem="${app.escapeHtml(item.key)}">${t('cart.remove')}</button>
          </div>
        </div>
      </div>
    `
      )
      .join('');

    footer.innerHTML = `
      <div class="summary-line">
        <span>${t('cart.totalItems')}</span>
        <strong>${summary.totalItems}</strong>
      </div>
      <div class="summary-line">
        <span>${t('cart.subtotal')}</span>
        <span>$${summary.subtotalOriginalUsd.toLocaleString('en-US')}</span>
      </div>
      ${
        summary.discountSavingsUsd > 0
          ? `<div class="summary-line" style="color: var(--success);">
              <span>${t('cart.discountSavings')}</span>
              <strong>-$${summary.discountSavingsUsd.toLocaleString('en-US')}</strong>
            </div>`
          : ''
      }
      <div class="summary-line summary-total">
        <span>${t('cart.total')}</span>
        <span>$${summary.totalUsd.toLocaleString('en-US')}</span>
      </div>
      <div class="price-uzs" style="text-align:right; margin-bottom:12px;">
        ${summary.totalUzs.toLocaleString('en-US')} UZS
      </div>
      <div style="display:flex; flex-direction:column; gap:8px;">
        <button type="button" class="btn btn-primary btn-block" id="cartCheckoutBtn">${t('cart.checkout')}</button>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
          <button type="button" class="btn btn-outline btn-sm" id="cartContinueBtn">${t('cart.continueShopping')}</button>
          <button type="button" class="btn btn-danger-outline btn-sm" id="cartClearBtn">${t('cart.clearCart')}</button>
        </div>
      </div>
    `;

    body.querySelectorAll('[data-cart-dec]').forEach((btn) =>
      btn.addEventListener('click', () => updateQuantity(btn.dataset.cartDec, -1))
    );
    body.querySelectorAll('[data-cart-inc]').forEach((btn) =>
      btn.addEventListener('click', () => updateQuantity(btn.dataset.cartInc, 1))
    );
    body.querySelectorAll('[data-cart-rem]').forEach((btn) =>
      btn.addEventListener('click', () => removeItem(btn.dataset.cartRem))
    );

    document.getElementById('cartContinueBtn')?.addEventListener('click', () => {
      app?.closeModal('cartDrawer');
    });
    document.getElementById('cartClearBtn')?.addEventListener('click', () => clear());
    document.getElementById('cartCheckoutBtn')?.addEventListener('click', () => {
      app?.closeModal('cartDrawer');
      window.TeleshopCheckout?.openCheckout();
    });
  }

  function updateBadge() {
    const badge = document.getElementById('cartCount');
    if (!badge) return;
    const summary = getSummary();
    badge.textContent = String(summary.totalItems);
    badge.dataset.zero = summary.totalItems === 0 ? 'true' : 'false';
  }

  function updateUI() {
    updateBadge();
    renderDrawer();
  }

  window.TeleshopCart = {
    addItem,
    updateQuantity,
    removeItem,
    clear,
    getSummary,
    updateUI,
  };
})();

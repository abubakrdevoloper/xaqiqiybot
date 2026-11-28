/**
 * TELESHOP Checkout & Telegram Order Submission Module
 */
(function () {
  const ORDERS_KEY = 'teleshop_orders_v1';

  function getSavedOrders() {
    try {
      const raw = localStorage.getItem(ORDERS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveOrderRecord(order) {
    try {
      const orders = getSavedOrders();
      orders.unshift(order);
      localStorage.setItem(ORDERS_KEY, JSON.stringify(orders.slice(0, 25)));
    } catch {
      // Ignore storage errors
    }
  }

  function openCheckout() {
    const app = window.TeleshopApp;
    const cart = window.TeleshopCart;
    if (!app || !cart) return;

    const summary = cart.getSummary();
    if (summary.items.length === 0) {
      app.showToast(app.t('checkout.errEmptyCart'), 'error');
      app.openModal('cartDrawer');
      return;
    }

    renderCheckoutForm();
    app.openModal('checkoutModal');
  }

  function renderCheckoutForm(preservedValues = null, errorMessage = '') {
    const body = document.getElementById('checkoutModalBody');
    const app = window.TeleshopApp;
    const cart = window.TeleshopCart;
    if (!body || !app || !cart) return;

    const t = (k) => app.t(k);
    const summary = cart.getSummary();
    const user = app.getCurrentUser ? app.getCurrentUser() : null;

    const vals = preservedValues || {
      fullName: user?.fullName || '',
      phone: user?.phone || '',
      email: user?.email || '',
      city: 'Tashkent',
      district: '',
      address: '',
      paymentMethod: 'Cash on Delivery',
      comments: '',
    };

    const itemsHtml = summary.items
      .map(
        (item) => `
      <div class="summary-line" style="align-items:flex-start; gap:10px;">
        <div>
          <strong>${app.escapeHtml(item.name)}</strong>
          <div style="font-size:0.78rem; color:var(--text-muted);">
            ${app.escapeHtml(item.storage)}${item.color ? ' • ' + app.escapeHtml(item.color) : ''} × ${item.quantity}
          </div>
        </div>
        <strong>$${item.lineTotalUsd.toLocaleString('en-US')}</strong>
      </div>
    `
      )
      .join('');

    body.innerHTML = `
      ${errorMessage ? `<div class="error-banner" role="alert"><strong>${t('checkout.errorTitle')}:</strong> ${app.escapeHtml(errorMessage)}</div>` : ''}
      <form id="checkoutForm" class="checkout-layout" novalidate>
        <div>
          <h4 style="margin:0 0 12px;">${t('checkout.customerSection')}</h4>
          <div class="form-grid">
            <div class="form-group full">
              <label for="coFullName">${t('checkout.fullName')}</label>
              <input id="coFullName" type="text" class="form-control" required value="${app.escapeHtml(vals.fullName)}" placeholder="${app.escapeHtml(t('checkout.fullNamePlaceholder'))}">
            </div>
            <div class="form-group">
              <label for="coPhone">${t('checkout.phone')}</label>
              <input id="coPhone" type="tel" class="form-control" required value="${app.escapeHtml(vals.phone)}" placeholder="${app.escapeHtml(t('checkout.phonePlaceholder'))}">
            </div>
            <div class="form-group">
              <label for="coEmail">${t('checkout.email')}</label>
              <input id="coEmail" type="email" class="form-control" value="${app.escapeHtml(vals.email)}" placeholder="${app.escapeHtml(t('checkout.emailPlaceholder'))}">
            </div>
            <div class="form-group">
              <label for="coCity">${t('checkout.city')}</label>
              <input id="coCity" type="text" class="form-control" required value="${app.escapeHtml(vals.city)}" placeholder="${app.escapeHtml(t('checkout.cityPlaceholder'))}">
            </div>
            <div class="form-group">
              <label for="coDistrict">${t('checkout.district')}</label>
              <input id="coDistrict" type="text" class="form-control" required value="${app.escapeHtml(vals.district)}" placeholder="${app.escapeHtml(t('checkout.districtPlaceholder'))}">
            </div>
            <div class="form-group full">
              <label for="coAddress">${t('checkout.address')}</label>
              <input id="coAddress" type="text" class="form-control" required value="${app.escapeHtml(vals.address)}" placeholder="${app.escapeHtml(t('checkout.addressPlaceholder'))}">
            </div>
          </div>

          <h4 style="margin:10px 0 10px;">${t('checkout.paymentSection')}</h4>
          <div class="payment-options">
            <label class="payment-card">
              <input type="radio" name="paymentMethod" value="Cash on Delivery" ${vals.paymentMethod === 'Cash on Delivery' ? 'checked' : ''}>
              <span>${t('checkout.payCod')}</span>
            </label>
            <label class="payment-card">
              <input type="radio" name="paymentMethod" value="Bank Card" ${vals.paymentMethod === 'Bank Card' ? 'checked' : ''}>
              <span>${t('checkout.payCard')}</span>
            </label>
            <label class="payment-card">
              <input type="radio" name="paymentMethod" value="Click" ${vals.paymentMethod === 'Click' ? 'checked' : ''}>
              <span>${t('checkout.payClick')}</span>
            </label>
            <label class="payment-card">
              <input type="radio" name="paymentMethod" value="Payme" ${vals.paymentMethod === 'Payme' ? 'checked' : ''}>
              <span>${t('checkout.payPayme')}</span>
            </label>
          </div>
          <div class="notice-box">${t('checkout.paymentNotice')}</div>

          <div class="form-group full">
            <label for="coComments">${t('checkout.comments')}</label>
            <textarea id="coComments" rows="2" class="form-control" placeholder="${app.escapeHtml(t('checkout.commentsPlaceholder'))}">${app.escapeHtml(vals.comments)}</textarea>
          </div>
        </div>

        <div>
          <div class="about-card" style="padding:20px;">
            <h4 style="margin:0 0 14px;">${t('checkout.orderSummary')}</h4>
            <div style="max-height:260px; overflow-y:auto; margin-bottom:14px;">
              ${itemsHtml}
            </div>
            ${
              summary.discountSavingsUsd > 0
                ? `<div class="summary-line" style="color:var(--success);">
                    <span>${t('cart.discountSavings')}</span>
                    <strong>-$${summary.discountSavingsUsd.toLocaleString('en-US')}</strong>
                  </div>`
                : ''
            }
            <div class="summary-line summary-total">
              <span>${t('cart.total')}</span>
              <span>$${summary.totalUsd.toLocaleString('en-US')}</span>
            </div>
            <div class="price-uzs" style="text-align:right; margin-bottom:16px;">
              ${summary.totalUzs.toLocaleString('en-US')} UZS
            </div>
            <button type="submit" class="btn btn-primary btn-lg btn-block" id="confirmOrderBtn">
              ${t('checkout.confirmOrder')}
            </button>
          </div>
        </div>
      </form>
    `;

    document.getElementById('checkoutForm')?.addEventListener('submit', handleOrderSubmit);
  }

  async function handleOrderSubmit(e) {
    e.preventDefault();
    const app = window.TeleshopApp;
    const cart = window.TeleshopCart;
    if (!app || !cart) return;

    const t = (k) => app.t(k);
    const summary = cart.getSummary();
    if (summary.items.length === 0) {
      renderCheckoutForm(null, t('checkout.errEmptyCart'));
      return;
    }

    const paymentInput = document.querySelector('input[name="paymentMethod"]:checked');
    const values = {
      fullName: document.getElementById('coFullName')?.value.trim() || '',
      phone: document.getElementById('coPhone')?.value.trim() || '',
      email: document.getElementById('coEmail')?.value.trim() || '',
      city: document.getElementById('coCity')?.value.trim() || '',
      district: document.getElementById('coDistrict')?.value.trim() || '',
      address: document.getElementById('coAddress')?.value.trim() || '',
      paymentMethod: paymentInput ? paymentInput.value : 'Cash on Delivery',
      comments: document.getElementById('coComments')?.value.trim() || '',
    };

    if (values.fullName.length < 2) {
      renderCheckoutForm(values, t('checkout.errInvalidName'));
      return;
    }
    const digits = (values.phone.match(/\d/g) || []).length;
    if (!/^[+\d()\s-]{7,32}$/.test(values.phone) || digits < 7) {
      renderCheckoutForm(values, t('checkout.errInvalidPhone'));
      return;
    }
    if (values.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) {
      renderCheckoutForm(values, t('checkout.errInvalidEmail'));
      return;
    }
    if (values.city.length < 2 || values.district.length < 2 || values.address.length < 4) {
      renderCheckoutForm(values, t('checkout.errInvalidAddress'));
      return;
    }

    const btn = document.getElementById('confirmOrderBtn');
    if (btn) {
      btn.disabled = true;
      btn.textContent = t('checkout.submitting');
    }

    const payload = {
      customer: {
        fullName: values.fullName,
        phone: values.phone,
        email: values.email,
        city: values.city,
        district: values.district,
        address: values.address,
        comments: values.comments,
      },
      paymentMethod: values.paymentMethod,
      items: summary.items.map((i) => ({
        id: i.id,
        storage: i.storage,
        color: i.color,
        quantity: i.quantity,
      })),
    };

    try {
      const response = await fetch('/api/order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await response.json().catch(() => null);
      if (!response.ok || !data || data.ok !== true) {
        const msg =
          data?.message ||
          (response.status === 404 || response.status === 405
            ? t('checkout.errServerOffline')
            : `Server error (${response.status})`);
        // Preserve cart and form inputs on any error
        renderCheckoutForm(values, msg);
        return;
      }

      // Only clear cart after confirmed server/Telegram success
      saveOrderRecord({
        orderId: data.orderId,
        totalUsd: data.totalUsd,
        totalUzs: data.totalUzs,
        orderDate: data.orderDate,
        paymentMethod: data.paymentMethod,
        items: data.items,
      });
      cart.clear(true);

      const body = document.getElementById('checkoutModalBody');
      if (body) {
        body.innerHTML = `
          <div class="success-box">
            <div style="font-size:3rem;">✅</div>
            <h2 style="margin:8px 0;">${t('checkout.successTitle')}</h2>
            <p style="color:var(--text-muted); max-width:520px; margin:0 auto;">${t('checkout.successDesc')}</p>
            <div style="margin-top:16px; font-size:0.86rem; color:var(--text-muted);">${t('checkout.orderIdLabel')}</div>
            <div class="order-id-pill">${app.escapeHtml(data.orderId)}</div>
            <div style="font-weight:700; margin-bottom:18px;">
              $${Number(data.totalUsd).toLocaleString('en-US')} (${Number(data.totalUzs).toLocaleString('en-US')} UZS)
            </div>
            <button type="button" class="btn btn-primary" id="checkoutDoneBtn">${t('checkout.closeBtn')}</button>
          </div>
        `;
        document.getElementById('checkoutDoneBtn')?.addEventListener('click', () => {
          app.closeModal('checkoutModal');
        });
      }
      app.showToast(`${t('checkout.successTitle')} ${data.orderId}`, 'success');
    } catch {
      renderCheckoutForm(values, t('checkout.errServerOffline'));
    }
  }

  window.TeleshopCheckout = {
    openCheckout,
    getSavedOrders,
  };
})();

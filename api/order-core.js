const crypto = require('crypto');
const catalog = require('./catalog-data.json');

const MAX_BODY_BYTES = 32 * 1024;
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 8;
const UZS_PER_USD = 12850;
const ALLOWED_PAYMENT_METHODS = new Set([
  'Cash on Delivery',
  'Bank Card',
  'Click',
  'Payme',
]);

const BASE_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store, max-age=0',
};

// Lightweight per-instance sliding-window rate limiter
const rateBuckets = new Map();

function normalizeHeaders(headers = {}) {
  const normalized = {};
  for (const [k, v] of Object.entries(headers)) {
    normalized[String(k).toLowerCase()] = v;
  }
  return normalized;
}

function getClientIp(headers, fallbackAddress) {
  const h = normalizeHeaders(headers);
  const netlifyIp = h['x-nf-client-connection-ip'];
  if (typeof netlifyIp === 'string' && netlifyIp.trim()) {
    return netlifyIp.trim();
  }
  const fwd = h['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) {
    return fwd.split(',')[0].trim();
  }
  return fallbackAddress || 'unknown';
}

function checkRateLimit(ip) {
  const now = Date.now();
  const timestamps = (rateBuckets.get(ip) || []).filter(
    (ts) => now - ts < RATE_LIMIT_WINDOW_MS
  );
  if (timestamps.length >= RATE_LIMIT_MAX_REQUESTS) {
    rateBuckets.set(ip, timestamps);
    return false;
  }
  timestamps.push(now);
  rateBuckets.set(ip, timestamps);
  if (rateBuckets.size > 2000) {
    // Prevent unbounded memory growth across warm invocations
    const oldestKey = rateBuckets.keys().next().value;
    rateBuckets.delete(oldestKey);
  }
  return true;
}

function sanitizeText(value, maxLen = 200) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function formatUzs(amount) {
  return `${Math.round(amount).toLocaleString('en-US')} UZS`;
}

function generateOrderId() {
  const num = crypto.randomInt(100000, 999999);
  return `#${num}`;
}

function formatOrderTimestamp() {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Tashkent',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(new Date());
    const get = (type) => parts.find((p) => p.type === type)?.value || '00';
    return `${get('year')}-${get('month')}-${get('day')} ${get('hour')}:${get('minute')}:${get('second')} (Tashkent)`;
  } catch {
    return new Date().toISOString();
  }
}

function jsonResponse(status, body, extraHeaders = {}) {
  return {
    status,
    headers: { ...BASE_HEADERS, ...extraHeaders },
    body,
  };
}

function makeBodyErrorResponse(errorCode) {
  if (errorCode === 'PAYLOAD_TOO_LARGE') {
    return jsonResponse(413, {
      ok: false,
      errorCode: 'PAYLOAD_TOO_LARGE',
      message: 'Order payload exceeds maximum allowed size.',
    });
  }
  return jsonResponse(400, {
    ok: false,
    errorCode: 'INVALID_JSON',
    message: 'Invalid JSON request payload.',
  });
}

/**
 * Shared order validation, authoritative catalog pricing check, and Telegram dispatch.
 */
async function processOrder({ method, headers, body, remoteAddress }) {
  if (method !== 'POST') {
    return jsonResponse(
      405,
      {
        ok: false,
        errorCode: 'METHOD_NOT_ALLOWED',
        message: 'Method not allowed. Use POST.',
      },
      { Allow: 'POST' }
    );
  }

  const clientIp = getClientIp(headers, remoteAddress);
  if (!checkRateLimit(clientIp)) {
    return jsonResponse(
      429,
      {
        ok: false,
        errorCode: 'RATE_LIMITED',
        message: 'Too many order attempts. Please wait one minute and try again.',
      },
      { 'Retry-After': '60' }
    );
  }

  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!botToken || !chatId) {
    return jsonResponse(503, {
      ok: false,
      errorCode: 'TELEGRAM_NOT_CONFIGURED',
      message:
        'Telegram Bot integration is not configured on the server. Set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in your hosting environment variables.',
    });
  }

  const customer = body?.customer || {};
  const fullName = sanitizeText(customer.fullName, 100);
  const phone = sanitizeText(customer.phone, 32);
  const email = sanitizeText(customer.email || '', 120);
  const city = sanitizeText(customer.city, 60);
  const district = sanitizeText(customer.district, 80);
  const address = sanitizeText(customer.address, 220);
  const comments = sanitizeText(customer.comments || '', 400);
  const paymentMethod = sanitizeText(body?.paymentMethod, 40);
  const rawItems = Array.isArray(body?.items) ? body.items : [];

  if (fullName.length < 2) {
    return jsonResponse(400, {
      ok: false,
      errorCode: 'INVALID_NAME',
      message: 'Customer full name must be at least 2 characters.',
    });
  }

  const digitsCount = (phone.match(/\d/g) || []).length;
  if (!/^[+\d()\s-]{7,32}$/.test(phone) || digitsCount < 7) {
    return jsonResponse(400, {
      ok: false,
      errorCode: 'INVALID_PHONE',
      message: 'Please provide a valid phone number.',
    });
  }

  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return jsonResponse(400, {
      ok: false,
      errorCode: 'INVALID_EMAIL',
      message: 'Invalid email address format.',
    });
  }

  if (city.length < 2 || district.length < 2 || address.length < 4) {
    return jsonResponse(400, {
      ok: false,
      errorCode: 'INVALID_ADDRESS',
      message: 'City, district, and full delivery address are required.',
    });
  }

  if (!ALLOWED_PAYMENT_METHODS.has(paymentMethod)) {
    return jsonResponse(400, {
      ok: false,
      errorCode: 'INVALID_PAYMENT_METHOD',
      message: 'Selected payment method is not supported.',
    });
  }

  if (rawItems.length === 0 || rawItems.length > 30) {
    return jsonResponse(400, {
      ok: false,
      errorCode: 'INVALID_ITEMS',
      message: 'Order must contain between 1 and 30 product line items.',
    });
  }

  // Server-side authoritative catalog verification (never trust browser prices)
  const verifiedItems = [];
  const requestedQtyByProduct = new Map();
  let totalUsd = 0;

  for (const item of rawItems) {
    const productId = sanitizeText(item?.id, 64);
    const product = catalog[productId];
    if (!product) {
      return jsonResponse(400, {
        ok: false,
        errorCode: 'UNKNOWN_PRODUCT',
        message: `Unknown product ID: ${productId || 'empty'}.`,
      });
    }

    const quantity = Number(item?.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
      return jsonResponse(400, {
        ok: false,
        errorCode: 'INVALID_QUANTITY',
        message: `Invalid quantity for ${product.name}.`,
      });
    }

    const combinedQty = (requestedQtyByProduct.get(productId) || 0) + quantity;
    if (product.stock <= 0 || combinedQty > product.stock) {
      return jsonResponse(409, {
        ok: false,
        errorCode: 'INSUFFICIENT_STOCK',
        message: `${product.name} has only ${product.stock} unit(s) available in stock.`,
      });
    }
    requestedQtyByProduct.set(productId, combinedQty);

    const requestedStorage = sanitizeText(item?.storage || '', 24);
    const validVariants = Array.isArray(product.storageVariants)
      ? product.storageVariants
      : [];
    const chosenStorage = validVariants.includes(requestedStorage)
      ? requestedStorage
      : validVariants[0] || '';

    const unitPriceUsd =
      chosenStorage &&
      product.variantPrices &&
      typeof product.variantPrices[chosenStorage] === 'number'
        ? product.variantPrices[chosenStorage]
        : product.priceUsd;

    const chosenColor = sanitizeText(item?.color || '', 40);
    const lineTotalUsd = unitPriceUsd * quantity;
    totalUsd += lineTotalUsd;

    verifiedItems.push({
      id: product.id,
      name: product.name,
      storage: chosenStorage,
      color: chosenColor,
      quantity,
      unitPriceUsd,
      lineTotalUsd,
    });
  }

  const totalUzs = Math.round((totalUsd * UZS_PER_USD) / 10000) * 10000;
  const orderId = generateOrderId();
  const orderDate = formatOrderTimestamp();

  const itemLines = verifiedItems
    .map((item) => {
      const variantDetails = [item.storage, item.color].filter(Boolean).join(', ');
      const title = variantDetails
        ? `${item.name} (${variantDetails})`
        : item.name;
      return [
        `Product: <b>${escapeHtml(title)}</b>`,
        `Quantity: ${item.quantity}`,
        `Price: $${item.unitPriceUsd.toLocaleString('en-US')} (Subtotal: $${item.lineTotalUsd.toLocaleString('en-US')})`,
      ].join('\n');
    })
    .join('\n\n');

  const customerLines = [
    `Name: ${escapeHtml(fullName)}`,
    `Phone: ${escapeHtml(phone)}`,
    email ? `Email: ${escapeHtml(email)}` : null,
    `City: ${escapeHtml(city)}`,
    `District: ${escapeHtml(district)}`,
    `Address: ${escapeHtml(address)}`,
  ]
    .filter(Boolean)
    .join('\n');

  const telegramMessage = [
    `🛍 <b>NEW TELESHOP ORDER</b>`,
    ``,
    `🆔 <b>Order ID:</b> ${escapeHtml(orderId)}`,
    ``,
    `👤 <b>CUSTOMER INFORMATION</b>`,
    ``,
    customerLines,
    ``,
    `📦 <b>ORDER DETAILS</b>`,
    ``,
    itemLines,
    ``,
    `💰 <b>TOTAL ORDER:</b> $${totalUsd.toLocaleString('en-US')} (${formatUzs(totalUzs)})`,
    ``,
    `💳 <b>Payment Method:</b> ${escapeHtml(paymentMethod)}`,
    comments ? `📝 <b>Comments:</b> ${escapeHtml(comments)}` : null,
    ``,
    `🕒 <b>Order Date:</b> ${escapeHtml(orderDate)}`,
    ``,
    `<b>TELESHOP — NEW ORDER RECEIVED!</b>`,
  ]
    .filter((line) => line !== null)
    .join('\n');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);

  try {
    const tgResponse = await fetch(
      `https://api.telegram.org/bot${botToken}/sendMessage`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: telegramMessage,
          parse_mode: 'HTML',
          disable_web_page_preview: true,
        }),
        signal: controller.signal,
      }
    );

    const tgData = await tgResponse.json().catch(() => null);
    if (!tgResponse.ok || !tgData || tgData.ok !== true) {
      return jsonResponse(502, {
        ok: false,
        errorCode: 'TELEGRAM_API_ERROR',
        message:
          'Failed to deliver order notification to Telegram. Please verify TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID.',
      });
    }

    return jsonResponse(200, {
      ok: true,
      orderId,
      totalUsd,
      totalUzs,
      orderDate,
      items: verifiedItems,
      paymentMethod,
    });
  } catch (err) {
    const isTimeout = err?.name === 'AbortError';
    return jsonResponse(isTimeout ? 504 : 502, {
      ok: false,
      errorCode: isTimeout ? 'TELEGRAM_TIMEOUT' : 'TELEGRAM_NETWORK_ERROR',
      message: isTimeout
        ? 'Telegram API request timed out. Your cart was preserved so you can try again.'
        : 'Unable to reach Telegram API. Your cart was preserved so you can try again.',
    });
  } finally {
    clearTimeout(timeout);
  }
}

module.exports = {
  MAX_BODY_BYTES,
  makeBodyErrorResponse,
  processOrder,
};

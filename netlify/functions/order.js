const {
  MAX_BODY_BYTES,
  makeBodyErrorResponse,
  processOrder,
} = require('../../api/order-core');

function parseNetlifyBody(event) {
  if (!event.body) return {};
  const raw = event.isBase64Encoded
    ? Buffer.from(event.body, 'base64').toString('utf8')
    : event.body;

  if (Buffer.byteLength(raw, 'utf8') > MAX_BODY_BYTES) {
    throw new Error('PAYLOAD_TOO_LARGE');
  }
  return JSON.parse(raw);
}

function toNetlifyResponse(result) {
  return {
    statusCode: result.status,
    headers: result.headers,
    body: JSON.stringify(result.body),
  };
}

/**
 * Netlify Serverless Function adapter for POST /api/order.
 */
exports.handler = async function handler(event) {
  const method = (event.httpMethod || 'GET').toUpperCase();
  const headers = event.headers || {};

  let body = null;
  if (method === 'POST') {
    try {
      body = parseNetlifyBody(event);
    } catch (err) {
      return toNetlifyResponse(makeBodyErrorResponse(err.message));
    }
  }

  const result = await processOrder({ method, headers, body });
  return toNetlifyResponse(result);
};

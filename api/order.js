const {
  MAX_BODY_BYTES,
  makeBodyErrorResponse,
  processOrder,
} = require('./order-core');

async function readRawBody(req) {
  if (req.body && typeof req.body === 'object') {
    const serialized = JSON.stringify(req.body);
    if (Buffer.byteLength(serialized, 'utf8') > MAX_BODY_BYTES) {
      throw new Error('PAYLOAD_TOO_LARGE');
    }
    return req.body;
  }

  return new Promise((resolve, reject) => {
    let bytes = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      bytes += chunk.length;
      if (bytes > MAX_BODY_BYTES) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        if (!raw) {
          resolve({});
          return;
        }
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', () => reject(new Error('READ_ERROR')));
  });
}

function sendResult(res, result) {
  Object.entries(result.headers).forEach(([key, value]) => {
    res.setHeader(key, value);
  });
  return res.status(result.status).json(result.body);
}

module.exports = async function handler(req, res) {
  let body = null;
  if (req.method === 'POST') {
    try {
      body = await readRawBody(req);
    } catch (err) {
      return sendResult(res, makeBodyErrorResponse(err.message));
    }
  }

  const result = await processOrder({
    method: req.method,
    headers: req.headers,
    body,
    remoteAddress: req.socket?.remoteAddress,
  });
  return sendResult(res, result);
};

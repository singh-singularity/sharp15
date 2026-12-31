// Local mock of the Google Sheet web app (docs/google-sheet-backend.gs).
// It speaks the same simple protocol so the backup can be tested offline.
import http from 'node:http';

const PORT = Number(process.env.MOCK_SHEET_PORT || 3199);
const MAX_CHARS = 45000;
const CODE_RE = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/;
const rows = new Map();

function send(res, status, body) {
  res.writeHead(status, {
    'content-type': 'application/json',
    'access-control-allow-origin': '*',
    'cache-control': 'no-store',
  });
  res.end(JSON.stringify(body));
}

function read(code) {
  const row = rows.get(code);
  if (!row) return { ok: false, error: 'not-found' };
  return { ok: true, code, updatedAt: row.updatedAt, savedAt: row.savedAt, state: row.state };
}

function save(body) {
  if (typeof body.updatedAt !== 'number' || !Number.isFinite(body.updatedAt)) {
    return { ok: false, error: 'bad-time' };
  }
  if (!body.state || typeof body.state !== 'object') return { ok: false, error: 'bad-state' };
  const text = JSON.stringify(body.state);
  if (text.length > MAX_CHARS) return { ok: false, error: 'too-big' };
  const old = rows.get(body.code);
  const now = new Date().toISOString();
  if (old && body.updatedAt < old.updatedAt) {
    return { ok: true, code: body.code, savedAt: old.savedAt, skipped: true };
  }
  rows.set(body.code, { updatedAt: body.updatedAt, savedAt: now, state: body.state });
  return { ok: true, code: body.code, savedAt: now };
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url ?? '/', `http://127.0.0.1:${PORT}`);
  if (req.method === 'GET') {
    if (url.searchParams.get('action') !== 'read') return send(res, 200, { ok: false, error: 'bad-action' });
    const code = (url.searchParams.get('code') ?? '').toUpperCase();
    if (!CODE_RE.test(code)) return send(res, 200, { ok: false, error: 'bad-code' });
    return send(res, 200, read(code));
  }
  if (req.method === 'POST') {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
    });
    req.on('end', () => {
      let body;
      try {
        body = JSON.parse(raw || '{}');
      } catch {
        return send(res, 200, { ok: false, error: 'bad-json' });
      }
      if (body.action !== 'save') return send(res, 200, { ok: false, error: 'bad-action' });
      const code = String(body.code ?? '').toUpperCase();
      if (!CODE_RE.test(code)) return send(res, 200, { ok: false, error: 'bad-code' });
      return send(res, 200, save({ ...body, code }));
    });
    return;
  }
  send(res, 405, { ok: false, error: 'method' });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`mock sheet on http://127.0.0.1:${PORT}/exec`);
});

import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

export const panelPath = '/api/shuliu-workbench';

function send(res, status, value) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(value));
}

export function panelRoute(app) {
  return { kind: 'prefix', path: panelPath, async handler(req, res) {
    try {
      const { value, error } = await app;
      if (error) return send(res, 503, { error: '数流工坊本地服务启动失败' });
      const page = new URL(req.url, value.url);
      const path = page.pathname.slice(panelPath.length);
      if (path === '/entry' && req.method === 'GET') return send(res, 200, { url: value.url, frame: `${panelPath}/` });
      if (!['GET', 'POST'].includes(req.method) || !path.startsWith('/') || path.startsWith('//')) return send(res, 404, { error: '找不到工作台地址' });
      if (path.startsWith('/api/') && req.method === 'POST') {
        const origin = req.headers.origin;
        const allowed = ['dsh-app://app', `http://${req.headers.host}`, `https://${req.headers.host}`];
        if ((origin && !allowed.includes(origin)) || ['cross-site', 'same-site'].includes(req.headers['sec-fetch-site'])) return send(res, 403, { error: '请在 Harness 内执行工作流' });
      }

      const target = new URL(value.url);
      target.pathname = path;
      target.search = page.search;
      const response = await fetch(target, {
        method: req.method, redirect: 'error', signal: AbortSignal.timeout(120000),
        ...(req.method === 'POST' ? { headers: { 'content-type': req.headers['content-type'] ?? '' }, body: req, duplex: 'half' } : {}),
      });
      for (const key of ['content-type', 'content-disposition', 'cache-control', 'referrer-policy', 'x-content-type-options']) {
        const header = response.headers.get(key);
        if (header) res.setHeader(key, header);
      }
      const csp = response.headers.get('content-security-policy');
      if (csp) res.setHeader('Content-Security-Policy', csp.replace("frame-ancestors 'none'", "frame-ancestors 'self'"));
      res.setHeader('X-Frame-Options', 'SAMEORIGIN');
      res.statusCode = response.status;
      if (response.body) await pipeline(Readable.fromWeb(response.body), res);
      else res.end();
    } catch {
      if (!res.headersSent) send(res, 502, { error: '无法读取数流工坊本地服务' });
    }
  } };
}

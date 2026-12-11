import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ZodError } from 'zod';
import { maxFile, parseDataset, downloadDataset, toCsv } from './datasets.mjs';
import { fetchApiDataset, queryDatabaseDataset } from './connectors.mjs';
import { applyUpgrade, loadUpdates } from './updates.mjs';
import { directProvider, generateDraft, generateStep } from './planner.mjs';
import { Conflict, Missing, newId, release, Store } from './store.mjs';

const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const security = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY', 'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'" };

function send(res, status, value) {
  res.writeHead(status, { ...security, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(value));
}

async function json(req) {
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] ?? '')) throw new Error('请求体必须是 JSON');
  const chunks = [];
  let length = 0;
  for await (const chunk of req) {
    length += chunk.length;
    if (length > 15 * 1024 * 1024) throw new Error('请求体过大');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

const revision = value => {
  if (!Number.isSafeInteger(value) || value < 1) throw new Error('缺少有效的工作流版本号');
  return value;
};

export async function startWorkbench({ port = 4317, directory, provider = directProvider() } = {}) {
  const dist = fileURLToPath(new URL('../dist/', import.meta.url));
  await readFile(resolve(dist, 'index.html')).catch(() => { throw new Error('缺少前端构建产物，请先运行 npm run build'); });
  const waitlist = new Map();
  let origin;
  let store;
  const server = createServer(async (req, res) => {
    try {
      if (!/^((127\.0\.0\.1)|(localhost))(?::\d+)?$/i.test(req.headers.host ?? '')) return send(res, 403, { error: '工作台仅接受本机访问' });
      if (!store) return send(res, 503, { error: '正在打开本地项目' });
      const url = new URL(req.url, origin);
      const path = url.pathname;
      if (req.method === 'GET' && path === '/api/health') return send(res, 200, { service: 'shuliu-workbench', provider: provider?.name ?? null, release });
      if (req.method === 'GET' && path === '/api/updates') return send(res, 200, await loadUpdates(release.version));
      if (req.method === 'GET' && path === '/api/project') return send(res, 200, store.view(url.searchParams.has('version') ? revision(Number(url.searchParams.get('version'))) : undefined));
      if (req.method === 'GET' && path.startsWith('/api/draft/')) {
        const entry = waitlist.get(path.slice('/api/draft/'.length));
        if (!entry || entry.expires < Date.now()) throw new Missing('该草稿链接已过期');
        return send(res, 200, entry.draft);
      }
      const resultMatch = path.match(/^\/api\/runs\/([a-f0-9-]{36})\/nodes\/([a-f0-9-]{36})(\/csv)?$/);
      if (req.method === 'GET' && resultMatch) {
        const result = await store.result(resultMatch[1], resultMatch[2]);
        if (resultMatch[3]) {
          res.writeHead(200, { ...security, 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="shuliu-result.csv"', 'Cache-Control': 'no-store' });
          return res.end(toCsv(result));
        }
        return send(res, 200, { ...result, rows: result.rows.slice(0, 200) });
      }
      const datasetMatch = path.match(/^\/api\/datasets\/([a-f0-9]{64})$/);
      if (req.method === 'GET' && datasetMatch) {
        const data = await store.loadDataset(datasetMatch[1]);
        return send(res, 200, { ...data, rowCount: data.rows.length, rows: data.rows.slice(0, 200) });
      }
      if (req.method === 'POST' && path.startsWith('/api/')) {
        const expected = `http://${req.headers.host}`;
        if ((req.headers.origin && req.headers.origin !== expected) || ['cross-site', 'same-site'].includes(req.headers['sec-fetch-site'])) return send(res, 403, { error: '请从本机工作台提交请求' });
        const body = await json(req);
        if (path === '/api/plan') return send(res, 200, await generateDraft(provider, store.view(), body.goal));
        if (path === '/api/refine') return send(res, 200, await generateStep(provider, store.view(), body));
        if (path === '/api/upgrade') return send(res, 200, await applyUpgrade({ version: body.version, directory, currentVersion: release.version }));
        const base = revision(body.base);
        if (path === '/api/action') {
          const id = await store.act(body, base);
          return send(res, 200, { id, project: store.view() });
        }
        if (path === '/api/import') {
          const source = body.source ?? (body.url ? 'url' : 'file');
          let input;
          if (source === 'url') input = await downloadDataset(body.url, body.format);
          else if (source === 'api') input = await fetchApiDataset(body);
          else if (source === 'database') input = await queryDatabaseDataset(body);
          else {
            if (typeof body.name !== 'string' || body.name.length > 255 || typeof body.content !== 'string' || body.content.length > Math.ceil(maxFile / 3) * 4) throw new Error('文件名或文件内容无效');
            input = await parseDataset(body.name.replace(/^.*[\\/]/, ''), Buffer.from(body.content, 'base64'), body.sheet);
          }
          const id = await store.addDataset(input, base, body.position, body.replace);
          return send(res, 200, { id, project: store.view() });
        }
        if (path === '/api/run') {
          const id = await store.run(base, body.target || null);
          return send(res, 200, { id, project: store.view() });
        }
      }
      if (req.method !== 'GET' || path.startsWith('/api/')) throw new Missing('找不到该地址');
      if (path !== '/' && !/^\/assets\/[A-Za-z0-9_.-]+\.(js|css|svg|woff2)$/.test(path)) throw new Missing('找不到该文件');
      const filename = path === '/' ? 'index.html' : path.slice(1);
      const content = await readFile(resolve(dist, filename)).catch(() => { throw new Missing('找不到该文件'); });
      res.writeHead(200, { ...security, 'Content-Type': types[filename.slice(filename.lastIndexOf('.'))], 'Cache-Control': path === '/' ? 'no-store' : 'public, max-age=31536000, immutable' });
      res.end(content);
    } catch (error) {
      const message = error instanceof ZodError ? error.issues.slice(0, 4).map(issue => `${issue.path.join('.') || '参数'}：${issue.message}`).join('；') : error.message;
      if (!res.headersSent) send(res, error instanceof Conflict ? 409 : error instanceof Missing ? 404 : 400, { error: message });
      else res.end();
    }
  });
  await new Promise((done, fail) => {
    server.once('error', fail);
    server.listen(port, '127.0.0.1', () => { server.off('error', fail); done(); });
  });
  origin = `http://127.0.0.1:${server.address().port}`;
  try { store = await new Store(directory).initialize(); }
  catch (error) { server.close(); throw error; }
  return {
    url: origin, store,
    close: () => new Promise(done => server.close(done)),
    async draft(goal, signal) {
      const draft = await generateDraft(provider, store.view(), goal, signal);
      while (waitlist.size >= 12) waitlist.delete(waitlist.keys().next().value);
      const id = newId();
      waitlist.set(id, { draft, expires: Date.now() + 3600000 });
      return { draft, url: `${origin}/#draft=${id}` };
    },
  };
}

// Additional data-source ingress: REST APIs and local relational databases.
// Everything here stays on the Node side of the workbench; the browser only
// sends connection settings to the local server, which performs the request.
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { maxRows } from './operations.mjs';
import { maxFile, normalize, parseDataset, publicIPv4 } from './datasets.mjs';

export const engines = {
  mysql: { label: 'MySQL', port: 3306, specifier: 'mysql2/promise', package: 'mysql2' },
  mssql: { label: 'SQL Server', port: 1433, specifier: 'mssql', package: 'mssql' },
  oracle: { label: 'Oracle', port: 1521, specifier: 'oracledb', package: 'oracledb' },
};

function text(value, label, max, required = true) {
  if (value == null) value = '';
  if (typeof value !== 'string') throw new Error(`${label} 必须是文本`);
  const result = value.trim();
  if (required && !result) throw new Error(`请填写${label}`);
  if (result.length > max) throw new Error(`${label} 不能超过 ${max} 个字符`);
  return result;
}

function portNumber(value) {
  const result = Number(value);
  if (!Number.isInteger(result) || result < 1 || result > 65535) throw new Error('端口须为 1 至 65535 的整数');
  return result;
}

function requestHeaders(raw) {
  if (!raw || !String(raw).trim()) return {};
  let parsed;
  try { parsed = JSON.parse(raw); } catch { throw new Error('请求头必须是合法的 JSON 对象'); }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('请求头必须是 JSON 对象');
  const headers = {};
  for (const [key, value] of Object.entries(parsed)) {
    if (typeof value !== 'string' && typeof value !== 'number') throw new Error(`请求头 ${key} 的值必须是文本或数字`);
    headers[key] = String(value);
  }
  return headers;
}

async function publicAddress(target) {
  if (target.username || target.password) throw new Error('API 地址不能包含用户名或密码，请使用 Bearer 令牌或请求头');
  const hostname = target.hostname.replace(/^\[|\]$/g, '');
  if (isIP(hostname) === 6) throw new Error('暂不支持 IPv6 API 地址');
  if (isIP(hostname) === 4) {
    if (!publicIPv4(hostname)) throw new Error('API 地址必须指向公网 IPv4');
    return hostname;
  }
  const { address } = await lookup(hostname, { family: 4 });
  if (!publicIPv4(address)) throw new Error('API 地址必须解析至公网 IPv4');
  return address;
}

function requestBody(target, ip, method, headers, payload) {
  const client = target.protocol === 'https:' ? httpsRequest : httpRequest;
  return new Promise((resolve, reject) => {
    const outgoing = client(target, {
      method, headers, signal: AbortSignal.timeout(20000),
      lookup: (_hostname, options, callback) => options.all ? callback(null, [{ address: ip, family: 4 }]) : callback(null, ip, 4),
    }, response => {
      if (response.statusCode < 200 || response.statusCode >= 300) { response.resume(); reject(new Error(`API 返回 HTTP ${response.statusCode}`)); return; }
      const chunks = [];
      let size = 0;
      response.on('data', chunk => {
        size += chunk.length;
        if (size > maxFile) response.destroy(new Error('API 返回内容超过 10 MB'));
        else chunks.push(chunk);
      });
      response.on('error', reject);
      response.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    });
    outgoing.on('error', reject);
    if (payload) outgoing.write(payload);
    outgoing.end();
  });
}

function readPath(value, path) {
  if (!path || !String(path).trim()) return value;
  let current = value;
  for (const key of String(path).trim().split('.')) {
    if (current == null || !Object.hasOwn(Object(current), key)) throw new Error(`数据路径「${path}」中找不到字段 ${key}`);
    current = current[key];
  }
  return current;
}

function rowsFromJson(value, label) {
  if (Array.isArray(value) && value.length && Array.isArray(value[0])) {
    const [header, ...entries] = value;
    return normalize(header.map(String), entries);
  }
  if (!Array.isArray(value) || !value.every(row => row && typeof row === 'object' && !Array.isArray(row))) throw new Error(`${label} 需要是对象数组，或在 data / rows 等字段中提供对象数组`);
  const columns = [...new Set(value.flatMap(Object.keys))];
  const entries = value.map(row => columns.map(name => Object.hasOwn(row, name) ? row[name] : null));
  return normalize(columns, entries);
}

export async function fetchApiDataset(config = {}) {
  const name = text(config.name, '数据源名称', 70) || 'API 数据';
  const address = text(config.url, 'API 地址', 2000);
  let target;
  try { target = new URL(address); } catch { throw new Error('API 地址格式不正确'); }
  if (!['http:', 'https:'].includes(target.protocol)) throw new Error('API 地址只支持 HTTP 或 HTTPS');
  const method = String(config.method ?? 'GET').toUpperCase();
  if (!['GET', 'POST'].includes(method)) throw new Error('请求方法仅支持 GET 或 POST');
  const format = String(config.format ?? 'json').toLowerCase();
  if (!['json', 'csv', 'tsv'].includes(format)) throw new Error('数据格式仅支持 JSON、CSV 或 TSV');
  const payload = config.body ? String(config.body) : '';
  if (payload.length > 100000) throw new Error('请求体不能超过 100 KB');
  const ip = await publicAddress(target);
  const headers = requestHeaders(config.headers);
  const token = config.token ? text(config.token, 'Bearer 令牌', 2000) : '';
  if (token) headers.Authorization = `Bearer ${token}`;
  if (method === 'POST' && payload && !Object.keys(headers).some(key => key.toLowerCase() === 'content-type')) headers['Content-Type'] = 'application/json';
  const raw = await requestBody(target, ip, method, headers, method === 'POST' ? payload : '');
  if (format === 'json') {
    let parsed;
    try { parsed = JSON.parse(raw); } catch { throw new Error('API 返回的 JSON 无法解析'); }
    return { kind: 'API · JSON', label: name, data: rowsFromJson(readPath(parsed, config.dataPath), name), origin: 'API 接口' };
  }
  const parsed = await parseDataset(`${name}.${format}`, Buffer.from(raw));
  return { kind: `API · ${format.toUpperCase()}`, label: name, data: parsed.data, origin: 'API 接口' };
}

function objectsToMatrix(result) {
  if (!Array.isArray(result) || !result.length) return { columns: [], rows: [] };
  const columns = [...new Set(result.flatMap(row => row && typeof row === 'object' ? Object.keys(row) : []))];
  return { columns, rows: result.map(row => columns.map(name => Object.hasOwn(row, name) ? row[name] : null)) };
}

async function loadDriver(engine) {
  try { return await import(engine.specifier); }
  catch { throw new Error(`未安装 ${engine.label} 驱动。请在数流工坊运行环境执行：npm install ${engine.package}`); }
}

export async function queryDatabaseDataset(config = {}) {
  const engine = engines[String(config.engine ?? '').toLowerCase()];
  if (!engine) throw new Error('请选择 MySQL、SQL Server 或 Oracle 数据库');
  const host = text(config.host, '主机地址', 255);
  const port = portNumber(config.port ?? engine.port);
  const database = text(config.database, engine === engines.oracle ? '服务名 / SID' : '数据库名', 120);
  const user = text(config.user, '用户名', 120);
  const password = text(config.password, '密码', 500, false);
  const sql = text(config.sql, 'SQL 查询', 20000);
  if (!/^\s*select\b/i.test(sql)) throw new Error('只允许执行 SELECT 查询语句，避免修改数据库');
  if (sql.replace(/--[^\n]*/g, '').split(';').filter(part => part.trim()).length !== 1) throw new Error('一次只能执行一条 SELECT 查询');
  const limit = config.limit === undefined || config.limit === '' ? maxRows : Number(config.limit);
  if (!Number.isInteger(limit) || limit < 1 || limit > maxRows) throw new Error(`单次导入行数须为 1 至 ${maxRows}`);
  const name = config.name ? text(config.name, '数据源名称', 70) : `${database} 数据`;
  const driver = await loadDriver(engine);
  let columns = [];
  let rows = [];
  if (engine === engines.mysql) {
    const connection = await driver.createConnection({ host, port, user, password, database, connectTimeout: 10000 });
    try {
      const [result] = await connection.query(sql);
      ({ columns, rows } = objectsToMatrix(result));
    } finally { await connection.end(); }
  } else if (engine === engines.mssql) {
    const pool = new driver.ConnectionPool({ server: host, port, user, password, database, connectionTimeout: 10000, pool: { max: 1, min: 0 }, options: { encrypt: false, trustServerCertificate: true } });
    try {
      await pool.connect();
      ({ columns, rows } = objectsToMatrix((await pool.request().query(sql)).recordset));
    } finally { await pool.close(); }
  } else {
    const connection = await driver.getConnection({ user, password, connectString: `${host}:${port}/${database}` });
    try {
      const result = await connection.execute(sql, [], { outFormat: driver.OUT_FORMAT_ARRAY });
      columns = (result.metaData ?? []).map(column => column.name);
      rows = result.rows ?? [];
    } finally { await connection.close(); }
  }
  if (!columns.length) throw new Error('查询没有返回任何列，请调整 SELECT 语句');
  const data = normalize(columns.map(String), rows.slice(0, limit));
  return { kind: `${engine.label} 数据库`, label: name, data, origin: `${engine.label} 数据库` };
}

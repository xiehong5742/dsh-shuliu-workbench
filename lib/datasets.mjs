import readExcel, { readSheetNames } from 'read-excel-file/node';
import { createHash } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { request } from 'node:https';
import { isIP } from 'node:net';
import { maxRows } from './operations.mjs';

export const maxFile = 10 * 1024 * 1024;
export const digest = value => createHash('sha256').update(typeof value === 'string' ? value : JSON.stringify(value)).digest('hex');

function scalar(value) {
  if (value == null || value === '') return null;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object') return JSON.stringify(value);
  return value;
}

export function normalize(columns, entries) {
  const fields = columns.map(name => String(name ?? '').trim());
  if (!fields.length || fields.some(name => name.length === 0 || name.length > 120)) throw new Error('每一列需要有 1 至 120 个字符的列名');
  if (new Set(fields).size !== fields.length) throw new Error('数据源包含重复列名');
  if (fields.length > 200 || entries.length > maxRows) throw new Error(`数据源上限为 200 列、${maxRows} 行`);
  const rows = entries.map(row => Object.fromEntries(fields.map((name, index) => [name, scalar(row[index])])));
  return { columns: fields, rows, chart: null };
}

function delimited(text, delimiter) {
  const rows = [];
  let row = [];
  let value = '';
  let quoted = false;
  let closed = false;
  const field = () => { row.push(value); value = ''; closed = false; };
  const line = () => {
    field();
    if (!(row.length === 1 && row[0].trim() === '')) rows.push(row);
    if (rows.length > maxRows + 1) throw new Error(`数据源上限为 ${maxRows} 行`);
    row = [];
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { value += '"'; i++; }
      else if (c === '"') { quoted = false; closed = true; }
      else value += c;
    } else if (c === delimiter) field();
    else if (c === '\n' || c === '\r') {
      line();
      if (c === '\r' && text[i + 1] === '\n') i++;
    } else if (c === '"' && value === '' && !closed) quoted = true;
    else if (c === '"' || closed) throw new Error('分隔文件包含格式错误的引号');
    else value += c;
  }
  if (quoted) throw new Error('分隔文件包含未闭合的引号');
  if (row.length || value || closed) line();
  const [header = [], ...entries] = rows;
  if (entries.some(item => item.length > header.length)) throw new Error('部分记录的字段多于表头');
  return normalize(header, entries);
}

function jsonTable(text) {
  const parsed = JSON.parse(text);
  const rows = Array.isArray(parsed) ? parsed : parsed?.rows ?? parsed?.data;
  if (!Array.isArray(rows) || !rows.every(row => row && typeof row === 'object' && !Array.isArray(row))) throw new Error('JSON 需要是对象数组，或在 rows / data 字段中提供对象数组');
  const columns = [...new Set(rows.flatMap(Object.keys))];
  const entries = rows.map(row => columns.map(name => Object.hasOwn(row, name) ? row[name] : null));
  return normalize(columns, entries);
}

export async function parseDataset(name, bytes, sheet) {
  if (!bytes.length || bytes.length > maxFile) throw new Error('请选择不超过 10 MB 的非空文件');
  const ext = name.toLowerCase().split('.').at(-1);
  if (ext === 'xlsx') {
    const sheets = await readSheetNames(bytes);
    const selected = sheet || sheets[0];
    if (!sheets.includes(selected)) throw new Error(`找不到工作表。可选：${sheets.join('、')}`);
    const [columns = [], ...rows] = await readExcel(bytes, { sheet: selected });
    return { kind: 'Excel', label: `${name} · ${selected}`, data: normalize(columns, rows) };
  }
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  if (ext === 'csv' || ext === 'tsv') return { kind: ext.toUpperCase(), label: name, data: delimited(text, ext === 'csv' ? ',' : '\t') };
  if (ext === 'json') return { kind: 'JSON', label: name, data: jsonTable(text) };
  throw new Error('支持 UTF-8 CSV、TSV、JSON 和 XLSX');
}

export function publicIPv4(address) {
  if (isIP(address) !== 4) return false;
  const [a, b, c] = address.split('.').map(Number);
  return a > 0 && a < 224 && ![10, 127].includes(a) && !(a === 100 && b >= 64 && b <= 127) && !(a === 169 && b === 254) && !(a === 172 && b >= 16 && b <= 31) && !(a === 192 && (b === 168 || b === 0 || (b === 88 && c === 99))) && !(a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) && !(a === 203 && b === 0 && c === 113);
}

export async function downloadDataset(address, format) {
  const url = new URL(address);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.port) throw new Error('仅支持无查询参数、无凭证的公开 HTTPS 数据地址');
  if (!['csv', 'tsv', 'json', 'xlsx'].includes(format)) throw new Error('请选择数据格式');
  const { address: ip } = await lookup(url.hostname, { family: 4 });
  if (!publicIPv4(ip)) throw new Error('数据地址必须解析至公网 IPv4');
  const bytes = await new Promise((resolve, reject) => {
    const outgoing = request(url, { signal: AbortSignal.timeout(15000), lookup: (_hostname, options, cb) => options.all ? cb(null, [{ address: ip, family: 4 }]) : cb(null, ip, 4) }, response => {
      if (response.statusCode !== 200) {
        response.resume();
        reject(new Error(`数据地址返回 HTTP ${response.statusCode}`));
        return;
      }
      const chunks = [];
      let size = 0;
      response.on('data', chunk => {
        size += chunk.length;
        if (size > maxFile) response.destroy(new Error('数据文件超过 10 MB'));
        else chunks.push(chunk);
      });
      response.on('error', reject);
      response.on('end', () => resolve(Buffer.concat(chunks)));
    });
    outgoing.on('error', reject);
    outgoing.end();
  });
  const base = url.pathname.split('/').filter(Boolean).at(-1) || '数据';
  const name = base.toLowerCase().endsWith(`.${format}`) ? base : `${base}.${format}`;
  const dataset = await parseDataset(decodeURIComponent(name), bytes);
  return { ...dataset, kind: `HTTPS · ${dataset.kind}`, origin: url.href };
}

export function toCsv({ columns, rows }) {
  const encode = value => {
    let text = String(value ?? '');
    if (typeof value === 'string' && /^[\s]*[=+@-]|^[\t\r\n]/.test(text)) text = "'" + text;
    return `"${text.replaceAll('"', '""')}"`;
  };
  return '\ufeff' + [columns.map(encode).join(','), ...rows.map(row => columns.map(name => encode(row[name])).join(','))].join('\r\n');
}

export function sampleDataset() {
  const columns = ['订单编号', '订单日期', '区域', '商品类别', '销售额', '订单状态'];
  const regions = ['华东', '华南', '华北', '西南'];
  const categories = ['数码办公', '家居百货', '运动户外'];
  const rows = Array.from({ length: 48 }, (_, i) => Object.fromEntries(columns.map((column, c) => [column, [
    `SO-${1001 + i}`, `2026-${String(9 + Math.floor(i / 16)).padStart(2, '0')}-${String((i * 3 % 28) + 1).padStart(2, '0')}`,
    regions[i % 4] + (i % 9 === 0 ? ' ' : ''), categories[i % 3], i === 13 ? null : String(380 + (i * 431 % 3600) + (i % 4 === 0 ? 1150 : 0)), i % 11 === 0 ? '已退款' : '已完成',
  ][c]])));
  rows.push({ ...rows[8] }, { ...rows[29] });
  return { kind: '示例 CSV', label: '季度销售订单.csv', data: { columns, rows, chart: null } };
}

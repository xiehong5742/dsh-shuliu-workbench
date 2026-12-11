import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fetchApiDataset, queryDatabaseDataset } from '../lib/connectors.mjs';
import { compareVersions, loadUpdates } from '../lib/updates.mjs';
import { release } from '../lib/store.mjs';
import { startWorkbench } from '../lib/server.mjs';

test('版本号比较按数字段进行', () => {
  assert.equal(compareVersions('0.1.3', '0.1.2'), 1);
  assert.equal(compareVersions('0.1.2', '0.2.0'), -1);
  assert.equal(compareVersions('0.1.2', '0.1.2'), 0);
  assert.equal(compareVersions('v0.10.0', '0.9.9'), 1);
});

test('升级目录只包含高于当前版本的版本及变更说明', async () => {
  const older = await loadUpdates('0.1.2');
  assert.ok(older.upgrades.some(item => item.version === '0.1.3'));
  assert.ok(older.upgrades.every(item => compareVersions(item.version, '0.1.2') > 0));
  assert.ok(older.upgrades.every(item => typeof item.notes === 'string' && item.notes.length > 0));
  assert.ok(!older.upgrades.some(item => item.version === '0.1.2'));
  const current = await loadUpdates('0.1.3');
  assert.equal(current.upgrades.length, 0);
});

test('数据库和 API 接收入口校验查询与安全边界', async () => {
  await assert.rejects(queryDatabaseDataset({ engine: 'postgres' }), /请选择 MySQL、SQL Server 或 Oracle/);
  const connection = { engine: 'mysql', host: '127.0.0.1', port: '3306', database: 'orders', user: 'root', password: 'secret' };
  await assert.rejects(queryDatabaseDataset({ ...connection, sql: 'DELETE FROM orders' }), /只允许执行 SELECT/);
  await assert.rejects(queryDatabaseDataset({ ...connection, sql: 'SELECT 1; SELECT 2' }), /一次只能执行一条/);
  await assert.rejects(queryDatabaseDataset({ ...connection, sql: 'SELECT 1' }), /未安装 MySQL 驱动/);
  await assert.rejects(fetchApiDataset({ name: '本地接口', url: 'http://127.0.0.1/orders' }), /公网 IPv4/);
  await assert.rejects(fetchApiDataset({ name: '错误地址', url: 'ftp://example.org/orders' }), /只支持 HTTP 或 HTTPS/);
  await assert.rejects(fetchApiDataset({ name: '错误方法', url: 'https://example.org/orders', method: 'DELETE' }), /仅支持 GET 或 POST/);
});

test('工作台暴露升级信息接口', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'shuliu-updates-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const app = await startWorkbench({ directory, port: 0 });
  t.after(() => app.close());
  const response = await fetch(`${app.url}/api/updates`);
  assert.equal(response.status, 200);
  const updates = await response.json();
  assert.equal(updates.current, release.version);
  assert.ok(Array.isArray(updates.upgrades));
  assert.ok(updates.releases.every(item => item.version && item.notes));
});

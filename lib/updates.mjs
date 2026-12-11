// Version catalog and self-upgrade helper for the Shuliu Workbench plugin.
// The catalog is bundled with the plugin; an optional remote catalog can be
// supplied through SHULIU_UPDATES_URL for published releases.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const catalogPath = fileURLToPath(new URL('../updates.json', import.meta.url));
const pluginRoot = fileURLToPath(new URL('../', import.meta.url));
const versionPattern = /^\d+\.\d+\.\d+(?:[-.][0-9A-Za-z]+)*$/;

export function compareVersions(left, right) {
  const parts = value => String(value ?? '').replace(/^v/i, '').split(/[.-]/).map(item => Number(item) || 0);
  const a = parts(left);
  const b = parts(right);
  for (let index = 0; index < Math.max(a.length, b.length); index++) {
    const delta = (a[index] ?? 0) - (b[index] ?? 0);
    if (delta) return delta > 0 ? 1 : -1;
  }
  return 0;
}

function entry(value) {
  return value && versionPattern.test(String(value.version)) && typeof value.notes === 'string';
}

export async function loadUpdates(currentVersion) {
  let catalog = { releases: [] };
  try { catalog = JSON.parse(await readFile(catalogPath, 'utf8')); } catch { /* bundled catalog is optional */ }
  let releases = Array.isArray(catalog.releases) ? catalog.releases.filter(entry) : [];
  const remote = process.env.SHULIU_UPDATES_URL;
  if (remote) {
    try {
      const response = await fetch(remote, { signal: AbortSignal.timeout(5000) });
      if (response.ok) {
        const published = await response.json();
        if (Array.isArray(published?.releases)) {
          const merged = new Map(releases.map(item => [item.version, item]));
          for (const item of published.releases.filter(entry)) merged.set(item.version, { ...merged.get(item.version), ...item });
          releases = [...merged.values()];
        }
      }
    } catch { /* offline: keep bundled catalog */ }
  }
  releases.sort((a, b) => compareVersions(b.version, a.version));
  return {
    current: currentVersion,
    source: catalog.source ?? null,
    releases: releases.map(({ version, date, notes, page }) => ({ version, date, notes, page })),
    upgrades: releases.filter(item => compareVersions(item.version, currentVersion) > 0).map(({ version, date, notes, page, asset }) => ({ version, date, notes, page, asset })),
  };
}

async function download(asset, target) {
  if (typeof asset !== 'string' || !/^https:\/\//.test(asset)) throw new Error('该版本没有可用的安装包地址');
  const response = await fetch(asset, { signal: AbortSignal.timeout(45000), redirect: 'error' });
  if (!response.ok) throw new Error(`下载升级包失败：HTTP ${response.status}`);
  const buffer = Buffer.from(await response.arrayBuffer());
  if (!buffer.length || buffer.length > 32 * 1024 * 1024) throw new Error('升级包大小无效');
  await writeFile(target, buffer);
}

function unpack(archive, destination) {
  const result = spawnSync('tar', ['-xzf', archive, '-C', destination], { encoding: 'utf8', windowsHide: true, timeout: 60000 });
  if (result.error || result.status !== 0) throw new Error(`升级包解压失败：${result.error?.message ?? result.stderr?.trim() ?? `退出码 ${result.status}`}`);
}

async function install(stage, version) {
  const packaged = join(stage, 'package');
  const manifestPath = join(packaged, 'package.json');
  if (!existsSync(manifestPath)) throw new Error('升级包缺少 package.json');
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  if (manifest.version !== version) throw new Error('升级包版本与所选版本不一致，已停止升级');
  if (!existsSync(join(packaged, 'plugin.mjs')) || !existsSync(join(packaged, 'dist', 'index.html'))) throw new Error('升级包缺少插件运行文件');
  if (!existsSync(join(pluginRoot, 'plugin.mjs'))) throw new Error('无法定位当前插件安装目录，已停止升级');
  const files = ['CHANGELOG.md', 'README.md', 'LICENSE', 'NOTICE', 'package.json', 'updates.json', 'plugin.mjs', 'client.js', 'serve.mjs', 'cordis.patch.yml'];
  for (const name of files) {
    const source = join(packaged, name);
    if (existsSync(source)) await cp(source, join(pluginRoot, name));
  }
  for (const name of ['lib', 'dist']) {
    const source = join(packaged, name);
    if (existsSync(source)) {
      await rm(join(pluginRoot, name), { recursive: true, force: true });
      await cp(source, join(pluginRoot, name), { recursive: true });
    }
  }
  const dependencies = join(packaged, 'node_modules');
  if (existsSync(dependencies)) await cp(dependencies, join(pluginRoot, 'node_modules'), { recursive: true });
}

export async function applyUpgrade({ version, directory, currentVersion }) {
  if (!versionPattern.test(String(version ?? ''))) throw new Error('版本号无效');
  const updates = await loadUpdates(currentVersion);
  const target = updates.upgrades.find(item => item.version === version);
  if (!target) throw new Error('该版本不可升级（可能不高于当前版本）');
  const stage = join(directory, 'updates', version);
  try {
    await rm(stage, { recursive: true, force: true });
    await mkdir(stage, { recursive: true });
    await download(target.asset, join(stage, 'upgrade.tgz'));
    unpack(join(stage, 'upgrade.tgz'), stage);
    await install(stage, version);
    return { version, applied: true, restart: true, notes: target.notes };
  } catch (error) {
    return { version, applied: false, page: target.page ?? null, reason: error.message };
  }
}

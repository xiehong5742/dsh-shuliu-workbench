// Package the existing 0.1.2 runtime without rebuilding or changing its behavior.
import { cp, mkdir, mkdtemp, readFile, readdir, writeFile, rm, rename } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { join, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const out = resolve(root, '..', 'release');
const scratch = resolve(root, '..', '.release-tools');
await mkdir(out, { recursive: true }); await mkdir(scratch, { recursive: true });
const stage = await mkdtemp(join(scratch, 'portable-'));
const manifest = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
const lock = JSON.parse(await readFile(join(root, 'package-lock.json'), 'utf8'));
const run = (args, cwd) => {
  // npm_execpath avoids Windows .cmd quoting when launched via npm; otherwise use npm.cmd.
  const executable = process.env.npm_execpath ? process.execPath : process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const argv = process.env.npm_execpath ? [process.env.npm_execpath, ...args] : args;
  const result = spawnSync(executable, argv, { cwd, stdio: 'inherit', shell: process.platform === 'win32' && !process.env.npm_execpath });
  if (result.error || result.status !== 0) throw result.error || new Error(`npm ${args.join(' ')} failed: ${result.status}`);
};
try {
  for (const name of [...manifest.files, 'package.json']) await cp(join(root, name), join(stage, name), { recursive: true });
  // Bundle the exact production dependency tree. No install-time network or build scripts.
  const packed = { ...manifest, bundledDependencies: Object.keys(manifest.dependencies), scripts: { start: manifest.scripts.start } };
  for (const name of Object.keys(packed.dependencies)) {
    const version = lock.packages[`node_modules/${name}`].version;
    packed.dependencies[name] = version;
    lock.packages[''].dependencies[name] = version;
  }
  await writeFile(join(stage, 'package.json'), JSON.stringify(packed, null, 2) + '\n');
  await writeFile(join(stage, 'npm-shrinkwrap.json'), JSON.stringify(lock, null, 2) + '\n');
  await writeFile(join(stage, 'package-lock.json'), JSON.stringify(lock, null, 2) + '\n');
  run(['ci', '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund'], stage);
  run(['pack', '--ignore-scripts', '--pack-destination', '.'], stage);
  const generated = join(stage, `${manifest.name}-${manifest.version}.tgz`);
  const filename = `${manifest.name}-${manifest.version}-portable.tgz`;
  const archive = join(out, filename);
  await rename(generated, archive);
  const sha256 = createHash('sha256').update(await readFile(archive)).digest('hex');
  await writeFile(join(out, 'SHA256SUMS.txt'), `${sha256}  ${filename}\n`);
  const files = {};
  async function record(dir) {
    for (const e of await readdir(join(root, dir), { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) await record(p);
      else files[p.replaceAll('\\', '/')] = createHash('sha256').update(await readFile(join(root, p))).digest('hex');
    }
  }
  for (const name of ['plugin.mjs', 'client.js', 'serve.mjs', 'cordis.patch.yml']) files[name] = createHash('sha256').update(await readFile(join(root, name))).digest('hex');
  await record('lib'); await record('dist');
  const deps = Object.fromEntries(Object.entries(lock.packages).filter(([name,p]) => name && !p.dev).map(([name,p]) => [name, {version:p.version, integrity:p.integrity}]));
  await writeFile(join(out, 'release-manifest.json'), JSON.stringify({ name:manifest.name, version:manifest.version, sha256, runtimeFiles:files, bundledProductionDependencies:deps }, null, 2) + '\n');
  console.log(`Ready: ${archive}\nSHA256: ${sha256}`);
} finally {
  // Only remove this invocation's verified mkdtemp directory.
  if (!stage.startsWith(scratch + (process.platform === 'win32' ? '\\' : '/'))) throw new Error('Invalid cleanup path');
  await rm(stage, { recursive: true, force: true });
}

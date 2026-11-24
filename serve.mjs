#!/usr/bin/env node
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { startWorkbench } from './lib/server.mjs';

const { values } = parseArgs({ options: { port: { type: 'string' }, data: { type: 'string' }, help: { type: 'boolean', short: 'h' } } });
if (values.help) {
  console.log('数流工坊\n  shuliu [--port 4317] [--data .shuliu]\n  DEEPSEEK_API_KEY 可启用自动编排');
} else {
  const port = Number(values.port ?? process.env.SHULIU_PORT ?? 4317);
  const directory = resolve(values.data ?? process.env.SHULIU_DATA_DIR ?? '.shuliu');
  try {
    const app = await startWorkbench({ port, directory });
    console.log(`数流工坊 · ${app.url}\n本地数据 · ${directory}`);
    for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => app.close());
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

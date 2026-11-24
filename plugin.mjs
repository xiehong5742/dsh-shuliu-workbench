import { randomUUID } from 'node:crypto';
import { homedir } from 'node:os';
import { resolve } from 'node:path';
import { startWorkbench } from './lib/server.mjs';

export const name = 'shuliu-workbench';
export const inject = ['tools', 'llm'];

export function apply(ctx, config = {}) {
  const port = Number(process.env.SHULIU_PORT ?? config.port ?? 4318);
  const directory = resolve(process.env.SHULIU_DATA_DIR ?? config.directory ?? resolve(process.env.DSH_HOME ?? resolve(homedir(), '.dsh'), 'shuliu-workbench'));
  const model = process.env.SHULIU_HARNESS_MODEL ?? config.model ?? 'deepseek-v4-flash';
  const adapter = process.env.SHULIU_HARNESS_PROVIDER ?? config.provider ?? 'deepseek-official';
  const provider = {
    name: `Harness · ${model}`,
    async complete({ system, prompt, signal }) {
      const messages = [{ id: randomUUID(), role: 'user', content: [{ type: 'text', text: prompt }], source: { kind: 'plugin', plugin: name } }];
      const chunks = [];
      const timeout = AbortSignal.timeout(90000);
      const effort = adapter === 'deepseek-official' ? { reasoningEffort: 'off' } : {};
      for await (const part of ctx.llm.stream({ provider: adapter, model, messages, system, ...effort, maxTokens: 8192, signal: signal ? AbortSignal.any([timeout, signal]) : timeout })) {
        if (part.type === 'text-delta') chunks.push(part.text);
        if (part.type === 'error') throw new Error('Harness 模型调用失败，请检查模型凭证和连接');
      }
      if (!chunks.length) throw new Error('Harness 模型未返回草稿，请检查模型凭证和连接');
      return chunks.join('');
    },
  };
  const app = startWorkbench({ port, directory, provider }).then(value => ({ value }), error => ({ error }));
  ctx.on('dispose', async () => { const result = await app; await result.value?.close(); });
  ctx.tools.register({
    name: 'shuliu_workbench',
    description: '打开本地数流工坊。仅在用户要求编排工作流时传入 goal，使用画布已连接的数据源字段生成可审阅草稿，返回工作台链接。用户在工作台确认后应用。工具不执行步骤。',
    parameters: { type: 'object', properties: { goal: { type: 'string', maxLength: 4000, description: '用户提出的数据工作流目标，留空可打开工作台' } }, additionalProperties: false },
    output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] },
    async execute(args, execution) {
      const { value, error } = await app;
      if (error) throw new Error(`无法启动数流工坊：${error.message}`);
      if (typeof args?.goal !== 'string' || !args.goal.trim()) return `打开数流工坊：${value.url}`;
      const { draft, url } = await value.draft(args.goal, execution?.signal);
      const steps = draft.steps.map(step => `- ${step.title}：${step.description}`).join('\n');
      return `工作流草稿「${draft.title}」\n${steps}\n在数流工坊审阅并应用：${url}`;
    },
  });
}

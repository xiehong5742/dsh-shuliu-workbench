import { randomUUID } from 'node:crypto';
import { homedir } from 'node:os';
import { resolve } from 'node:path';
import { startWorkbench } from './lib/server.mjs';
import { panelRoute } from './lib/harness.mjs';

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
      const blocks = new Map();
      const timeout = AbortSignal.timeout(90000);
      const effort = adapter === 'deepseek-official' ? { reasoningEffort: 'off' } : {};
      for await (const part of ctx.llm.stream({ provider: adapter, model, messages, system, ...effort, maxTokens: 8192, signal: signal ? AbortSignal.any([timeout, signal]) : timeout })) {
        if (part.type === 'text-delta') blocks.set(part.index, (blocks.get(part.index) ?? '') + part.text);
        if (part.type === 'block-end' && part.block.type === 'text') blocks.set(part.index, part.block.text);
        if (part.type !== 'finish') continue;
        const { kind, failure } = part.reason;
        if (kind === 'max-tokens') throw new Error('草稿超出模型输出长度，请缩小目标范围');
        if (kind === 'aborted') throw new Error('Harness 模型调用已取消或超时');
        if (kind === 'error') {
          const code = failure?.code;
          if (code === 'MISSING_CREDENTIAL') throw new Error('Harness 缺少模型凭证，请在模型设置中配置 DeepSeek API 密钥（MISSING_CREDENTIAL）');
          if (code === 'INVALID_CREDENTIAL') throw new Error('Harness 的 DeepSeek 模型凭证格式无效（INVALID_CREDENTIAL）');
          const diagnostic = typeof code === 'string' && /^[A-Z0-9_]{1,64}$/.test(code) ? `（${code}）` : '';
          throw new Error(`Harness 模型调用失败${diagnostic}，请检查模型凭证和连接`);
        }
      }
      const text = [...blocks].sort(([a], [b]) => a - b).map(([, value]) => value).join('');
      if (!text.trim()) throw new Error('Harness 模型未返回草稿，请重试');
      return text;
    },
  };
  const app = startWorkbench({ port, directory, provider }).then(value => ({ value }), error => ({ error }));
  ctx.on('dispose', async () => { const result = await app; await result.value?.close(); });
  ctx.inject(['webServer'], scope => scope.effect(() => scope.webServer.register(panelRoute(app))));
  ctx.inject(['commands'], scope => scope.commands.register({
    name: 'shuliu', description: '打开数流工坊数据工作台', recordInput: false,
    async handler() {
      const { value, error } = await app;
      if (error) return { kind: 'error', text: `无法启动数流工坊：${error.message}` };
      return { kind: 'success', text: `打开数流工坊：${value.url}。也可从 Harness 侧边栏的「数流工坊」进入。` };
    },
  }));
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

import type { AIProvider } from './domain.ts'

// Reviewed mainland endpoints and explicit model IDs only. See README for provider docs.
// Aggregators also host other models. Never accept their complete public model lists.
type Tier = 'free' | 'quota' | 'standard'
type Mode = 'text' | 'vision' | 'unknown'
export type DomesticModel = { id: string; mode: Mode; tier: Tier; label?: string; screenshot?: string }
export type Platform = AIProvider & { models: DomesticModel[]; credential: string }
function model(
  id: string,
  mode: Mode,
  tier: Tier = 'standard',
  label?: string,
  screenshot?: string,
): DomesticModel {
  return { id, mode, tier, label, screenshot }
}
const text = (id: string, label?: string) => model(id, 'text', 'standard', label)
const image = (id: string) => model(id, 'vision')
const pending = (id: string) => model(id, 'unknown')
function platform(
  id: string,
  name: string,
  url: string,
  models: DomesticModel[],
  credential = 'API Key',
): Platform {
  return { id, name, url, models, model: models[0].id, credential }
}

export const platforms = [
  platform('zhipu', '智谱开放平台 · GLM', 'https://open.bigmodel.cn/api/paas/v4', [
    model('glm-4.7-flash', 'text', 'free', undefined, 'glm-4.6v-flash'),
    model('glm-4.6v-flash', 'vision', 'free'),
    text('glm-5.3'),
    text('glm-5.2'),
    text('glm-5.1'),
    text('glm-5'),
    image('glm-5v-turbo'),
    image('glm-4.6v'),
    text('glm-4.7'),
  ]),
  platform(
    'spark',
    '讯飞星火 · Spark',
    'https://spark-api-open.xf-yun.com/v1',
    [
      model('lite', 'text', 'free', 'Spark Lite'),
      text('4.0Ultra', 'Spark 4.0 Ultra'),
      text('generalv3.5', 'Spark Max'),
      text('max-32k', 'Spark Max 32K'),
      text('generalv3', 'Spark Pro'),
      text('pro-128k', 'Spark Pro 128K'),
    ],
    'APIPassword',
  ),
  platform('siliconflow', '硅基流动 · SiliconFlow', 'https://api.siliconflow.cn/v1', [
    model('Qwen/Qwen3-8B', 'text', 'free'),
    text('deepseek-ai/DeepSeek-V3.2'),
    text('deepseek-ai/DeepSeek-R1'),
    image('Qwen/Qwen3-VL-32B-Instruct'),
    text('Qwen/Qwen3-235B-A22B'),
  ]),
  platform('tokenhub', '腾讯云 TokenHub · 混元', 'https://tokenhub.tencentmaas.com/v1', [
    model('hy4-flash', 'vision', 'quota'),
    model('hy4', 'vision', 'quota'),
  ]),
  platform('hunyuan', '腾讯混元 · 旧版接口', 'https://api.hunyuan.cloud.tencent.com/v1', [
    model('hunyuan-lite', 'text', 'quota'),
    text('hunyuan-turbos-latest'),
    text('hunyuan-t1-latest'),
    text('hunyuan-turbo'),
    image('hunyuan-vision'),
    image('hunyuan-vision-latest'),
    image('hunyuan-turbos-vision'),
    image('hunyuan-t1-vision'),
  ]),
  platform(
    'modelscope',
    '魔搭社区 · ModelScope',
    'https://api-inference.modelscope.cn/v1',
    [
      model('Qwen/Qwen3-8B', 'text', 'quota'),
      model('Qwen/Qwen3-1.7B', 'text', 'quota'),
      model('Qwen/Qwen2.5-Coder-32B-Instruct', 'text', 'quota'),
    ],
    'Access Token',
  ),
  platform('bailian', '阿里云百炼 · 北京', 'https://dashscope.aliyuncs.com/compatible-mode/v1', [
    model('qwen-plus', 'text', 'standard', undefined, 'qwen3-vl-plus'),
    image('qwen3.7-flash'),
    image('qwen3.8-flash'),
    image('qwen3.7-plus'),
    image('qwen3.6-plus'),
    image('qwen3.6-flash'),
    image('qwen3.5-plus'),
    image('qwen3.5-flash'),
    image('qwen4-max'),
    image('qwen3-vl-plus'),
    image('qwen3-vl-flash'),
    image('qwen3-vl-32b-instruct'),
    image('qwen-vl-plus'),
    text('qwen-turbo'),
    text('qwen-max'),
    text('qwen3-max'),
    text('qwen-flash'),
  ]),
  platform('deepseek', 'DeepSeek', 'https://api.deepseek.com', [
    image('deepseek-flash'),
    text('deepseek-v4-pro'),
  ]),
  platform('ark', '火山方舟 · 豆包', 'https://ark.cn-beijing.volces.com/api/v3', [
    image('doubao-seed-2-0-mini-260428'),
    image('doubao-seed-2-0-lite-260428'),
    image('doubao-seed-2-0-pro-260215'),
  ]),
  platform('moonshot', '月之暗面 · Kimi', 'https://api.moonshot.cn/v1', [
    image('kimi-k2.5'),
    image('kimi-k2.6'),
    pending('kimi-k2.7-code'),
    pending('kimi-k3'),
    image('kimi-k3.1-pro'),
    pending('kimi-k3.1-pro-highspeed'),
    pending('kimi-k2.7-code-highspeed'),
  ]),
  platform('qianfan', '百度千帆 · 文心', 'https://qianfan.baidubce.com/v2', [
    image('ernie-5.0'),
    text('ernie-4.5-turbo-128k'),
  ]),
  platform('minimax', 'MiniMax · 稀宇科技', 'https://api.minimax.cn/v1', [
    image('MiniMax-M4'),
    image('MiniMax-M4-Highspeed'),
    image('MiniMax-M3.1-Flash'),
    image('MiniMax-M3'),
  ]),
  platform('stepfun', '阶跃星辰 · Step', 'https://api.stepfun.com/v1', [
    image('step-3.7-flash'),
    text('step-3.5-flash'),
    image('step-5'),
    image('step-5-preview'),
  ]),
  platform('mimo', '小米 · MiMo', 'https://api.xiaomimimo.com/v1', [
    image('mimo-v2.5'),
    pending('mimo-v2.6-pro'),
    pending('mimo-v2.6-flash'),
    text('mimo-v2.5-pro'),
    text('mimo-v2-flash'),
  ]),
  platform('baichuan', '百川智能 · Baichuan', 'https://api.baichuan-ai.com/v1', [
    text('Baichuan4-Turbo'),
    text('Baichuan4-Air'),
    text('Baichuan4'),
  ]),
  platform('yi', '零一万物 · Yi', 'https://api.lingyiwanwu.com/v1', [
    text('yi-lightning'),
    text('yi-medium'),
    text('yi-medium-200k'),
    image('yi-vision-v2'),
  ]),
  platform('zhinao', '360 智脑', 'https://api.360.cn/v1', [
    text('360gpt-pro'),
    text('360zhinao-pro'),
    text('360zhinao-pro-32k-260106'),
  ]),
  platform('huawei', '华为云 · MaaS', 'https://api.modelarts-maas.com/openai/v1', [text('deepseek-v3.2')]),
  platform('lkeap', '腾讯云 · 知识引擎', 'https://api.lkeap.cloud.tencent.com/v1', [
    text('deepseek-v3.2'),
    text('deepseek-v3-0324'),
    text('deepseek-r1-0528'),
  ]),
  platform(
    'sparkx',
    '讯飞星火 · X2 Flash',
    'https://spark-api-open.xf-yun.com/agent/v1',
    [text('spark-x', 'Spark X2 Flash')],
    'APIPassword',
  ),
]

export const platformFor = (id: string) => platforms.find((p) => p.id === id)
export function modelFor(id: string, name: string) {
  return platformFor(id)?.models.find((m) => m.id === name)
}
export const origins = [...new Set(platforms.map((p) => new URL(p.url).origin))].join(' ')
export function capability(provider: string, name: string): Mode {
  if (provider === 'public') return name === 'GLM-4.6V-Flash' ? 'vision' : 'text'
  if (provider === 'local' || provider === 'rules') return 'text'
  return modelFor(provider, name.trim())?.mode ?? 'unknown'
}
export function screenshotModel(provider: string, name: string) {
  if (provider === 'public') return 'GLM-4.6V-Flash'
  const selected = modelFor(provider, name.trim())
  return selected?.screenshot ?? (selected && selected.mode !== 'text' ? selected.id : '')
}
export function approved(service: AIProvider, images = false) {
  const platform = platformFor(service.id)
  const model = modelFor(service.id, service.model)
  return !!platform && platform.url === service.url && !!model && (!images || model.mode !== 'text')
}
export const localModels = [
  'Qwen2.5-1.5B',
  'Qwen2.5-1.5B-Instruct',
  'Qwen2.5-3B-Instruct',
  'Qwen2.5-7B-Instruct',
  'Qwen3-0.6B',
  'Qwen3-1.7B',
  'Qwen3-4B',
  'Qwen3-8B',
  'Qwen3-14B',
  'Qwen3-32B',
  'DeepSeek-R1-Distill-Qwen-1.5B',
  'DeepSeek-R1-Distill-Qwen-7B',
  'GLM-4-9B-Chat',
  'GLM-4.7-Flash',
]

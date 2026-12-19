import type { Connection } from './chat.ts'
import { approved } from './domestic.ts'
import { localEndpoint } from './localEndpoint.ts'
import { collectStream, thoughtLimit } from './chatStream.ts'

export type ModelMessage = {
  role: 'system' | 'user'
  content: string | ({ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } })[]
}
type Prompt = {
  messages: ModelMessage[]
  max_tokens: number
  temperature?: number
  response_format?: unknown
}

// Reject an unlisted service, model, or image route before constructing any authenticated request.
export function completion(c: Connection, prompt: Prompt, signal: AbortSignal) {
  const images = prompt.messages.some((m) => Array.isArray(m.content))
  const local = c.id === 'local'
  const allowed = local
    ? typeof window === 'undefined' && !images && localEndpoint(c.url, c.model)
    : approved(c, images)
  if (!allowed) throw Error('请选择清单内支持本次输入的国内模型。')
  const body: Record<string, unknown> = { ...prompt, model: c.model }
  if (!local) {
    // Only send JSON mode on endpoints that support this parameter. All task prompts
    // request JSON explicitly and the response is always validated by the caller.
    if (!['bailian', 'deepseek'].includes(c.id)) delete body.response_format
    if (!['bailian', 'deepseek', 'spark'].includes(c.id)) delete body.temperature
    const fixedThinking =
      c.model === 'glm-5.3' ||
      ['stepfun', 'minimax', 'sparkx', 'tokenhub'].includes(c.id) ||
      (c.id === 'moonshot' && !['kimi-k2.5', 'kimi-k2.6'].includes(c.model)) ||
      c.model === 'deepseek-r1-0528'
    if (c.onThought) {
      body.max_tokens = Math.max(prompt.max_tokens, 3072)
      delete body.response_format
    }
    if (
      c.onThought &&
      !images &&
      ((c.id === 'zhipu' && ['glm-4.7-flash', 'glm-4.6v-flash'].includes(c.model)) ||
        (c.id === 'deepseek' && c.model === 'deepseek-flash') ||
        (c.id === 'bailian' && ['qwen3.7-flash', 'qwen3.8-flash'].includes(c.model)))
    ) {
      body.stream = true
      delete body.temperature
      if (c.id === 'zhipu') body.thinking = { type: 'enabled' }
      else {
        if (c.id === 'deepseek') {
          body.thinking = { type: 'enabled' }
          body.reasoning_effort = 'low'
        } else {
          body.enable_thinking = true
          body.thinking_budget = 768
        }
        body.stream_options = { include_usage: true }
      }
    } else if (fixedThinking) {
      body.max_tokens = Math.max(prompt.max_tokens, 4096)
      if (c.model === 'glm-5.3' || c.id === 'minimax') body.reasoning_effort = 'low'
    } else if (['zhipu', 'ark', 'deepseek', 'moonshot', 'mimo', 'huawei', 'lkeap'].includes(c.id)) {
      body.thinking = { type: c.onThought ? 'enabled' : 'disabled' }
    } else if (
      c.id === 'bailian' ||
      c.id === 'qianfan' ||
      (c.id === 'siliconflow' && c.model === 'Qwen/Qwen3-8B')
    ) {
      body.enable_thinking = !!c.onThought
    }
    // Spark Lite and Pro accept user content, without a separate system role.
    if (c.id === 'spark' && ['lite', 'generalv3', 'pro-128k'].includes(c.model))
      body.messages = [{ role: 'user', content: prompt.messages.map((m) => m.content).join('\n\n') }]
  }
  return (c.request ?? fetch)(c.url + '/chat/completions', {
    method: 'POST',
    redirect: 'error',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + c.apiKey },
    body: JSON.stringify(body),
    signal,
  }).then(async (response) => {
    const result = c.onThought ? await collectStream(response, c.onThought) : response
    if (c.settle && result.ok) await c.settle((await result.clone().json())?.usage ?? undefined)
    return result
  })
}

export async function replyParts(response: Response) {
  const message = (await response.json())?.choices?.[0]?.message
  const content = message?.content
  if (typeof content !== 'string') throw Error('模型未返回文字，请检查服务权限和模型设置。')
  const source =
    typeof message.reasoning_content === 'string'
      ? message.reasoning_content
      : content.trim().match(/^<think>([\s\S]*?)<\/think>/i)?.[1]
  const text = content
    .trim()
    .replace(/^<think>[\s\S]*?<\/think>\s*/i, '')
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim()
  return { text, thought: source?.trim().slice(0, thoughtLimit) || undefined }
}

export async function replyText(response: Response) {
  return (await replyParts(response)).text
}

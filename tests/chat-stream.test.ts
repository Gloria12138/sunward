import { test, expect } from 'vitest'
import { collectStream } from '../shared/chatStream'
import { replyParts } from '../shared/completion'
import { interpret, type Connection } from '../shared/chat'
import { platformFor } from '../shared/domestic'

function stream(text: string) {
  const bytes = new TextEncoder().encode(text)
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      for (let i = 0; i < bytes.length; i += 5) c.enqueue(bytes.slice(i, i + 5))
      c.close()
    },
  })
  return new Response(body, { headers: { 'content-type': 'text/event-stream; charset=utf-8' } })
}
const event = (data: unknown) => 'data: ' + JSON.stringify(data) + '\r\n\r\n'
const usage = { prompt_tokens: 100, completion_tokens: 80 }
const thought = event({ choices: [{ delta: { reasoning_content: '时间与频率' } }], id: 'skip' })
const final = event({
  choices: [{ delta: { content: '{"intent":"chat","reply":"你好","items":[],"thought":"忽略"}' } }],
})
test('分块的中文思考、回复、用量分离，中途断流不提交残缺回复', async () => {
  const segments: string[] = []
  const res = await collectStream(stream(thought + final + event({ usage }) + 'data: [DONE]'), (s) =>
    segments.push(s),
  )
  expect(segments).toEqual(['时间与频率'])
  expect((await res.clone().json()).usage).toEqual(usage)
  expect((await replyParts(res)).thought).toBe('时间与频率')
  await expect(collectStream(stream(thought + final), () => {})).rejects.toThrow('中断')
})
test('智谱、DeepSeek 和百炼在启用思考时请求流式输出，并保留结算用量', async () => {
  for (const [id, model] of [
    ['zhipu', 'glm-4.7-flash'],
    ['zhipu', 'glm-4.6v-flash'],
    ['deepseek', 'deepseek-flash'],
    ['bailian', 'qwen3.7-flash'],
    ['bailian', 'qwen3.8-flash'],
  ]) {
    let charged = 0
    const service: Connection = {
      ...platformFor(id)!,
      model,
      apiKey: 'test',
      onThought: () => {},
      request: async (_, init) => {
        const body = JSON.parse(String(init?.body))
        expect(body.stream).toBe(true)
        if (id !== 'bailian') expect(body.thinking.type).toBe('enabled')
        else expect(body.enable_thinking).toBe(true)
        if (id !== 'zhipu') expect(body.stream_options.include_usage).toBe(true)
        if (id === 'deepseek') expect(body.reasoning_effort).toBe('low')
        return stream(thought + final + event({ usage }) + 'data: [DONE]\n')
      },
      settle: async (u) => {
        charged++
        expect(u).toEqual(usage)
      },
    }
    const answer = await interpret({ text: '你好', history: [], items: [] }, service)
    expect(answer).toEqual({ intent: 'chat', reply: '你好', items: [], thought: '时间与频率' })
    expect(charged).toBe(1)
  }
})

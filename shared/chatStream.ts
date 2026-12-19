export class InterruptedStream extends Error {
  constructor() {
    super('对话中断')
  }
}

// Both the provider's SSE events and our public chat frames can span UTF-8 chunks.
export async function* lines(body: ReadableStream<Uint8Array>) {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  try {
    for (;;) {
      const { done, value } = await reader.read().catch((err) => {
        if (err instanceof TypeError) throw new InterruptedStream()
        throw err
      })
      buffer += decoder.decode(value, { stream: !done })
      let index: number
      while ((index = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, index).trim()
        buffer = buffer.slice(index + 1)
        if (line) yield line
      }
      if (buffer.length > 512000) throw Error('对话内容过长')
      if (done) break
    }
    if (buffer.trim()) yield buffer.trim()
  } finally {
    await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}

export type ThoughtListener = (delta: string) => void
export const thoughtLimit = 12000

// Reassemble a standard completion for the existing JSON validator and usage meter.
// Forward only the model's public display field. Never forward raw SSE packets.
export async function collectStream(response: Response, emit: ThoughtListener) {
  if (!response.ok || !response.headers.get('content-type')?.includes('text/event-stream')) return response
  if (!response.body) throw Error('模型没有返回内容')
  let content = '',
    reasoning_content = '',
    usage,
    complete = false
  for await (const line of lines(response.body)) {
    if (!line.startsWith('data:')) continue
    const data = line.slice(5).trim()
    if (!data) continue
    if (data === '[DONE]') {
      complete = true
      break
    }
    const event = JSON.parse(data)
    if (event.error) throw Error('对话中断')
    if (event.usage) usage = event.usage
    const choice = event.choices?.[0]
    if (choice?.finish_reason === 'stop') complete = true
    const d = choice?.delta
    if (typeof d?.reasoning_content === 'string') {
      const chunk = d.reasoning_content.slice(0, thoughtLimit - reasoning_content.length)
      reasoning_content += chunk
      if (chunk) emit(chunk)
    }
    if (typeof d?.content === 'string') content += d.content
    if (content.length > 64000) throw Error('模型回复过长')
  }
  if (!complete) throw new InterruptedStream()
  return Response.json({ choices: [{ message: { content, reasoning_content } }], usage })
}

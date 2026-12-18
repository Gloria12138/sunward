import { keyPages, termsFor } from '../client/modelAccess'
import { readFileSync } from 'node:fs'
import { test, expect, vi } from 'vitest'
import { approved, platforms, origins, screenshotModel, modelFor } from '../shared/domestic'
import { checkModel } from '../shared/chat'
import { recognizeJob } from '../shared/jobAI'
import { completion } from '../shared/completion'
import { localEndpoint } from '../shared/localEndpoint'

test('平台、型号与识图组合保持一致，免费和额度版优先，两个服务器允许相同的连接地址', () => {
  expect(new Set(platforms.map((p) => p.id)).size).toBe(platforms.length)
  const order = { free: 0, quota: 1, standard: 2 }
  const sorted = (a: number[]) => expect(a).toEqual([...a].sort())
  sorted(platforms.map((p) => order[p.models[0].tier]))
  for (const p of platforms) {
    expect(approved(p)).toBe(true)
    expect(p.url.startsWith('https://')).toBe(true)
    expect(new Set(p.models.map((m) => m.id)).size).toBe(p.models.length)
    sorted(p.models.map((m) => order[m.tier]))
    for (const m of p.models) {
      const v = screenshotModel(p.id, m.id)
      if (v) {
        expect(approved({ ...p, model: v }, true)).toBe(true)
        if (m.tier === 'free') expect(modelFor(p.id, v)?.tier).toBe('free')
      }
    }
  }
  const caddy = readFileSync('deploy/Caddyfile', 'utf8')
  expect(caddy.match(/connect-src 'self' ([^;]+)/)?.[1]).toBe(origins)
})
test('越界请求在发出前中止，包含国内聚合平台中的海外模型、非清单的域名及纯文字型号的截图', () => {
  const spy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('unexpected request'))
  const s = platforms.find((p) => p.id === 'siliconflow')!
  try {
    for (const altered of [
      { model: 'openai/gpt-oss-120b' },
      { model: 'Qwen/Qwen3-8B/../something' },
      { url: 'https://example.org' },
      { id: 'custom' },
    ]) {
      expect(() =>
        completion(
          { ...s, ...altered, apiKey: 'dummy' },
          { messages: [], max_tokens: 10 },
          new AbortController().signal,
        ),
      ).toThrow('国内模型')
    }
    expect(() =>
      completion(
        { ...s, apiKey: 'dummy' },
        {
          messages: [
            {
              role: 'user',
              content: [{ type: 'image_url', image_url: { url: 'data:image/png;base64,AA' } }],
            },
          ],
          max_tokens: 10,
        },
        new AbortController().signal,
      ),
    ).toThrow('国内模型')
    expect(spy).not.toHaveBeenCalled()
  } finally {
    spy.mockRestore()
  }
})
test('免费本地推理限制为内网地址与明确允许的国产型号', () => {
  for (const host of [
    '127.0.0.1',
    'localhost',
    'llama',
    'host.docker.internal',
    '[::1]',
    '10.8.1.1',
    '172.18.0.6',
    '192.168.1.50',
  ])
    expect(localEndpoint('http://' + host + ':8080/v1', 'Qwen2.5-1.5B')).toBe(true)
  for (const url of [
    'https://api.example.org',
    'https://192.168.1.1.other.com',
    'https://127.0.0.1@host/',
    'https://8.8.8.8',
    'file:///tmp/',
  ])
    expect(localEndpoint(url, 'Qwen2.5-1.5B')).toBe(false)
  expect(localEndpoint('http://localhost:8080/v1', 'arbitrary')).toBe(false)
})

test('遍历所有已收录型号，验证对话与招聘截图分别请求正确的模型', async () => {
  const sent: { url: string; model: string; image: boolean }[] = []
  const spy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const body = JSON.parse(String(init?.body))
    const image = Array.isArray(body.messages.at(-1).content)
    sent.push({ url: String(input), model: body.model, image })
    const result = image
      ? { role: '工程师' }
      : { intent: 'tasks', reply: '', items: [{ title: '散步', category: '健康', step: '穿鞋' }] }
    return Response.json({
      choices: [{ message: { content: '```json\n' + JSON.stringify(result) + '\n```' } }],
    })
  })
  try {
    for (const platform of platforms)
      for (const m of platform.models) {
        const connection = { ...platform, model: m.id, apiKey: 'test' }
        const url = platform.url + '/chat/completions'
        await checkModel(connection)
        expect(sent.at(-1)).toEqual({ url, model: m.id, image: false })
        const vision = screenshotModel(platform.id, m.id)
        if (!vision) continue
        const info = await recognizeJob({ ...connection, model: vision }, '', ['data:image/png;base64,AA'])
        expect(info.role).toBe('工程师')
        expect(sent.at(-1)).toEqual({ url, model: vision, image: true })
      }
  } finally {
    spy.mockRestore()
  }
})

test('每个国内服务均有独立的 HTTPS 密钥入口，每个免费型号均有对应规则与官方来源', () => {
  expect(Object.keys(keyPages).sort()).toEqual(platforms.map((p) => p.id).sort())
  for (const p of platforms) {
    const url = new URL(keyPages[p.id])
    expect(url.protocol).toBe('https:')
    expect(url.pathname).not.toBe('/')
    expect(url.username + url.password).toBe('')
    for (const m of p.models) {
      const terms = termsFor(p.id, m.id, '2026-12-18')
      if (m.tier === 'standard') expect(terms).toBeUndefined()
      else {
        expect(terms?.allowance).toBeTruthy()
        expect(terms?.limit).toBeTruthy()
        expect(terms?.source).toMatch(/^https:/)
      }
    }
  }
  expect(termsFor('tokenhub', 'hy4', '2027-01-01')?.allowance).toContain('已结束')
})

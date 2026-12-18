import type { Connection } from '../shared/chat'

import { screenshotModel } from '../shared/domestic'
import { completion, replyText } from '../shared/completion'
export { capability, screenshotModel } from '../shared/domestic'

export const noKeyNotice = '未配置 API Key 时，浏览器在本地识别截图文字，图片不会上传。'

// A successful HTTP response alone doesn't prove the model can read images.
// Put the challenge only in the image, never in the prompt or in a file name.
export async function checkVision(connection: Connection) {
  const model = screenshotModel(connection.id, connection.model)
  if (!model) throw Error('当前配置仅支持文字，截图使用浏览器本地文字识别。')
  const code = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000))
  const canvas = document.createElement('canvas')
  canvas.width = 432
  canvas.height = 160
  const ctx = canvas.getContext('2d')
  if (!ctx) throw Error('无法生成测试图，请换用其他浏览器。')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = '#111'
  ctx.font = 'bold 88px monospace'
  ctx.textAlign = 'center'
  ctx.fillText(code, 216, 110)
  const response = await completion(
    { ...connection, model },
    {
      max_tokens: 256,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: '读取图片里的六位数字，只输出这六位数字。' },
            { type: 'image_url', image_url: { url: canvas.toDataURL('image/png') } },
          ],
        },
      ],
    },
    AbortSignal.timeout(30000),
  )
  if (response.status === 401 || response.status === 403) throw Error('请检查 API Key 和识图模型的访问权限。')
  if (response.status === 429) throw Error('已超出限制')
  if (!response.ok) throw Error('识图请求未通过，请检查模型是否支持图片输入及账号权限。')
  const answer = await replyText(response)
  if (typeof answer !== 'string' || answer.replace(/\s/g, '') !== code)
    throw Error('未正确读出测试图中的数字，暂时无法确认识图能力。可改用浏览器本地文字识别。')
  return model + ' 已正确读出测试图，支持图片识别。'
}

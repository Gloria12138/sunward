import { createWorker, OEM, PSM, type Worker } from 'tesseract.js'
import { labeledJob, type Recognition } from '../shared/jobAI'

// A separate worker for each request keeps pasted images out of persistent storage.
export async function readImages(images: string[], signal: AbortSignal, progress: (label: string) => void) {
  const assets = '/assets/ocr'
  let reader: Worker | undefined
  const stopped = AbortSignal.any([signal, AbortSignal.timeout(90000)])
  let fail: (error: Error) => void
  const failed = new Promise<never>((_, reject) => {
    fail = reject
  })
  const abort = () => fail(new Error('识别超时，请分开提交截图或改用更清晰的图片。'))
  stopped.throwIfAborted()
  stopped.addEventListener('abort', abort, { once: true })
  const unavailable = () => fail(new Error('本地文字识别加载失败，请刷新页面重试，或配置视觉模型。'))
  try {
    progress('正在加载本地识别…')
    const opening = createWorker(['chi_sim', 'eng'], OEM.LSTM_ONLY, {
      workerPath: assets + '/worker.min.js',
      workerBlobURL: false,
      corePath: assets,
      langPath: assets,
      cacheMethod: 'none',
      errorHandler: unavailable,
    })
    opening.then((worker) => {
      if (stopped.aborted) void worker.terminate()
    }, unavailable)
    reader = await Promise.race([opening, failed])
    await Promise.race([reader.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK }), failed])
    const texts: string[] = []
    for (const [i, image] of images.entries()) {
      progress('正在识别 ' + (i + 1) + ' / ' + images.length)
      const { data } = await Promise.race([reader.recognize(image), failed])
      texts.push(data.text)
    }
    return texts.join('\n')
  } catch (e) {
    if (e instanceof Error) throw e
    throw Error('未能识别截图，请刷新页面重试，或配置视觉模型。')
  } finally {
    stopped.removeEventListener('abort', abort)
    await reader?.terminate()
  }
}

export function jobFromOcr(raw: string, note: string): Recognition {
  // Remove artificial spaces between Chinese glyphs without joining English words.
  const text = raw
    .normalize('NFKC')
    .replace(/(\p{Script=Han})[ \t]+(?=\p{Script=Han})/gu, '$1')
    .replace(/[ \t]*:[ \t]*/g, ':')
    .trim()
  if (!/[\p{Script=Han}a-z]{2}/iu.test(text))
    throw Error('没有读到清晰的岗位文字，请换一张包含职位描述的截图。')
  const source = [text, note.trim()].filter(Boolean).join('\n')
  const info = labeledJob(source)
  const lines = text
    .split(/\n+/)
    .map((s) => s.trim())
    .filter(Boolean)
  const salaryLine = lines.findIndex((s) => !!info.salary && s.includes(info.salary))
  if (info.role && info.salary && info.role.endsWith(info.salary))
    info.role = info.role.split(info.salary)[0].trim()
  if (!info.role && info.salary && salaryLine >= 0) {
    const title = lines[salaryLine].split(info.salary)[0].trim() || lines[salaryLine - 1]
    if (title && title.length <= 45 && !/薪资|待遇|经验|学历|公司|直聘/.test(title)) info.role = title
  }
  if (info.role) info.role = info.role.replace(/\s+[”"“'|]+$/, '')
  const company = lines.find((s) => s.length <= 50 && /(有限公司|集团|工作室)$/.test(s))
  if (!info.company && company) info.company = company
  // Job headers often put city, experience and degree on the same line.
  const experience = /\d+\s*(?:[-~–至]\s*\d+\s*年|年以上|年以内)|经验不限|应届毕业生/
  const education = /本科|大专|硕士|博士|学历不限/
  const row = lines.find((s) => s.length < 64 && experience.test(s))
  const years = row?.match(experience)?.[0]
  const degree = text.match(education)?.[0]
  if (!info.experience && years) info.experience = years
  if (!info.education && degree) info.education = degree
  const city = (info.place || row || '')
    .split(experience)[0]
    .split(education)[0]
    .replace(/[\s·|,，-]+$/, '')
    .trim()
  if (
    info.place ||
    (years &&
      /^[\p{Script=Han}]{2,6}(?:[·-][\p{Script=Han}]{2,8})?$/u.test(city) &&
      !/经验|要求|学历/.test(city))
  )
    info.place = city
  if (!info.description && !info.details) info.description = source.slice(0, 4000)
  return info
}

export async function readJobImages(
  images: string[],
  text: string,
  signal: AbortSignal,
  progress: (label: string) => void,
) {
  return jobFromOcr(await readImages(images, signal, progress), text)
}

import { blank, headings } from './book'
import type { Resume } from '../../shared/resume'

export function parseText(text: string, title: string): Resume {
  const v = blank()
  v.title =
    title
      .replace(/\.(docx|pdf|md|txt|png|jpe?g)$/i, '')
      .slice(0, 100)
      .trim() || v.title
  const lines = text
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .replace(/\0/g, '')
    .split('\n')
    .map((s) =>
      s
        .replace(/^\s*#{1,6}\s*/, '')
        .replace(/^\*\*(.*?)\*\*$/, '$1')
        .replace(/[\t ]+/g, ' ')
        .trim(),
    )
    .filter(Boolean)
  if (!lines.length) throw Error('没有读到正文，请检查文件，或直接粘贴文字。')
  if (lines.join('\n').length > 24000) throw Error('正文超过 24000 字，请分段导入。')
  const sections = [
    ...headings,
    '个人简介',
    '基本信息',
    '自我评价',
    '求职意向',
    '工作经验',
    '实习经验',
    '实习经历',
    '项目经验',
    '项目成果',
    '教育背景',
    '核心技能',
    '技能特长',
    '专业能力',
    '职业技能',
    '个人技能',
    '荣誉奖项',
    '获奖经历',
    '自我介绍',
    '证书',
    '作品集',
    '校园经历',
    '总结',
    '联系方式',
    'Experience',
    'Work Experience',
    'Projects',
    'Education',
    'Skills',
    'Summary',
    'Profile',
    'Languages',
    'Certifications',
  ]
  const heading = (s: string) =>
    sections.some(
      (x) =>
        x.toLowerCase() ===
        s
          .toLowerCase()
          .replace(/\s*[:：]$/, '')
          .replace(/([\u4e00-\u9fff])\s+(?=[\u4e00-\u9fff])/g, '$1'),
    )
  if (/^(个人简历|求职简历|resume|curriculum vitae)$/i.test(lines[0]) && lines.length > 1) lines.shift()
  if (lines[0].length <= 38 && !heading(lines[0]) && !/@|1\d{10}|[。，]/.test(lines[0]))
    v.person = lines.shift()!.replace(/^姓名[:：]\s*/, '')
  const at = lines.findIndex(heading)
  if (at > 0 && lines.slice(0, at).join('\n').length < 580) v.contact = lines.splice(0, at).join('\n')
  else
    while (
      lines.length &&
      /@|1[3-9]\d{9}|^手机|^邮箱|^电话/.test(lines[0]) &&
      v.contact.length + lines[0].length < 1199
    )
      v.contact = [v.contact, lines.shift()].filter(Boolean).join('\n')
  v.parts = []
  for (const line of lines) {
    if (heading(line) && v.parts.length < 39) {
      v.parts.push({ heading: line.replace(/[:：]$/, ''), body: '' })
      continue
    }
    if (!v.parts.length) v.parts.push({ heading: '', body: '' })
    const part = v.parts.at(-1)!
    part.body += (part.body ? '\n' : '') + line
  }
  if (!v.parts.length) v.parts = [{ heading: '个人优势', body: '' }]
  return v
}

async function docText(bytes: Uint8Array) {
  const { unzipSync } = await import('fflate')
  let found = false
  const files = unzipSync(bytes, {
    filter: (f) => {
      if (f.name !== 'word/document.xml') return false
      if (found || f.originalSize > 6000000) throw Error('Word 正文过大或包含重复内容，请另存为普通 DOCX。')
      found = true
      return true
    },
  })
  const xml = files['word/document.xml']
  if (!xml) throw Error('请使用未加密的 Word (.docx) 文档。')
  const raw = new TextDecoder().decode(xml)
  if (/<!DOCTYPE|<!ENTITY/i.test(raw)) throw Error('不支持此文档格式。')
  const doc = new DOMParser().parseFromString(raw, 'application/xml')
  if (doc.querySelector('parsererror')) throw Error('无法解析 Word 正文。')
  return Array.from(doc.getElementsByTagNameNS('*', 'p'))
    .map((p) =>
      Array.from(p.getElementsByTagNameNS('*', 't'))
        .map((t) => t.textContent)
        .join(''),
    )
    .join('\n')
}
export async function openPdf(bytes: Uint8Array) {
  const [pdf, worker] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ])
  pdf.GlobalWorkerOptions.workerSrc = worker.default
  return pdf.getDocument({
    data: bytes,
    useWasm: false,
    enableXfa: false,
    cMapUrl: location.origin + '/assets/pdf/cmaps/',
    cMapPacked: true,
    standardFontDataUrl: location.origin + '/assets/pdf/standard_fonts/',
  }).promise
}
async function ocr(image: string, signal: AbortSignal, progress: (s: string) => void) {
  const { readImages } = await import('../jobOcr')
  return (await readImages([image], signal, progress)).replace(
    /(\p{Script=Han})[ \t]+(?=\p{Script=Han})/gu,
    '$1',
  )
}
async function pdfText(bytes: Uint8Array, signal: AbortSignal, progress: (s: string) => void) {
  const pdf = await openPdf(bytes)
  try {
    if (pdf.numPages > 16) throw Error('简历最多支持 16 页，请先拆分文件。')
    const pages: string[] = []
    for (let i = 1; i <= pdf.numPages; i++) {
      signal.throwIfAborted()
      progress('正在读取第 ' + i + ' 页')
      const page = await pdf.getPage(i)
      const content = await page.getTextContent()
      let text = '',
        y: number | undefined,
        end = 0
      for (const t of content.items) {
        if (!('str' in t)) continue
        const x = t.transform[4],
          top = t.transform[5]
        if (y !== undefined && Math.abs(y - top) > Math.max(3, t.height * 0.55)) text += '\n'
        else if (y !== undefined && x - end > t.height * 0.28) text += ' '
        text += t.str
        y = top
        end = x + t.width
        if (t.hasEOL) {
          text += '\n'
          y = undefined
        }
      }
      if (!text.trim()) {
        const canvas = document.createElement('canvas')
        const size = page.getViewport({ scale: 1 })
        const viewport = page.getViewport({ scale: Math.min(2, 2000 / Math.max(size.height, size.width)) })
        canvas.width = viewport.width
        canvas.height = viewport.height
        await page.render({ canvas, viewport }).promise
        text = await ocr(canvas.toDataURL('image/png'), signal, progress)
      }
      pages.push(text)
      page.cleanup()
    }
    return pages.join('\n')
  } finally {
    await pdf.destroy()
  }
}
export async function readFile(file: File, signal: AbortSignal, progress: (s: string) => void) {
  if (!file.size || file.size > 12 * 1024 * 1024) throw Error('请选择非空且不超过 12 MB 的文件。')
  const bytes = new Uint8Array(await file.arrayBuffer())
  const kind = file.name.split('.').at(-1)?.toLowerCase()
  let text = ''
  if (kind === 'pdf') text = await pdfText(bytes, signal, progress)
  else if (kind === 'docx') text = await docText(bytes)
  else if (kind === 'txt' || kind === 'md') text = new TextDecoder().decode(bytes)
  else if (['png', 'jpg', 'jpeg'].includes(kind || '')) {
    const bitmap = await createImageBitmap(file)
    try {
      const canvas = document.createElement('canvas')
      const k = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height))
      canvas.width = k * bitmap.width
      canvas.height = k * bitmap.height
      canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      text = await ocr(canvas.toDataURL('image/png'), signal, progress)
    } finally {
      bitmap.close()
    }
  } else throw Error('请选择 PDF、DOCX、TXT、Markdown 或图片。旧版 .doc 请另存为 .docx。')
  signal.throwIfAborted()
  return parseText(text, file.name)
}

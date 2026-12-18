import { PDFDocument, rgb } from 'pdf-lib'
import fontkit from '@pdf-lib/fontkit'
import type { Resume } from '../../shared/resume'
import { themes, printable } from '../../shared/resume'

async function build(v: Resume) {
  const doc = await PDFDocument.create()
  doc.registerFontkit(fontkit)
  const response = await fetch('/studio/NotoSansSC.ttf')
  if (!response.ok) throw Error('本地中文字体加载失败，请重试。')
  const font = await doc.embedFont(await response.arrayBuffer(), {
    subset: true,
    features: { kern: false, liga: false },
  })
  const codes = new Set(font.getCharacterSet())
  const missing = new Set<string>()
  const hex = themes[v.theme].color
  const accent = rgb(
    ...([1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number]),
  )
  const ink = rgb(0.13, 0.17, 0.22),
    muted = rgb(0.27, 0.32, 0.37)
  const w = 595.28,
    h = 841.89,
    pad = 46,
    max = w - pad * 2
  let page = doc.addPage([w, h]),
    y = h - pad
  function reserve(space: number) {
    if (y - space >= pad) return
    page = doc.addPage([w, h])
    y = h - pad
  }
  function write(s: string, size: number, color = ink, dy = 17, keep = 0) {
    const normalize = (s: string) =>
      Array.from(s.replaceAll('\t', '    ').trim())
        .map((ch) => {
          if (codes.has(ch.codePointAt(0)!)) return ch
          if (/[\u200B-\u200F\uFE0F\uFEFF]/.test(ch)) return ''
          missing.add(ch)
          return '□'
        })
        .join('')
    for (const raw of s.split(/\r?\n/)) {
      const line = normalize(raw)
      if (!line) {
        y -= 6
        continue
      }
      let buf = '',
        used = 0
      function flush() {
        if (!buf.trim()) return
        reserve(dy + keep)
        page.drawText(buf.trimEnd(), { font, size, color, x: pad, y: y - size })
        y -= dy
        buf = ''
        used = 0
      }
      for (const part of line.match(/[a-zA-Z0-9@._:/+-]+|./gu) || []) {
        const pieces = font.widthOfTextAtSize(part, size) > max ? [...part] : [part]
        for (const piece of pieces) {
          const width = font.widthOfTextAtSize(piece, size)
          if (used + width > max) flush()
          if (!buf && !piece.trim()) continue
          buf += piece
          used += width
        }
      }
      flush()
    }
  }
  if (v.person.trim()) write(v.person, 22, accent, 32, 25)
  if (v.contact.trim()) write(v.contact, 10, muted, 16)
  for (const part of printable(v)) {
    if (part.heading.trim()) {
      reserve(59)
      y -= 12
      write(part.heading, 13, accent, 20, 25)
      if (v.theme !== 2)
        page.drawLine({
          start: { x: pad, y },
          end: { x: w - pad, y },
          thickness: 0.55,
          color: accent,
          opacity: 0.5,
        })
      y -= 7
    }
    write(part.body.trim(), 10.6, ink, 17.4)
  }
  const bytes = await doc.save()
  self.postMessage({ bytes, missing: [...missing].slice(0, 15).join('') })
}
self.onmessage = (e: MessageEvent<Resume>) =>
  void build(e.data).catch(() => self.postMessage({ error: 'PDF 生成失败，请检查文字或重试。' }))

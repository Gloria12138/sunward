import { type Resume } from '../../shared/resume'
import { themes, printable } from '../../shared/resume'

export function renderPdf(v: Resume): Promise<{ bytes: Uint8Array<ArrayBuffer>; missing: string }> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./pdf.worker.ts', import.meta.url), { type: 'module' })
    const timer = setTimeout(() => finish('PDF 生成时间过长，请重试。'), 60000)
    function finish(message?: string) {
      worker.terminate()
      clearTimeout(timer)
      if (message) reject(Error(message))
    }
    worker.onerror = () => finish('无法加载 PDF 导出组件，请刷新后重试。')
    worker.onmessage = ({ data }) => {
      finish(data.error)
      if (!data.error) resolve(data)
    }
    worker.postMessage(v)
  })
}
export async function word(v: Resume) {
  const { Document, Paragraph, TextRun, BorderStyle, Packer } = await import('docx')
  const color = themes[v.theme].color.slice(1)
  const children: InstanceType<typeof Paragraph>[] = []
  function paragraph(text: string, kind: 'title' | 'contact' | 'heading' | 'body') {
    const title = kind === 'title',
      heading = kind === 'heading'
    for (const line of text.trim().split(/\r?\n/)) {
      children.push(
        new Paragraph({
          children: [
            new TextRun({
              text: line.trim(),
              font: { ascii: 'Arial', hAnsi: 'Arial', eastAsia: 'Microsoft YaHei' },
              color: heading || title ? color : '24303C',
              size: title ? 44 : heading ? 26 : 21,
              bold: title || heading,
            }),
          ],
          keepNext: title || heading,
          widowControl: true,
          spacing: { before: heading ? 220 : 0, after: title ? 100 : heading ? 110 : 42, line: 300 },
          border:
            heading && v.theme !== 2
              ? { bottom: { style: BorderStyle.SINGLE, size: 5, color, space: 4 } }
              : undefined,
        }),
      )
    }
  }
  if (v.person.trim()) paragraph(v.person, 'title')
  if (v.contact.trim()) paragraph(v.contact, 'contact')
  for (const p of printable(v)) {
    if (p.heading.trim()) paragraph(p.heading, 'heading')
    paragraph(p.body, 'body')
  }
  const doc = new Document({
    creator: '向晴',
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838 },
            margin: { top: 920, bottom: 920, left: 920, right: 920 },
          },
        },
        children,
      },
    ],
  })
  return Packer.toBlob(doc)
}
export function downloadFile(blob: Blob, title: string, ext: string) {
  const a = document.createElement('a')
  a.download = (title.trim() || '我的简历').replace(/[\\/:*?"<>|]/g, '-') + '.' + ext
  const url = URL.createObjectURL(blob)
  a.href = url
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}

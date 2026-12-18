import { useEffect, useRef, useState } from 'react'
import { UploadCloud, FileDown, FileText, LoaderCircle, ChevronLeft, ChevronRight } from 'lucide-react'
import type { Resume } from '../../shared/resume'
import { Button, IconButton, Sheet } from '../ui'
import { downloadFile, renderPdf, word } from './export'
import { openPdf, parseText, readFile } from './import'

export function ImportSheet({ close, load }: { close: () => void; load: (v: Resume) => void }) {
  const [msg, status] = useState(''),
    [error, fail] = useState(''),
    [paste, type] = useState('')
  const cancel = useRef<AbortController | null>(null)
  useEffect(() => () => cancel.current?.abort(), [])
  async function open(file?: File) {
    if (msg || (!file && !paste.trim())) return
    const c = (cancel.current = new AbortController())
    status('正在读取正文…')
    fail('')
    try {
      const result = file ? await readFile(file, c.signal, status) : parseText(paste, '粘贴的简历')
      if (!c.signal.aborted) load(result)
    } catch (e) {
      if (c.signal.aborted) return
      const message = (e as Error).message
      fail(
        /[\u4e00-\u9fa5]/.test(message)
          ? message
          : '无法读取，请检查文件格式或移除密码后重试。也可粘贴正文。',
      )
      status('')
    }
  }
  return (
    <Sheet title="导入已有简历" close={close} cls="cvPanel">
      <div className="panelContent">
        <label
          className="cvDrop"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            void open(e.dataTransfer.files[0])
          }}
        >
          <input
            type="file"
            accept=".pdf,.docx,.txt,.md,.png,.jpg,.jpeg"
            aria-label="上传已有简历"
            disabled={!!msg}
            onChange={(e) => {
              void open(e.target.files?.[0])
              e.target.value = ''
            }}
          />
          {msg ? <LoaderCircle className="animate-spin" /> : <UploadCloud />}
          <strong role="status">{msg || '点击上传或拖入文件'}</strong>
          <span>
            PDF、Word (.docx)、TXT、Markdown、PNG、JPG
            <br />
            单份不超过 12 MB，PDF 最多 16 页
          </span>
        </label>
        <p className="cvNote">
          仅在浏览器提取文字，扫描件使用本地
          OCR。导入到独立草稿，不覆盖已有版本。多栏、表格和扫描页请核对顺序与数字。
        </p>
        {error && (
          <p className="cvWarn" role="alert">
            {error}
          </p>
        )}
        <label className="cvField">
          或粘贴简历文字
          <textarea
            rows={9}
            value={paste}
            onChange={(e) => type(e.target.value)}
            placeholder={'姓名\n联系方式\n工作经历\n…'}
          />
        </label>
        <Button variant="default" disabled={!paste.trim() || !!msg} onClick={() => open()}>
          导入文字
        </Button>
      </div>
    </Sheet>
  )
}

export function ExportSheet({ v, close }: { v: Resume; close: () => void }) {
  const [pdf, set] = useState<Awaited<ReturnType<typeof renderPdf>>>()
  const [file, view] = useState<Awaited<ReturnType<typeof openPdf>>>()
  const [page, turn] = useState(1),
    [error, fail] = useState(''),
    [busy, wait] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let stop = false,
      current: typeof file
    void (async () => {
      try {
        const result = await renderPdf(v)
        if (stop) return
        set(result)
        current = await openPdf(result.bytes.slice())
        if (stop) await current.destroy()
        else view(current)
      } catch {
        if (!stop) fail('无法加载 PDF 预览，请重新打开或先导出 Word。')
      }
    })()
    return () => {
      stop = true
      void current?.destroy()
    }
  }, [v])
  useEffect(() => {
    if (!file) return
    let stop = false,
      cancel = () => {}
    void file
      .getPage(page)
      .then((p) => {
        if (stop || !canvas.current) return
        const viewport = p.getViewport({ scale: 1.65 })
        canvas.current.width = Math.ceil(viewport.width)
        canvas.current.height = Math.ceil(viewport.height)
        const task = p.render({ canvas: canvas.current, viewport })
        cancel = () => task.cancel()
        return task.promise
      })
      .catch(() => {
        if (!stop) fail('预览失败，请下载后检查。')
      })
    return () => {
      stop = true
      cancel()
    }
  }, [page, file])
  async function asWord() {
    wait(true)
    try {
      downloadFile(await word(v), v.title, 'docx')
    } catch {
      fail('Word 生成失败，请稍后重试。')
    } finally {
      wait(false)
    }
  }
  return (
    <Sheet title="预览与导出" close={close} cls="cvPanel cvPreview">
      <div className="row wrap cvExportBar">
        {file && (
          <div className="row">
            <IconButton label="上一页" disabled={page === 1} onClick={() => turn(page - 1)}>
              <ChevronLeft />
            </IconButton>
            <span>
              {page} / {file.numPages}
            </span>
            <IconButton label="下一页" disabled={page === file.numPages} onClick={() => turn(page + 1)}>
              <ChevronRight />
            </IconButton>
          </div>
        )}
        <div className="spacer" />
        <Button onClick={asWord} busy={busy}>
          <FileText />
          导出 Word
        </Button>
        <Button
          variant="default"
          disabled={!pdf}
          onClick={() =>
            pdf && downloadFile(new Blob([pdf.bytes], { type: 'application/pdf' }), v.title, 'pdf')
          }
        >
          <FileDown />
          导出 PDF
        </Button>
      </div>
      <div className="panelContent">
        {error && (
          <p role="alert" className="cvWarn">
            {error}
          </p>
        )}
        {pdf?.missing && (
          <p className="cvWarn">字体缺少「{pdf.missing}」等字符，PDF 中显示为方框。请替换或导出 Word。</p>
        )}
        <p className="cvNote">
          仅导出简历正文，空板块和岗位要求不显示。这里预览实际 PDF，Word 分页可能随字体变化。
        </p>
        {!file && !error && <p role="status">正在生成 A4 预览…</p>}
        <canvas ref={canvas} hidden={!file} aria-label="PDF 简历预览" />
      </div>
    </Sheet>
  )
}

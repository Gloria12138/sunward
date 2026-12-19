import { useEffect, useRef, useState } from 'react'
import { Images, Sparkles, X } from 'lucide-react'
import { type AISettings } from '../shared/domain'
import { type Extraction, type Recognition } from '../shared/jobAI'
import AISettingsButton from './AISettings'
import { useApp } from './store'
import { platformFor } from '../shared/domestic'
import { capability, screenshotModel } from './vision'
import { extractJob, settings, free } from './model'
import { Button, IconButton, Sheet, Field } from './ui'

// Some clipboard implementations expose an image only via DataTransfer.items.
function pastedFiles(data: DataTransfer) {
  if (data.files?.length) return Array.from(data.files)
  return Array.from(data.items ?? []).flatMap((item) => {
    const file = item.kind === 'file' ? item.getAsFile() : null
    return file ? [file] : []
  })
}

// Decode and re-encode locally so metadata and the original file stay on this device.
async function screenshot(file: File) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 12 * 1024 * 1024)
    throw Error('请使用不超过 12 MB 的 PNG、JPEG 或 WebP 截图。')
  const bitmap = await createImageBitmap(file).catch(() => {
    throw Error('这张图片无法读取，请重新截图。')
  })
  try {
    const canvas = document.createElement('canvas')
    const scale = Math.min(
      1,
      3200 / Math.max(bitmap.width, bitmap.height),
      Math.sqrt(4000000 / (bitmap.width * bitmap.height)),
    )
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const c = canvas.getContext('2d')!
    c.fillStyle = 'white'
    c.fillRect(0, 0, canvas.width, canvas.height)
    c.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/jpeg', 0.9)
  } finally {
    bitmap.close()
  }
}
export function useJobReader(forMap = false) {
  const { data } = useApp()
  const [config, setConfig] = useState<AISettings>()
  const [localOnly, setLocalOnly] = useState(false)
  const [progress, report] = useState('')
  const [model, setModel] = useState('')
  const [images, update] = useState<string[]>([])
  const [busy, wait] = useState(false),
    [loading, decode] = useState(false),
    [error, fail] = useState('')
  const pick = useRef<HTMLInputElement>(null),
    pending = useRef<AbortController | null>(null)
  useEffect(() => () => pending.current?.abort(), [])
  useEffect(() => {
    let cancelled = false
    settings().then((cfg) => {
      if (cancelled) return
      setConfig(cfg)
      setLocalOnly(false)
      setModel(screenshotModel(cfg.provider, cfg.model))
    })
    return () => {
      cancelled = true
    }
  }, [data.aiRevision])
  const service = config?.providers.find((p) => p.id === config.provider)
  const direct = service && !free(service)
  const shared = service?.id === 'public'
  const canChoose = shared || !!(direct && config?.configured && screenshotModel(service.id, config.model))
  const support = capability(service?.id || '', model)
  const tested = !!model.trim() && config?.verifiedImageModel === model.trim()
  const manualVision = canChoose && !localOnly
  const localImage = images.length > 0 && (!manualVision || support === 'text')
  const rules = service?.id === 'rules'
  const ready = !!config && !!service && !loading && (localImage || !images.length || !!model.trim())
  const adding = useRef(false)
  async function add(files: FileList | File[] | null) {
    if (!files?.length || busy || adding.current || pending.current) return
    if (files.length + images.length > 3) {
      fail('一个岗位最多附 3 张截图。')
      return
    }
    adding.current = true
    decode(true)
    fail('')
    try {
      const result = await Promise.all([...files].map(screenshot))
      update((list) => [...list, ...result])
    } catch (e) {
      fail((e as Error).message)
    } finally {
      adding.current = false
      decode(false)
    }
  }
  useEffect(() => {
    function paste(e: ClipboardEvent) {
      if (!e.clipboardData || e.defaultPrevented) return
      const top = Array.from(document.querySelectorAll('[role=dialog]')).at(-1)
      if (forMap ? !!top : !top?.querySelector('.jdImport')) return
      const files = pastedFiles(e.clipboardData)
      if (!files.length) return
      e.preventDefault()
      void add(files)
    }
    document.addEventListener('paste', paste)
    return () => document.removeEventListener('paste', paste)
  })
  async function run(text: string, accept: (result: Recognition) => void) {
    if (!ready || !config || pending.current || adding.current || (!images.length && !text.trim())) return
    wait(true)
    fail('')
    report('')
    const cmd = new AbortController()
    pending.current = cmd
    try {
      const result = localImage
        ? await (await import('./jobOcr')).readJobImages(images, text, cmd.signal, report)
        : await extractJob(
            text.trim(),
            images,
            config.revision,
            model,
            cmd.signal,
            forMap && (images.length || shared) ? 'skills' : 'job',
          )
      if (!cmd.signal.aborted) accept(result)
    } catch (e) {
      if (!cmd.signal.aborted)
        fail(
          e instanceof TypeError
            ? '连接失败，请检查模型地址、网络和跨域设置。'
            : (e as Error).name === 'TimeoutError'
              ? '识别超时，请重试或精简内容。'
              : (e as Error).message,
        )
    } finally {
      pending.current = null
      report('')
      wait(false)
    }
  }

  const drop = {
    onDragOver: (e: React.DragEvent) => {
      if (e.dataTransfer.types.includes('Files')) e.preventDefault()
    },
    onDrop: (e: React.DragEvent) => {
      if (!e.dataTransfer.files.length) return
      e.preventDefault()
      add(e.dataTransfer.files)
    },
  }
  const photos = (
    <>
      <input
        type="file"
        ref={pick}
        hidden
        aria-label="上传职位截图"
        multiple
        accept="image/png,image/jpeg,image/webp"
        onChange={(e) => {
          add(e.target.files)
          e.target.value = ''
        }}
      />
      <button
        type="button"
        className="jdDrop"
        disabled={busy || loading || images.length >= 3}
        onClick={() => pick.current?.click()}
      >
        <Images />
        <strong>
          {forMap && !loading ? '上传、拖入或粘贴 JD 截图' : loading ? '正在处理…' : '选择、拖入或粘贴截图'}
        </strong>
        <small>PNG / JPEG / WebP · 最多 3 张，每张 12 MB</small>
        {config && !images.length && !canChoose && (
          <small className="ocrNotice">
            {config.configured ? '当前模型仅支持文字' : '未配置 API Key'} · 使用浏览器本地文字识别
          </small>
        )}
      </button>
      {images.length > 0 && (
        <div className="row jdPhotos">
          {images.map((image, i) => (
            <div key={i}>
              <img src={image} alt={'招聘截图 ' + (i + 1)} />
              <IconButton
                label={'移除截图 ' + (i + 1)}
                disabled={busy || loading}
                onClick={() => {
                  update(images.filter((_, k) => k !== i))
                  fail('')
                }}
              >
                <X />
              </IconButton>
            </div>
          ))}
        </div>
      )}
    </>
  )
  const modelPanel = (
    <div className="jobService">
      <div className="row between wrap">
        <strong>
          {localImage ? '浏览器本地文字识别（OCR）' : direct && images.length ? service.name : data.model}
        </strong>
        {!busy && <AISettingsButton compact />}
      </div>
      {images.length > 0 && canChoose && (
        <label className="inlineCheck">
          <input
            type="checkbox"
            checked={localOnly}
            disabled={busy}
            onChange={(e) => {
              setLocalOnly(e.target.checked)
              fail('')
            }}
          />
          仅在浏览器识别
        </label>
      )}
      {manualVision && direct && !!images.length && (
        <Field label="本次视觉模型">
          <select
            value={model}
            disabled={busy}
            onChange={(e) => {
              setModel(e.target.value)
              fail('')
            }}
          >
            {platformFor(service?.id || '')
              ?.models.filter((m) => m.mode !== 'text')
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {m.id}
                  {m.tier === 'free' ? ' · 免费' : m.tier === 'quota' ? ' · 免费额度' : ''}
                  {m.mode === 'unknown' ? ' · 识图待验证' : ''}
                </option>
              ))}
          </select>
        </Field>
      )}
      {localImage ? (
        <p>
          {localOnly ? '已选择本地模式，' : !config?.configured ? '未配置 API Key，' : '当前模型仅支持文字，'}
          截图仅在浏览器中提取中英文，不上传图片。首次使用需加载识别文件，请核对结果。
        </p>
      ) : shared ? (
        <p>
          确认识别后，{images.length ? '截图和文字' : '文字'}将经向晴发给智谱
          {images.length ? ' GLM-4.6V-Flash' : ''}
          {service.backup ? '，限流或超时时转至阿里云百炼' : ''}。计入免费额度，请先遮挡个人信息。
        </p>
      ) : direct ? (
        <>
          {images.length > 0 && !model.trim() && (
            <p role="alert">请填写本次视觉模型，或勾选「仅在浏览器识别」。</p>
          )}
          <p>
            {!!images.length &&
              !!model.trim() &&
              (tested
                ? '已通过识图测试。'
                : support === 'unknown'
                  ? '此模型的识图能力待验证。'
                  : '支持图片识别。')}
            点击识别后，{images.length ? '截图及文字' : '文字'}
            由浏览器直发所选服务商，可能产生费用。请先遮挡隐私信息。
          </p>
        </>
      ) : (
        <p>
          {rules
            ? '仅在浏览器解析“公司：…”等分行标注的文字，可配置模型开启 AI 识别。'
            : '仅将文字交给向晴本地模型，最多 2200 字，与对话助手共享额度。'}
        </p>
      )}
    </div>
  )
  const clear = () => {
    update([])
    fail('')
  }
  return { images, ready, busy, progress, loading, error, rules, photos, modelPanel, drop, run, clear }
}

export function JobImport({ accept }: { accept: (fields: Extraction) => void }) {
  const { setSheet } = useApp()
  const [text, write] = useState('')
  const { images, ready, busy, progress, error, rules, photos, modelPanel, drop, run } = useJobReader()
  function close() {
    setSheet(null)
  }
  return (
    <Sheet
      title={
        <>
          <Sparkles />
          AI 识别岗位
        </>
      }
      close={close}
    >
      <div className="sheetForm" {...drop}>
        <div className="panelContent jdImport">
          <p>放入同一个岗位的 JD 截图或文字，识别后可编辑。保存前不会创建卡片。</p>
          {photos}
          <Field label={images.length ? '岗位文字或补充说明（选填）' : '岗位文字或补充说明'}>
            <textarea
              autoFocus
              rows={6}
              maxLength={12000}
              disabled={busy}
              value={text}
              onChange={(e) => write(e.target.value)}
              placeholder={
                '粘贴 BOSS 直聘职位详情，或填写招聘信息…\n例如，青禾科技招聘产品经理，杭州，18–25K·14薪，3–5 年经验，本科。'
              }
            />
          </Field>
          {modelPanel}
        </div>
        <div className="footArea">
          {error && (
            <div className="warning" role="alert">
              {error}
            </div>
          )}
          <div className="row footerActions">
            <Button variant="ghost" onClick={close}>
              取消
            </Button>
            <div className="spacer" />
            <Button
              variant="default"
              busy={busy}
              disabled={!ready || (!images.length && !text.trim())}
              onClick={() => run(text, accept)}
            >
              <Sparkles />
              {busy ? progress || '识别中…' : rules && !images.length ? '按字段解析' : '开始识别'}
            </Button>
          </div>
        </div>
      </div>
    </Sheet>
  )
}

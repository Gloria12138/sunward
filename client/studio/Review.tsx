import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, ShieldCheck, Sparkles } from 'lucide-react'
import { Button, Sheet } from '../ui'
import { type Resume } from '../../shared/resume'
import { fallbackNote } from '../../shared/domain'
import { type Review } from '../../shared/resumeAI'
import { optimizeResume, settings } from '../model'
import { useApp } from '../store'
import AISettingsButton from '../AISettings'
import { mask, evidence, byRelevance } from './book'

export default function ReviewSheet({
  v,
  jd,
  close,
  apply,
  branch,
}: {
  v: Resume
  jd: string
  close: () => void
  apply: (v: Resume) => void
  branch: boolean
}) {
  const { data } = useApp()
  const rows = useMemo(() => byRelevance(evidence(v), jd, (r) => r.text), [v, jd])
  const [config, configure] = useState<Awaited<ReturnType<typeof settings>>>()
  const [selected, choose] = useState<number[]>([]),
    [target, setTarget] = useState(() => mask(jd, v.person))
  const [result, show] = useState<Review>(),
    [accepted, tick] = useState<number[]>([])
  const [busy, wait] = useState(false),
    [error, fail] = useState('')
  const controller = useRef<AbortController | null>(null)
  const local = config?.provider === 'local',
    shared = config?.provider === 'public',
    available = !!config && (local || shared || config.configured)
  useEffect(() => {
    let cancelled = false
    void settings().then((c) => {
      if (cancelled) return
      configure(c)
      let remaining = c.provider === 'local' ? 1500 : 12000
      const ids: number[] = []
      for (const r of rows) {
        if (r.text.length > remaining || r.text.length > 2200) continue
        ids.push(r.id)
        remaining -= r.text.length
        if (c.provider === 'local' || ids.length >= 40) break
      }
      choose(ids)
    })
    return () => {
      cancelled = true
      controller.current?.abort()
    }
  }, [data.aiRevision, rows])
  const lines = rows.filter((r) => selected.includes(r.id)).map(({ id, text }) => ({ id, text }))
  const length = lines.reduce((n, l) => n + l.text.length, 0)
  const max = local ? 1500 : 12000,
    maxJD = local ? 850 : 9000
  async function send() {
    if (!config) return
    const ac = (controller.current = new AbortController())
    wait(true)
    fail('')
    try {
      const review = await optimizeResume(
        { lines, jd: local ? '' : mask(target.trim(), v.person) },
        config.revision,
        ac.signal,
      )
      if (!ac.signal.aborted) {
        show(review)
        tick([])
      }
    } catch (e) {
      if (!ac.signal.aborted)
        fail(
          e instanceof TypeError
            ? '连接失败，请检查服务可用性和跨域设置。'
            : (e as Error).name === 'TimeoutError'
              ? '模型响应超时，请缩短内容后重试。'
              : (e as Error).message,
        )
    } finally {
      wait(false)
    }
  }
  function accept() {
    if (!result) return
    const parts = v.parts.map((p) => ({ ...p }))
    for (const edit of result.edits.filter((e) => accepted.includes(e.id))) {
      const row = rows.find((r) => r.id === edit.id)!
      const body = parts[row.part].body.split('\n')
      body[row.line] = edit.text
      parts[row.part].body = body.join('\n')
    }
    apply({ ...v, parts })
  }
  return (
    <Sheet title={jd ? '按岗位优化简历' : 'AI 优化简历'} close={close} cls="cvPanel cvReview">
      {!result ? (
        <>
          <div className="panelContent">
            <div className="cvPrivacy">
              <strong>
                <ShieldCheck />
                发送前核对
              </strong>
              <p>{data.model}</p>
              <p>
                {local
                  ? '使用向晴服务器上的本地模型，每次处理一条经历，计入免费额度。'
                  : shared
                    ? '确认后经向晴发给智谱' +
                      fallbackNote(config?.providers.find((p) => p.id === 'public')) +
                      '。计入免费额度。'
                    : available
                      ? '浏览器直连所选模型，可能产生费用。'
                      : '请选择已启用的本地模型，或配置国内模型 API Key。'}
              </p>
              {!busy && <AISettingsButton compact />}
            </div>
            <p className="cvNote">
              {local
                ? '只发送选中的一条经历。岗位要求仅在浏览器里用于筛选和排序。'
                : '只发送下方勾选的正文和岗位要求。'}
              已排除姓名栏、联系信息栏及检测到含联系方式的行，请再检查公司机密、地址等信息。
            </p>
            {jd && !local && (
              <label className="cvField">
                本次发送的岗位要求
                <textarea
                  disabled={busy}
                  rows={4}
                  value={target}
                  onChange={(e) => setTarget(e.target.value)}
                />
              </label>
            )}
            <div className="row between wrap">
              <strong>选择经历 · {lines.length} 条</strong>
              {!local && (
                <button
                  className="textBtn"
                  disabled={busy}
                  onClick={() => choose(selected.length ? [] : rows.map((r) => r.id))}
                >
                  {selected.length ? '清空选择' : '全选'}
                </button>
              )}
            </div>
            {!rows.length && (
              <p className="cvWarn">请在简历中补充至少一条不含联系方式的经历（4 个字以上）。</p>
            )}
            <div className="cvChoices">
              {rows.map((r) => (
                <label key={r.id}>
                  <input
                    type={local ? 'radio' : 'checkbox'}
                    name="evidence"
                    checked={selected.includes(r.id)}
                    disabled={busy}
                    onChange={(e) =>
                      choose(
                        local
                          ? [r.id]
                          : e.target.checked
                            ? [...selected, r.id]
                            : selected.filter((x) => x !== r.id),
                      )
                    }
                  />
                  <span>{r.text}</span>
                </label>
              ))}
            </div>
          </div>
          <div className="cvFoot">
            {error && (
              <p role="alert" className="cvWarn">
                {error}
              </p>
            )}
            {(length > max ||
              (!local && target.length > maxJD) ||
              lines.some((l) => l.text.length > 2200)) && (
              <p className="cvWarn">
                请精简至正文 {max} 字以内、单行不超过 {local ? 1500 : 2200} 字，岗位要求不超过 {maxJD} 字。
              </p>
            )}
            <div className="row wrap between">
              <Button onClick={close}>{busy ? '停止生成' : '取消'}</Button>
              <Button
                variant="default"
                busy={busy}
                disabled={
                  !available ||
                  !lines.length ||
                  length > max ||
                  (!local && target.length > maxJD) ||
                  (!local && !!jd && !target.trim()) ||
                  lines.some((l) => l.text.length > 2200)
                }
                onClick={send}
              >
                <Sparkles />
                {busy ? '正在核对经历…' : '确认发送并优化'}
              </Button>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="panelContent">
            <strong>简历诊断</strong>
            <p>{result.summary || '请核对下面的修改。'}</p>
            {result.matches.length > 0 && (
              <>
                <strong>岗位要求与经历</strong>
                {result.matches.map((m, i) => (
                  <div className="cvPair" key={i}>
                    <b>{m.term}</b>
                    <p>{m.source || '尚未找到证据，待确认'}</p>
                    <small>{m.note}</small>
                  </div>
                ))}
              </>
            )}
            {!!result.blocked && (
              <p className="cvWarn">已拦下 {result.blocked} 条可能改变事实、数字或职责的建议。</p>
            )}
            <strong>逐条核对 · {result.edits.length} 处建议</strong>
            {!result.edits.length && <p>没有可直接替换的内容。可以补充真实细节，或返回选择其他经历。</p>}
            {result.edits.map((e) => (
              <label className="cvPair" key={e.id}>
                <small>原文</small>
                <p>{e.before}</p>
                <small>建议改为</small>
                <p className="cvAfter">{e.text}</p>
                {e.why !== result.summary && <p className="cvNote">{e.why}</p>}
                <span className="row">
                  <input
                    type="checkbox"
                    checked={accepted.includes(e.id)}
                    onChange={(ev) =>
                      tick(ev.target.checked ? [...accepted, e.id] : accepted.filter((i) => i !== e.id))
                    }
                  />
                  已核实，采纳此条
                </span>
              </label>
            ))}
            {!!result.questions.length && (
              <div className="cvPrivacy">
                <strong>还可以补充</strong>
                {result.questions.map((q, i) => (
                  <p key={i}>{q}</p>
                ))}
              </div>
            )}
          </div>
          <div className="cvFoot">
            <p className="cvNote">
              {branch ? '采纳后生成独立岗位草稿，保留当前版本。' : '只替换勾选的原句，保存前可撤销。'}
            </p>
            <div className="row between">
              <Button onClick={() => show(undefined)}>重新选择</Button>
              <Button variant="default" disabled={!accepted.length} onClick={accept}>
                <Check />
                {branch ? '生成岗位版' : '应用修改'}（{accepted.length}）
              </Button>
            </div>
          </div>
        </>
      )}
    </Sheet>
  )
}

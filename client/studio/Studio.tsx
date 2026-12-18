import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  BookOpenCheck,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  FilePlus2,
  FileText,
  FolderOpen,
  Import,
  Layers3,
  Leaf,
  LoaderCircle,
  Plus,
  Save,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
  Download,
  BriefcaseBusiness,
} from 'lucide-react'
import { Button, IconButton, Sheet } from '../ui'
import { space, local, storage } from '../account'
import { analyze } from '../skillPlan'
import { useApp } from '../store'
import { checkResume, themes, type Resume, type SavedResume } from '../../shared/resume'
import {
  blank,
  copyOf,
  emptyDoc,
  erase,
  jobJD,
  keepDrafts,
  listBooks,
  loadDrafts,
  materials,
  ordered,
  persist,
} from './book'
import { ImportSheet, ExportSheet } from './Files'
import ReviewSheet from './Review'
import './studio.css'

type Layer = 'upload' | 'versions' | 'review' | 'preview' | 'sources' | 'sync' | null
const placeholders = [
  '用两三句话说明擅长的方向和可核实的成果',
  '公司、岗位与任职时间\n写下做过的事，以及带来的变化',
  '项目名称、你的贡献和可展示的结果',
  '学校、专业、学历与就读时间',
  '列出实际使用过的技能和工具',
]
function AutoArea({
  value,
  set,
  label,
  hint,
  max = 24000,
}: {
  value: string
  set: (s: string) => void
  label: string
  hint: string
  max?: number
}) {
  const el = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const node = el.current!
    const grow = () => {
      node.style.height = 'auto'
      node.style.height = node.scrollHeight + 2 + 'px'
    }
    grow()
    let width = node.clientWidth
    const watch = new ResizeObserver(() => {
      if (node.clientWidth !== width) {
        width = node.clientWidth
        grow()
      }
    })
    watch.observe(node)
    return () => watch.disconnect()
  }, [value])
  return (
    <textarea
      rows={1}
      ref={el}
      aria-label={label}
      placeholder={hint}
      value={value}
      maxLength={max}
      onChange={(e) => set(e.target.value)}
    />
  )
}
const activeKey = () => storage('studio-active')
type Target = { jobId?: string; materialId?: string }
export default function Studio() {
  const [all, set] = useState<SavedResume[]>()
  const [failed, fail] = useState(false)
  const [retry, reload] = useState(0)
  const [target] = useState<Target>(() => history.state?.studio || {})
  useEffect(() => {
    let gone = false
    fail(false)
    void listBooks()
      .then((r) => {
        if (!gone) set(r)
      })
      .catch(() => {
        if (!gone) fail(true)
      })
    if (history.state?.studio) history.replaceState(null, '', location.href)
    return () => {
      gone = true
    }
  }, [retry])
  if (!all)
    return failed ? (
      <div className="cvWarn">
        未能读取简历，已保留本地草稿。<Button onClick={() => reload(retry + 1)}>重试</Button>
      </div>
    ) : (
      <div role="status" className="row">
        <LoaderCircle className="animate-spin" />
        正在读取简历…
      </div>
    )
  return <Workspace initial={all} target={target} />
}
function Workspace({ initial, target }: { initial: SavedResume[]; target: Target }) {
  const { data, notify, go, save } = useApp()
  const [saved, setSaved] = useState(initial)
  const [drafts, setDrafts] = useState(loadDrafts)
  const books: Resume[] = [...drafts, ...saved.filter((s) => !drafts.some((d) => d.id === s.id))]
  const [doc, setDoc] = useState<Resume>(
    () =>
      (target.jobId ? books.find((v) => v.jobId === target.jobId) : undefined) ||
      books.find((v) => v.id === local.getItem(activeKey()) && (!target.jobId || !v.jobId)) ||
      books.find((v) => !v.jobId) ||
      books[0] ||
      blank(),
  )
  const [prior, undo] = useState<Resume>()
  const [layer, open] = useState<Layer>(target.materialId ? 'sources' : null)
  const [saving, wait] = useState(false),
    [error, fail] = useState('')
  const [removeId, ask] = useState('')
  const [jobId, pick] = useState(target.jobId || doc.jobId)
  const job = data.jobs.find((j) => j.id === jobId)
  const [jd, type] = useState(target.jobId && target.jobId !== doc.jobId ? jobJD(job) : doc.jd || jobJD(job))
  const [filter, search] = useState('')
  const sources = useMemo(() => materials(data.tasks, data.wins), [data.tasks, data.wins])
  const [chosen, select] = useState<string[]>(target.materialId ? [target.materialId] : [])
  const [destination, to] = useState(-1)
  const changed = drafts.some((d) => d.id === doc.id)
  const empty = emptyDoc(doc)
  const branch = !!jd.trim() && (!doc.jd || jobId !== doc.jobId || jd.trim() !== doc.jd)
  const terms = useMemo(() => {
    if (!jd.trim()) return []
    const body = doc.parts
      .map((p) => p.body)
      .join('\n')
      .toLowerCase()
    return analyze(jd)
      .filter((t) => t.skill.length <= 14 && jd.includes(t.skill))
      .slice(0, 7)
      .map(({ skill }) => ({ skill, hit: body.includes(skill.toLowerCase()) }))
  }, [jd, doc.parts])
  const associated = data.jobs.find((j) => j.id === doc.jobId)
  const side = useRef<HTMLElement>(null)
  const current = saved.find((v) => v.id === doc.id)
  const linked = books.filter((v) => v.jobId && v.jobId === jobId)
  useEffect(() => {
    try {
      local.setItem(activeKey(), doc.id)
    } catch {
      /* optional preference */
    }
  }, [doc.id])
  function store(next: Resume[]) {
    setDrafts(next)
    try {
      keepDrafts(next)
    } catch {
      fail('浏览器无法暂存草稿，请手动保存版本或导出。')
    }
  }
  function change(next: Resume, remember = false) {
    if (remember) undo(doc)
    else undo(undefined)
    setDoc(next)
    store([next, ...drafts.filter((v) => v.id !== next.id)])
  }
  function patch(v: Partial<Resume>) {
    change({ ...doc, ...v })
  }
  function part(i: number, p: Partial<Resume['parts'][0]>) {
    patch({ parts: doc.parts.map((a, n) => (n === i ? { ...a, ...p } : a)) })
  }
  function move(i: number, k: number) {
    const parts = doc.parts.slice()
    parts.splice(k, 0, ...parts.splice(i, 1))
    change({ ...doc, parts }, true)
  }
  function close() {
    open(null)
    ask('')
  }
  function load(v: Resume, newDraft = false, retainTarget = false) {
    if (newDraft) change(v)
    else setDoc(v)
    if (!retainTarget) {
      pick(v.jobId)
      type(v.jd)
    }
    fail('')
    undo(undefined)
    close()
    to(-1)
    window.scrollTo({ top: 0 })
  }
  function switchJob(id: string) {
    pick(id)
    type(jobJD(data.jobs.find((j) => j.id === id)))
  }
  function tailored(v: Resume) {
    const name = job ? job.company + ' · ' + job.role : jd.trim().split('\n')[0].slice(0, 25) + ' · 定制版'
    let title = name.slice(0, 87),
      n = 2
    while (books.some((d) => d.title === title)) title = name.slice(0, 87) + ' v' + n++
    const next = copyOf(ordered(v, jd.trim()), title, job?.id || '', jd.trim())
    load(next, true)
    notify('已生成岗位草稿，原版已保留。请核对板块顺序和内容。')
  }
  function newCopy() {
    const v = copyOf(doc, doc.title.slice(0, 90) + ' · 副本')
    load(v, true)
    notify('已另存为独立草稿')
  }
  async function commit() {
    const next = { ...doc, title: doc.title.trim() }
    const issue = checkResume(next)
    if (issue) {
      fail(issue)
      return
    }
    wait(true)
    fail('')
    try {
      const result = await persist(next)
      setSaved([result, ...saved.filter((v) => v.id !== result.id)])
      store(drafts.filter((v) => v.id !== result.id))
      setDoc(result)
      undo(undefined)
      notify(space === 'demo' ? '已保存到本次体验，刷新后恢复示例' : '简历已保存到个人空间')
    } catch (e) {
      fail((e as Error).message || '保存失败，请重试。')
    } finally {
      wait(false)
    }
  }
  async function remove(v: Resume) {
    wait(true)
    try {
      if (v.version) await erase(v)
      const next = books.filter((i) => i.id !== v.id)
      setSaved(saved.filter((i) => i.id !== v.id))
      store(drafts.filter((d) => d.id !== v.id))
      if (v.id === doc.id) load(next[0] || blank())
      ask('')
      notify('已删除这个版本')
    } catch (e) {
      fail((e as Error).message)
      close()
    } finally {
      wait(false)
    }
  }
  function insert() {
    const picked = sources.filter((r) => chosen.includes(r.id))
    if (!picked.length) return
    const text = picked
      .map((r) => [r.title + '  ·  ' + r.day, r.body].filter(Boolean).join('\n'))
      .join('\n\n')
    const parts = doc.parts.slice()
    if (destination === -1) parts.push({ heading: '项目与学习成果', body: text })
    else
      parts[destination] = {
        ...parts[destination],
        body: [parts[destination].body, text].filter(Boolean).join('\n\n'),
      }
    if (parts.length > 40 || parts.reduce((n, p) => n + p.body.length, 0) > 24000) {
      notify('内容过长，请减少选择或精简现有正文')
      return
    }
    change({ ...doc, parts }, true)
    select([])
    close()
    notify('已插入选中的成果，可以继续编辑')
    setTimeout(
      () =>
        document
          .querySelectorAll('.cvPart')
          [destination < 0 ? parts.length - 1 : destination]?.scrollIntoView({ block: 'center' }),
      80,
    )
  }
  async function sync() {
    if (!associated) return
    wait(true)
    try {
      await save('job', { ...associated, resume: doc.title }, '已更新岗位的投递简历名称')
      close()
    } catch (e) {
      fail((e as Error).message)
      close()
    } finally {
      wait(false)
    }
  }
  const title = doc.title.trim() || '未命名简历'
  const latest = books.find((v) => v.id === doc.parent)
  const shortList = sources.filter((s) =>
    [s.title, s.body, s.category].join(' ').toLowerCase().includes(filter.trim().toLowerCase()),
  )
  const validDoc = !empty && !!doc.parts.some((p) => p.body.trim())
  const auto = () => side.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  return (
    <div className="studio" inert={saving}>
      <div className="cvTop">
        <div className="cvRow">
          <Button className="cvFiles" onClick={() => open('versions')}>
            <FolderOpen />
            我的简历 <span>{books.length}</span>
            <ChevronDown />
          </Button>
          <Button variant="ghost" onClick={() => load(blank(), true, true)}>
            <FilePlus2 />
            新建
          </Button>
          <Button variant="ghost" onClick={() => open('upload')}>
            <Upload />
            导入简历
          </Button>
        </div>
        <div className="cvRow">
          <Button onClick={() => open('preview')} disabled={!validDoc}>
            <Download />
            预览与导出
          </Button>
          <Button variant="default" busy={saving} onClick={commit} disabled={!changed || empty}>
            <Save />
            保存版本
          </Button>
        </div>
      </div>
      {error && (
        <div className="cvWarn" role="alert">
          {error}{' '}
          <button className="textBtn" onClick={newCopy}>
            另存副本
          </button>
        </div>
      )}
      <div className="cvMobile">
        <Button onClick={auto}>
          <Sparkles />
          {job ? '定制 · ' + job.role : 'AI 优化与岗位定制'}
        </Button>
        <Button onClick={() => open('sources')}>
          <Leaf />
          成长素材
        </Button>
      </div>
      <div className="cvLayout">
        <div className="cvLeft">
          <div className="cvInfo">
            <div>
              <input
                aria-label="简历版本名"
                title="点击修改版本名"
                value={doc.title}
                maxLength={100}
                placeholder="简历版本名"
                onChange={(e) => patch({ title: e.target.value })}
              />
              <small>
                {doc.jd ? '岗位版' : doc.parent ? '副本' : '母版'}
                {latest ? ' · 来自 ' + latest.title : ''}　·　
                {changed ? '草稿，待保存' : current ? '已保存' : '新建'}
                {space === 'demo' ? ' · 体验空间刷新重置' : ''}
              </small>
            </div>
            <div className="cvRow">
              {prior && (
                <IconButton
                  label="撤销最近一次操作"
                  onClick={() => {
                    change(prior)
                    undo(undefined)
                  }}
                >
                  <Undo2 />
                </IconButton>
              )}
              <IconButton label="另存副本" onClick={newCopy}>
                <Copy />
              </IconButton>
              <div className="cvThemes" aria-label="简历配色">
                {themes.map((t, i) => (
                  <button
                    key={t.name}
                    title={t.name}
                    aria-label={t.name + '版式'}
                    aria-pressed={doc.theme === i}
                    style={{ background: t.color }}
                    onClick={() => patch({ theme: i })}
                  >
                    {doc.theme === i && <Check />}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <fieldset
            disabled={saving}
            className={'cvPaper cvStyle' + doc.theme}
            style={{ '--accent': themes[doc.theme].color } as React.CSSProperties}
          >
            <input
              className="cvPerson"
              aria-label="姓名"
              value={doc.person}
              placeholder="你的姓名"
              maxLength={150}
              onChange={(e) => patch({ person: e.target.value })}
            />
            <div className="cvContact">
              <AutoArea
                label="联系信息"
                hint="求职方向  /  城市  /  手机  /  邮箱"
                value={doc.contact}
                max={1200}
                set={(contact) => patch({ contact })}
              />
            </div>
            {doc.parts.map((p, i) => (
              <div className="cvPart" key={i}>
                <div className="cvPartHead">
                  <input
                    aria-label={'板块 ' + (i + 1) + ' 标题'}
                    maxLength={80}
                    value={p.heading}
                    placeholder="板块标题"
                    onChange={(e) => part(i, { heading: e.target.value })}
                  />
                  <div className="cvTools">
                    <IconButton label={'上移板块 ' + (i + 1)} disabled={!i} onClick={() => move(i, i - 1)}>
                      <ArrowUp />
                    </IconButton>
                    <IconButton
                      label={'下移板块 ' + (i + 1)}
                      disabled={i === doc.parts.length - 1}
                      onClick={() => move(i, i + 1)}
                    >
                      <ArrowDown />
                    </IconButton>
                    <IconButton
                      label={'移除板块 ' + (i + 1)}
                      onClick={() => change({ ...doc, parts: doc.parts.filter((_, n) => n !== i) }, true)}
                    >
                      <Trash2 />
                    </IconButton>
                  </div>
                </div>
                <AutoArea
                  value={p.body}
                  label={(p.heading || '板块 ' + (i + 1)) + '正文'}
                  hint={
                    placeholders[
                      ['个人优势', '工作经历', '项目经历', '教育经历', '专业技能'].indexOf(p.heading)
                    ] || '在这里写下真实经历…'
                  }
                  set={(body) => part(i, { body })}
                />
              </div>
            ))}
            <button
              className="cvAdd"
              disabled={doc.parts.length >= 40}
              onClick={() => {
                patch({ parts: [...doc.parts, { heading: '', body: '' }] })
                requestAnimationFrame(() =>
                  document.querySelector<HTMLInputElement>('.cvPart:last-of-type input')?.focus(),
                )
              }}
            >
              <Plus />
              添加板块
            </button>
          </fieldset>
        </div>
        <aside ref={side} className="cvSide">
          <section className="cvCard">
            <div className="cvHeading">
              <Sparkles />
              <h2>简历助手</h2>
            </div>
            <p className="cvNote">点击简历文字直接编辑，或导入已有文件。</p>
            <label className="cvField">
              目标岗位
              <select
                aria-label="从求职管理中心选择岗位"
                value={jobId}
                onChange={(e) => switchJob(e.target.value)}
              >
                <option value="">通用简历 / 自行粘贴 JD</option>
                {jobId && !job && <option value={jobId}>原岗位已移除</option>}
                {data.jobs.map((j) => (
                  <option value={j.id} key={j.id}>
                    {j.company} · {j.role}
                  </option>
                ))}
              </select>
            </label>
            <textarea
              rows={5}
              aria-label="岗位描述 JD"
              maxLength={9000}
              placeholder="粘贴岗位 JD，可按岗位定制。留空时只优化表达。"
              value={jd}
              onChange={(e) => type(e.target.value)}
            />
            {!!terms.length && (
              <div className="cvKeywords">
                <small>JD 关键词 · 仅核对原文</small>
                <div>
                  {terms.map((t) => (
                    <span
                      className={t.hit ? 'hit' : ''}
                      key={t.skill}
                      title={t.hit ? '简历中出现过' : '暂未提及'}
                    >
                      {t.hit && <Check />}
                      {t.skill}
                    </span>
                  ))}
                </div>
                <small>勾选表示正文提及，未提及的请按实际经历补充。</small>
              </div>
            )}
            <Button variant="default" disabled={!validDoc || saving} onClick={() => open('review')}>
              <Sparkles />
              {jd.trim() ? '按岗位 AI 优化' : 'AI 优化'}
            </Button>
            {jd.trim() && (
              <Button disabled={!validDoc || saving} onClick={() => tailored(doc)}>
                <Layers3 />
                生成岗位版
              </Button>
            )}
            <p className="cvNote">
              {!validDoc
                ? '请先导入简历，或在正文填写经历。'
                : jd.trim()
                  ? '生成岗位版会按 JD 调整板块顺序，保留原版。AI 可进一步逐句修改。'
                  : '发送前可核对内容，逐条选择是否采纳。'}
            </p>
            {linked.length > 0 && (
              <button className="textBtn" onClick={() => open('versions')}>
                查看此岗位的 {linked.length} 个版本 <ChevronRight />
              </button>
            )}
            {associated && doc.jobId === jobId && (
              <Button
                disabled={saving || changed || !doc.version || associated.resume === doc.title}
                onClick={() => open('sync')}
              >
                <BriefcaseBusiness />
                {associated.resume === doc.title
                  ? '已标记为投递简历'
                  : changed
                    ? '保存后可关联投递'
                    : '设为投递简历'}
              </Button>
            )}
          </section>
          <button className="cvCard cvSourceBtn" onClick={() => open('sources')}>
            <span className="cvHeading">
              <Leaf />
              <strong>从成长轨迹选取</strong>
              <ChevronRight />
            </span>
            <span className="cvNote">
              {sources.length
                ? sources.length + ' 条项目、学习和成就记录可选'
                : '把项目成果和学习报告写进简历'}
            </span>
          </button>
          <div className="cvSideLinks">
            <button onClick={() => go(6)}>
              <BriefcaseBusiness />
              求职管理中心
            </button>
            <button onClick={() => go(2)}>
              <BookOpenCheck />
              成长轨迹
            </button>
          </div>
        </aside>
      </div>

      {layer === 'upload' && (
        <ImportSheet
          close={close}
          load={(v) => {
            load(v, true, true)
            notify('已提取正文，请核对排版、数字和联系方式')
          }}
        />
      )}
      {layer === 'preview' && <ExportSheet v={doc} close={close} />}
      {layer === 'review' && (
        <ReviewSheet
          v={doc}
          jd={jd.trim()}
          branch={branch}
          close={close}
          apply={(v) => {
            if (branch) tailored(v)
            else {
              change(v, true)
              close()
              notify('已应用勾选的建议，请检查并保存')
            }
          }}
        />
      )}
      {layer === 'sync' && associated && (
        <Sheet title="设为投递简历" close={close}>
          <div className="panelContent">
            <p>
              {associated.company} · {associated.role}
            </p>
            <p>
              将岗位中的简历版本从「{associated.resume || '未填写'}」更新为「{title}
              」。只记录版本名，不修改求职阶段，不向企业投递。
            </p>
            <Button variant="default" busy={saving} onClick={sync}>
              确认更新
            </Button>
          </div>
        </Sheet>
      )}
      {layer === 'versions' && (
        <Sheet title="我的简历" close={close} cls="cvPanel">
          <div className="panelContent">
            <p className="cvNote">
              {space === 'demo'
                ? '体验空间只在本页保留，刷新后恢复示例。'
                : '草稿暂存在当前浏览器。保存版本后可在其他设备登录查看。原始文件不会上传。'}
            </p>
            <div className="row wrap">
              <Button onClick={() => load(blank(), true, true)}>
                <Plus />
                新建简历
              </Button>
              <Button onClick={newCopy}>
                <Copy />
                另存副本
              </Button>
            </div>
            {books.length === 0 && <p>还没有简历，导入已有文件或开始填写吧。</p>}
            {[...linked, ...books.filter((v) => !linked.includes(v))].map((v) => {
              const pending = drafts.some((d) => d.id === v.id),
                record = saved.find((s) => s.id === v.id)
              return (
                <div key={v.id} className={'cvBook' + (doc.id === v.id ? ' active' : '')}>
                  <div className="row">
                    <button className="cvOpen" onClick={() => load(v)}>
                      <FileText />
                      <span>
                        <b>{v.title || '未命名简历'}</b>
                        <small>
                          {linked.includes(v) ? '当前岗位' : v.jd ? '岗位版' : v.parent ? '副本' : '母版'} ·{' '}
                          {pending
                            ? '草稿'
                            : record
                              ? new Date(record.updated).toLocaleString('zh-CN')
                              : '新建'}
                        </small>
                      </span>
                    </button>
                    <IconButton label={'删除 ' + v.title} onClick={() => ask(v.id)}>
                      <Trash2 />
                    </IconButton>
                  </div>
                  {pending && record && (
                    <button
                      className="textBtn"
                      onClick={() => {
                        store(drafts.filter((d) => d.id !== v.id))
                        load(record)
                      }}
                    >
                      放弃草稿，恢复已保存内容
                    </button>
                  )}
                  {removeId === v.id && (
                    <div>
                      <p>永久删除这个版本和草稿？已记入求职卡片的版本名会保留。</p>
                      <div className="row">
                        <Button size="sm" onClick={() => ask('')}>
                          取消
                        </Button>
                        <Button variant="danger" size="sm" busy={saving} onClick={() => remove(v)}>
                          确认删除
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </Sheet>
      )}
      {layer === 'sources' && (
        <Sheet title="从成长轨迹选取" close={close} cls="cvPanel">
          <div className="panelContent">
            <p className="cvNote">
              只将已勾选的记录插入「{title}」。请核对交付内容，练习经历应明确标注为练习。
            </p>
            <input
              type="search"
              value={filter}
              onChange={(e) => search(e.target.value)}
              aria-label="搜索成长素材"
              placeholder="搜索项目、学习或成就"
            />
            {!shortList.length && (
              <p>
                {sources.length ? '没有符合条件的记录。' : '完成项目、提交学习报告或记录成就后，来这里选取。'}
              </p>
            )}
            <div className="cvChoices">
              {shortList.map((s) => (
                <label key={s.id}>
                  <input
                    type="checkbox"
                    checked={chosen.includes(s.id)}
                    onChange={(e) =>
                      select(e.target.checked ? [...chosen, s.id] : chosen.filter((id) => id !== s.id))
                    }
                  />
                  <span>
                    <small>
                      {s.day}　{s.category}
                    </small>
                    <strong>{s.title}</strong>
                    {s.body}
                  </span>
                </label>
              ))}
            </div>
          </div>
          <div className="cvFoot">
            <label className="cvField">
              插入到
              <select value={destination} onChange={(e) => to(Number(e.target.value))}>
                <option value="-1">新增「项目与学习成果」板块</option>
                {doc.parts.map((p, i) => (
                  <option value={i} key={i}>
                    {p.heading || '未命名板块'}
                  </option>
                ))}
              </select>
            </label>
            <Button disabled={!sources.some((s) => chosen.includes(s.id))} onClick={insert} variant="default">
              <Import />
              插入简历（{sources.filter((s) => chosen.includes(s.id)).length}）
            </Button>
          </div>
        </Sheet>
      )}
    </div>
  )
}

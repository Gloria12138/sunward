import { useState } from 'react'
import {
  BriefcaseBusiness,
  CalendarClock,
  Plus,
  ArrowUpRight,
  Columns3,
  Route,
  FilePenLine,
  List,
  Search,
  ChevronRight,
} from 'lucide-react'
import { useApp } from './store'
import { Empty, Button, Field } from './ui'
import { Frame } from './Editors'
import { DeleteRecord } from './Keepsakes'
import { JobImport } from './JobImport'
import { importDraft } from '../shared/jobAI'
import { interviewList, newRound, upcomingRounds, normalizeJob, jobIssue } from '../shared/jobs'
import { type Job, type JobDraft, type Interview, rounds, stages } from '../shared/life'
import { activeTasks, empty, columns } from '../shared/domain'
import { recorded } from '../shared/growth'
function fresh(): JobDraft {
  return {
    id: crypto.randomUUID(),
    version: 0,
    company: '',
    role: '',
    stage: 0,
    salary: '',
    place: '',
    resume: '',
    link: '',
    contact: '',
    applied: '',
    follow: '',
    interview: '',
    time: '',
    details: '',
    review: '',
    next: '',
  }
}
function changeStage(j: JobDraft, stage: number, today: string) {
  const earlier = interviewList(j).some((r) => r.day && r.day < today)
  return { ...j, stage, applied: !j.applied && !earlier && (stage === 1 || stage === 2) ? today : j.applied }
}

function InterviewEditor({ j, change }: { j: JobDraft; change: (value: JobDraft) => void }) {
  const { data } = useApp()
  const list = interviewList(j)
  const [index, choose] = useState(() => upcomingRounds(j, data.today)[0]?.round ?? list.at(-1)?.round ?? 0)
  const current = list.find((r) => r.round === index)
  const slot = current ?? newRound(index)
  const other = list.filter((r) => r.round !== index)
  function patch(p: Partial<Interview>) {
    change({ ...j, interviews: [...other, { ...slot, ...p }] })
  }
  return (
    <section className="roundEditor">
      <div className="row between">
        <strong className="row">
          <CalendarClock />
          面试安排
        </strong>
        <small>北京时间</small>
      </div>
      <div className="roundTabs">
        {rounds.map((label, i) => {
          const item = list.find((r) => r.round === i)
          return (
            <button
              type="button"
              key={i}
              aria-label={label}
              aria-pressed={index === i}
              onClick={() => choose(i)}
            >
              {label}
              <small>{item?.day.slice(5).replace('-', '/') || (item ? '待定' : '＋')}</small>
            </button>
          )
        })}
      </div>
      <div className="two">
        <Field label="面试日期">
          <input
            type="date"
            min={j.applied || '2000-01-01'}
            max="2099-12-31"
            value={slot.day}
            onChange={(e) => patch({ day: e.target.value })}
          />
        </Field>
        <Field label="面试时间">
          <input type="time" value={slot.time} onChange={(e) => patch({ time: e.target.value })} />
        </Field>
      </div>
      <div className="two">
        <Field label="面试方式或地点">
          <input
            maxLength={120}
            value={slot.place}
            placeholder="视频会议或公司地址"
            onChange={(e) => patch({ place: e.target.value })}
          />
        </Field>
        <Field label="本轮进展">
          <select
            value={slot.result}
            onChange={(e) => patch({ result: e.target.value as Interview['result'] })}
          >
            {['待面试', '待反馈', '通过', '未通过', '已取消'].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="本轮笔记">
        <textarea
          rows={2}
          maxLength={1000}
          value={slot.note}
          placeholder="面试官、问题、回答和反馈…"
          onChange={(e) => patch({ note: e.target.value })}
        />
      </Field>
      {current ? (
        <button
          className="textBtn clearRound"
          type="button"
          onClick={() => change({ ...j, interviews: other })}
        >
          移除本轮安排
        </button>
      ) : (
        <small>填写任意一项即可添加本轮。可切换轮次，最后统一保存。</small>
      )}
    </section>
  )
}

export function JobEditor({
  item,
  schedule,
  importing,
}: {
  item?: Job
  schedule?: boolean
  importing?: boolean
}) {
  const { save, data, edit } = useApp()
  const [j, set] = useState<JobDraft>(() => item || fresh())
  const [reading, read] = useState(!!importing)
  const [parsed, mark] = useState(false)
  const fields = (
    key: Exclude<keyof JobDraft, 'interviews'>,
    label: string,
    placeholder = '',
    type = 'text',
    required = false,
  ) => (
    <Field label={label}>
      <input
        type={type}
        required={required}
        value={j[key] ?? ''}
        maxLength={key === 'link' ? 1500 : key === 'skills' || key === 'benefits' ? 500 : 120}
        placeholder={placeholder}
        {...(type === 'date'
          ? { min: '2000-01-01', max: key === 'applied' ? data.today : '2099-12-31' }
          : {})}
        onChange={(e) => set({ ...j, [key]: e.target.value })}
      />
    </Field>
  )
  const memo = (key: 'details' | 'description' | 'review', label: string, placeholder = '') => (
    <Field label={label}>
      <textarea
        rows={3}
        value={j[key] || ''}
        maxLength={4000}
        placeholder={placeholder}
        onChange={(e) => set({ ...j, [key]: e.target.value })}
      />
    </Field>
  )
  const related = data.tasks.filter((t) => t.jobId === j.id && recorded(t))
  if (reading)
    return (
      <JobImport
        accept={(info) => {
          set(importDraft(j, info))
          mark(true)
          read(false)
        }}
      />
    )
  const duplicate =
    !item &&
    j.company.trim() &&
    j.role.trim() &&
    data.jobs.some((x) => x.company === j.company.trim() && x.role === j.role.trim())
  const showRounds = schedule || j.stage === 2 || interviewList(j).length > 0
  return (
    <Frame
      title={item ? '岗位详情' : parsed ? '核对识别结果' : '新增岗位'}
      guard={item ? j !== item : parsed || Object.entries(j).some(([k, v]) => k !== 'id' && !!v)}
      label="保存岗位"
      extra={item && <DeleteRecord kind="job" item={item} />}
      submit={async () => {
        const issue = jobIssue(j, data.today)
        if (issue) throw Error(issue)
        return save('job', normalizeJob(j, data.today), item ? '岗位已更新' : '岗位已加入求职看板')
      }}
    >
      {parsed && (
        <div className="softHint">已填入识别到的内容。请核对公司、岗位、薪资与日期，补齐缺失信息后保存。</div>
      )}
      {duplicate && <small className="warning">已记录过相同公司和岗位，请确认是否需要再次添加。</small>}
      <div className="two">
        {fields('company', '公司名称', '公司或团队', 'text', true)}
        {fields('role', '岗位名称', '想申请的岗位', 'text', true)}
      </div>
      <div className="two">
        <Field label="求职阶段">
          <select value={j.stage} onChange={(e) => set(changeStage(j, +e.target.value, data.today))}>
            {stages.map((s, i) => (
              <option value={i} key={i}>
                {s}
              </option>
            ))}
          </select>
        </Field>
        {fields('applied', '投递日期', '', 'date')}
      </div>
      {showRounds ? (
        <InterviewEditor j={j} change={set} />
      ) : (
        <button type="button" className="textBtn" onClick={() => set(changeStage(j, 2, data.today))}>
          <Plus />
          安排面试
        </button>
      )}
      <div className="two">
        {fields('place', '工作地点', '城市 / 区县')}
        {fields('salary', '薪资范围', '如 18–25K·14薪')}
      </div>
      <div className="two">
        {fields('experience', '经验要求', '3–5 年')}
        {fields('education', '学历要求', '本科')}
      </div>
      <div className="two">
        {fields('source', '招聘平台', 'BOSS直聘')}
        {fields('jobType', '职位类型', '全职 / 实习')}
      </div>
      {fields('skills', '技能标签', '例如，用户研究、SQL')}
      {memo('description', '职位描述')}
      {memo('details', '岗位要求')}
      <details className="jobMore" open={parsed || undefined}>
        <summary>公司信息、福利与联系方式</summary>
        <div>
          <div className="two">
            {fields('industry', '公司行业')}
            {fields('scale', '公司规模')}
          </div>
          {fields('funding', '融资阶段')}
          {fields('benefits', '福利待遇')}
          {fields('address', '工作地址')}
          <div className="two">
            {fields('contact', '联系人及联系方式')}
            {fields('recruiter', '招聘者职务')}
          </div>
        </div>
      </details>
      {fields('link', '招聘链接', 'https://', 'url')}
      {j.link && /^https?:\/\/[^\s]+$/i.test(j.link) && (
        <a className="textBtn" href={j.link} target="_blank" rel="noreferrer">
          打开招聘页面
          <ArrowUpRight />
        </a>
      )}
      <strong>复盘与跟进</strong>
      {fields('resume', '简历版本')}
      {memo('review', '面试记录与复盘', '整体感受和还想补充的地方…')}
      {fields('next', '下一步', '比如，补充作品集并发给面试官')}
      {fields('follow', '跟进日期', '', 'date')}
      {!!item?.history.length && (
        <div className="stageHistory">
          <strong>进度记录</strong>
          {item.history.map((h, i) => (
            <div key={i} className="row">
              <small>{h.day}</small>
              {stages[h.stage]}
            </div>
          ))}
        </div>
      )}
      {!!related.length && (
        <>
          <strong>已关联的任务</strong>
          {related.map((t) => (
            <button className="textBtn" type="button" key={t.id} onClick={() => edit(t)}>
              {t.name} · {columns[t.status]}
              <ChevronRight />
            </button>
          ))}
        </>
      )}
    </Frame>
  )
}

function JobTimeline({ item }: { item: Job }) {
  const { setSheet } = useApp()
  const rows = interviewList(item)
  const created = item.history[0]?.day
  return (
    <div className="jobEvents">
      {item.applied ? (
        <small>
          投递 <time>{item.applied}</time>
        </small>
      ) : (
        <small>
          {created ? '收录 ' + created + ' · ' : ''}
          {item.stage === 0 ? '待投递' : '投递日期待补'}
        </small>
      )}
      {(rows.length > 0 || item.stage === 2) && (
        <button
          className="jobSchedule"
          aria-label={'编辑面试安排 ' + item.company}
          onClick={() => setSheet({ type: 'job', item, schedule: true })}
        >
          {(rows.length ? rows : [newRound(0)]).map((r) => (
            <span key={r.round} className={r.result === '待面试' ? 'waiting' : ''}>
              <b>{rounds[r.round]}</b>
              <span>
                <time>
                  {r.day || '时间待定'}
                  {r.day ? ' ' + (r.time || '时刻待定') : ''}
                </time>
                {r.result !== '待面试' && <small>{r.result}</small>}
              </span>
            </span>
          ))}
          {item.stage === 2 && (
            <span className="row editRound">
              <CalendarClock />
              编辑面试安排
            </span>
          )}
        </button>
      )}
      {item.stage >= 3 && item.history.length > 0 && (
        <small>
          {stages[item.stage]} · <time>{item.history.at(-1)?.day}</time>
        </small>
      )}
      {item.follow && <small>跟进 {item.follow}</small>}
      {item.next && <p>{item.next}</p>}
    </div>
  )
}

export function Jobs() {
  const { data, save, attempt, setSheet, edit, openSkillMap, openStudio } = useApp()
  const [q, search] = useState(''),
    [mode, switchMode] = useState<'board' | 'list'>('board')
  const [drag, setDrag] = useState(''),
    [over, hover] = useState(-1),
    [filter, select] = useState(-1)
  const jobs = data.jobs.filter((j) =>
    [j.company, j.role, j.place, j.source, j.skills, j.contact, j.industry]
      .join(' ')
      .toLowerCase()
      .includes(q.trim().toLowerCase()),
  )
  const jobTasks = activeTasks(data).filter((t) => t.category === 0 && t.follow && recorded(t))
  function stage(j: Job, k: number) {
    if (k !== j.stage) attempt(save('job', changeStage(j, k, data.today), '已移至「' + stages[k] + '」'))
  }
  function follow(j: Job) {
    const goal = data.goals.find((g) => !g.archived && g.category === 0)
    const upcoming = j.stage < 4 ? upcomingRounds(j, data.today)[0] : undefined
    const interview =
      upcoming && (!j.follow || j.follow < data.today || upcoming.day <= j.follow) ? upcoming : undefined
    const day = interview?.day || j.follow || data.today
    const name = (
      interview
        ? rounds[interview.round] + (interview.round === 3 ? '' : '面试') + ' · ' + j.company + ' ' + j.role
        : j.next || (j.stage === 0 ? '投递' : '跟进') + ' · ' + j.company + ' ' + j.role
    ).slice(0, 120)
    setSheet({
      type: 'create',
      initial: {
        ...empty(day < data.today ? data.today : day, 0, goal?.id || ''),
        name,
        time: interview?.time || '',
      },
      status: 0,
      jobId: j.id,
    })
  }
  const card = (item: Job) => (
    <article
      key={item.id}
      className={'jobCard st' + item.stage}
      draggable={mode === 'board'}
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', item.id)
        setDrag(item.id)
      }}
      onDragEnd={() => {
        setDrag('')
        hover(-1)
      }}
    >
      <button className="jobName" onClick={() => setSheet({ type: 'job', item })}>
        <strong>{item.company}</strong>
        <span>{item.role}</span>
        {(item.place || item.salary) && (
          <small>{[item.place, item.salary].filter(Boolean).join(' · ')}</small>
        )}
        {(item.experience || item.education || item.source) && (
          <small>{[item.experience, item.education, item.source].filter(Boolean).join(' · ')}</small>
        )}
      </button>
      <JobTimeline item={item} />
      {item.resume && <small className="jobResumeName">投递简历 · {item.resume}</small>}
      <select
        aria-label={item.company + '的求职阶段'}
        value={item.stage}
        onChange={(e) => stage(item, Number(e.target.value))}
      >
        {stages.map((s, i) => (
          <option value={i} key={i}>
            {s}
          </option>
        ))}
      </select>
      <div className="jobButtons">
        <button className="textBtn" onClick={() => follow(item)}>
          <Plus />
          创建跟进任务
        </button>
        <button
          className="textBtn"
          onClick={() => openSkillMap(item.id)}
          title={'生成' + item.company + ' · ' + item.role + '的职业技能地图'}
        >
          <Route />
          技能地图
        </button>
        <button
          className="textBtn"
          onClick={() => openStudio({ jobId: item.id })}
          title={'为' + item.company + '定制简历'}
        >
          <FilePenLine />
          定制简历
        </button>
      </div>
    </article>
  )
  return (
    <>
      <section className="lifeIntro row between wrap">
        <div>
          <h2>我的求职进度</h2>
          <p>
            {data.jobs.length} 个岗位　·　{data.jobs.filter((j) => j.stage === 2).length} 个面试中　·　
            {data.jobs.filter((j) => j.stage === 4).length} 份 Offer
          </p>
        </div>
        <div className="filterRow displaySwitch">
          <button aria-pressed={mode === 'board'} onClick={() => switchMode('board')}>
            <Columns3 />
            看板
          </button>
          <button aria-pressed={mode === 'list'} onClick={() => switchMode('list')}>
            <List />
            列表
          </button>
        </div>
      </section>
      <div className="jobTools row wrap">
        <label>
          <Search />
          <input
            type="search"
            aria-label="搜索岗位"
            placeholder="搜索公司、岗位或地点"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        {mode === 'list' ? (
          <select aria-label="筛选求职阶段" value={filter} onChange={(e) => select(+e.target.value)}>
            <option value="-1">全部阶段</option>
            {stages.map((x, i) => (
              <option key={i} value={i}>
                {x}
              </option>
            ))}
          </select>
        ) : (
          <small>左右滑动查看全部阶段。拖动卡片，或在卡片上选择阶段。</small>
        )}
      </div>
      {!data.jobs.length ? (
        <div className="blockCard noTasks">
          <span>
            <BriefcaseBusiness />
          </span>
          <h2>从一个感兴趣的岗位开始</h2>
          <p>从准备投递到收到回复，每个岗位都有自己的进度和面试笔记。</p>
          <Button onClick={() => setSheet({ type: 'job' })}>
            <Plus />
            添加第一个岗位
          </Button>
        </div>
      ) : !jobs.length ? (
        <Empty>没有匹配的岗位，试试其他关键词。</Empty>
      ) : mode === 'list' ? (
        <div className="jobList">
          {jobs.filter((j) => filter < 0 || j.stage === filter).map(card)}
          {filter >= 0 && !jobs.some((j) => j.stage === filter) && <Empty>这个阶段暂无岗位。</Empty>}
        </div>
      ) : (
        <div className="jobBoard">
          {stages.map((s, k) => {
            const list = jobs.filter((j) => j.stage === k)
            return (
              <section
                className={'jobLane st' + k + (k === over ? ' target' : '')}
                key={k}
                onDragOver={(e) => {
                  if (drag) {
                    e.preventDefault()
                    hover(k)
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault()
                  const j = jobs.find((x) => x.id === drag)
                  if (j) stage(j, k)
                  hover(-1)
                  setDrag('')
                }}
              >
                <h3 className="row">
                  {s}
                  <span className="qty">{list.length}</span>
                </h3>
                {list.map(card)}
                {!list.length && <div className="laneBlank">暂无岗位</div>}
              </section>
            )
          })}
        </div>
      )}
      {jobTasks.length > 0 && (
        <>
          <h3 className="sectionHeading">任务中的求职跟进</h3>
          {jobTasks
            .sort((a, b) => a.follow.localeCompare(b.follow))
            .map((t) => (
              <button key={t.id} className="nextRow row" onClick={() => edit(t)}>
                {t.name}
                <span className="spacer" />
                {t.follow}
                <ChevronRight />
              </button>
            ))}
        </>
      )}
    </>
  )
}

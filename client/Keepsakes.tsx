import { useState } from 'react'
import {
  Mail,
  MailOpen,
  LockKeyhole,
  Trash2,
  Star,
  Sun,
  Heart,
  Flower2,
  Sprout,
  Check,
  ArrowRight,
  PenLine,
} from 'lucide-react'
import { useApp } from './store'
import { Button, Field, Sheet, Empty, IconButton } from './ui'
import { Frame } from './Editors'
import { date, offset } from '../shared/domain'
import { type Letter, type Win } from '../shared/life'

export function DeleteRecord({
  kind,
  item,
}: {
  kind: 'win' | 'job' | 'letter'
  item: { id: string; version: number }
}) {
  const { attempt, save, setSheet, busy } = useApp()
  const [ask, confirm] = useState(false)
  const name = { win: '成就', job: '岗位', letter: '信件' }[kind]
  const close = async () => {
    if (await attempt(save('removeRecord', { kind, id: item.id, version: item.version }, name + '已删除')))
      setSheet(null)
  }
  if (!ask)
    return (
      <IconButton label={'删除' + name} onClick={() => confirm(true)}>
        <Trash2 />
      </IconButton>
    )
  return (
    <div className="row confirmRecord">
      <Button size="sm" variant="danger" disabled={busy} onClick={close}>
        确认删除{kind === 'job' ? '，保留任务' : ''}
      </Button>
      <button type="button" className="textBtn" onClick={() => confirm(false)}>
        取消
      </button>
    </div>
  )
}
const markers = [Star, Sprout, Sun, Heart, Flower2]
const markNames = ['星星', '新芽', '太阳', '爱心', '小花']
export function WinEditor({ item }: { item?: Win }) {
  const { data, save } = useApp()
  const [w, set] = useState<Win>(
    () => item ?? { id: crypto.randomUUID(), version: 0, day: data.today, title: '', body: '', color: 0 },
  )
  return (
    <Frame
      title={item ? '这件小事' : '记录微小成就'}
      guard={item ? w !== item : !!(w.title || w.body)}
      label={item ? '保存成就' : '贴到成就墙'}
      extra={item && <DeleteRecord kind="win" item={item} />}
      submit={() => save('win', w, item ? '成就已更新' : '成就已贴好，成长树也长大了一点。')}
    >
      <div className="winIcons row">
        {markers.map((Icon, i) => (
          <button
            key={i}
            type="button"
            className={'tone' + i}
            aria-label={markNames[i]}
            aria-pressed={w.color === i}
            onClick={() => set({ ...w, color: i })}
          >
            <Icon />
            {w.color === i && <Check />}
          </button>
        ))}
      </div>
      <Field label="想表扬自己什么？">
        <input
          maxLength={120}
          value={w.title}
          required
          pattern=".*\S.*"
          placeholder="比如，今天主动联系了老朋友"
          onChange={(e) => set({ ...w, title: e.target.value })}
        />
      </Field>
      <Field label="发生日期">
        <input
          type="date"
          required
          min="2000-01-01"
          max={data.today}
          value={w.day}
          onChange={(e) => set({ ...w, day: e.target.value })}
        />
      </Field>
      <Field label="当时的心情（可选）">
        <textarea
          maxLength={4000}
          rows={6}
          value={w.body}
          placeholder="是什么让你觉得，今天有一点不一样？"
          onChange={(e) => set({ ...w, body: e.target.value })}
        />
      </Field>
    </Frame>
  )
}
export function Wins() {
  const { data, setSheet, go } = useApp()
  const wins = data.wins.slice().sort((a, b) => b.day.localeCompare(a.day))
  const add = () => setSheet({ type: 'win' })
  return (
    <>
      <div className="lifeIntro row between wrap">
        <div>
          <h2>生活里的小小闪光</h2>
          <p>已收藏 {wins.length} 件小事。这里的每一条也会出现在成长轨迹里。</p>
        </div>
        <button className="textBtn" onClick={() => go(2)}>
          看我的成长树
          <ArrowRight />
        </button>
      </div>
      <div className="keepsakeGrid">
        {wins.map((item) => {
          const Icon = markers[item.color]
          return (
            <button
              key={item.id}
              className={'notePaper tone' + item.color}
              onClick={() => setSheet({ type: 'win', item })}
            >
              <div className="row between">
                <Icon />
                <small>{item.day}</small>
              </div>
              <h3>{item.title}</h3>
              <p>{item.body}</p>
            </button>
          )
        })}
        <button className="notePaper writeOne" onClick={add}>
          <Star />
          {wins.length ? '再记一件小事' : '记下第一件小事'}
          <small>{wins.length ? '今天也有值得留下的瞬间。' : '比如，今天终于出门走了一圈。'}</small>
        </button>
      </div>
    </>
  )
}
export function LetterEditor({ item }: { item?: Letter }) {
  const { data, save, setSheet } = useApp()
  const d = data.today
  const [id] = useState(() => crypto.randomUUID())
  const [day, setDay] = useState(date(d).plus({ months: 1 }).toISODate()!)
  const [title, subject] = useState(''),
    [body, write] = useState('')
  if (item)
    return (
      <Sheet title={item.body ? '来自过去的信' : '已封存的信'} close={() => setSheet(null)}>
        <div className="panelContent">
          <div className="letterRead">
            <p>
              {item.sent} 寄出 · {item.day} 开启
            </p>
            <h2>{item.title}</h2>
            {item.body ? (
              <article>{item.body}</article>
            ) : (
              <div className="sealed">
                <LockKeyhole />
                还有 {Math.round(date(item.day).diff(date(d), 'days').days)} 天可以拆开
              </div>
            )}
          </div>
        </div>
        <div className="footArea row between">
          <DeleteRecord kind="letter" item={item} />
          <Button onClick={() => setSheet(null)}>收好</Button>
        </div>
      </Sheet>
    )
  return (
    <Frame
      title="写给未来的自己"
      guard={!!(title || body)}
      label="封存这封信"
      submit={() => save('letter', { id, day, title, body }, '信已封存，' + day + ' 可以打开。')}
    >
      <Field label="信封标题">
        <input
          required
          maxLength={120}
          value={title}
          placeholder="例如，写给三个月后的我"
          onChange={(e) => subject(e.target.value)}
        />
      </Field>
      <Field label="开信日期">
        <input
          required
          type="date"
          min={offset(d, 1)}
          max="2099-12-31"
          value={day}
          onChange={(e) => setDay(e.target.value)}
        />
      </Field>
      <div className="filterRow quickDates">
        {[1, 3, 6, 12].map((n) => {
          const then = date(d).plus({ months: n }).toISODate()!
          return (
            <button type="button" key={n} aria-pressed={day === then} onClick={() => setDay(then)}>
              {n === 12 ? '一年后' : n + ' 个月后'}
            </button>
          )
        })}
      </div>
      <Field label="信件正文">
        <textarea
          className="letterLines"
          required
          rows={10}
          value={body}
          maxLength={8000}
          placeholder="亲爱的我，今天我想告诉你……"
          onChange={(e) => write(e.target.value)}
        />
      </Field>
      <p className="softHint">
        封存后只显示信封标题，正文不可修改。开信日北京时间零点起，在向晴里拆信，无需邮箱。
      </p>
    </Frame>
  )
}
export function Letters() {
  const { data, setSheet } = useApp()
  const [filter, select] = useState(0)
  const open = data.letters.filter((l) => !!l.body).sort((a, b) => b.day.localeCompare(a.day))
  const waiting = data.letters.filter((l) => !l.body).sort((a, b) => a.day.localeCompare(b.day))
  const list = [...(filter !== 2 ? open : []), ...(filter !== 1 ? waiting : [])]
  return (
    <>
      <div className="letterIntro blockCard row">
        <div>
          <h2>给未来的某一天</h2>
          <p>
            有些话，留给那时的自己。
            {waiting.length
              ? '下一封信将在 ' + waiting[0].day + ' 开启。'
              : '选个特别的日子，给自己送一封信吧。'}
          </p>
        </div>
        <div className="envelope" aria-hidden="true">
          <Heart />
        </div>
      </div>
      <div className="filterRow">
        {['全部', '可以拆开', '已封存'].map((x, i) => (
          <button key={x} aria-pressed={filter === i} onClick={() => select(i)}>
            {x}　{[data.letters, open, waiting][i].length}
          </button>
        ))}
      </div>
      {list.length === 0 && data.letters.length > 0 ? (
        <Empty>{filter === 1 ? '等待开信的日子，也在慢慢靠近。' : '没有等待开启的信件。'}</Empty>
      ) : (
        <div className="keepsakeGrid">
          {list.map((item) => (
            <button
              key={item.id}
              className="blockCard mailCard"
              onClick={() => setSheet({ type: 'letter', item })}
            >
              <div className="row between">
                {item.body ? <MailOpen /> : <Mail />}
                <span className="tinyPill">{item.body ? '可以拆开' : '已封存'}</span>
              </div>
              <h3>{item.title}</h3>
              <p>{item.sent} 寄出</p>
              <div className="row">
                {item.body ? (
                  <>
                    <MailOpen />
                    打开信件
                  </>
                ) : (
                  <>
                    <LockKeyhole />
                    {item.day} 开启
                  </>
                )}
              </div>
            </button>
          ))}
          <button className="notePaper writeOne" onClick={() => setSheet({ type: 'letter' })}>
            <PenLine />
            {data.letters.length ? '再写一封信' : '写下第一封信'}
          </button>
        </div>
      )}
    </>
  )
}

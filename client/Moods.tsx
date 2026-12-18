import { useState } from 'react'
import * as Dropdown from '@radix-ui/react-dropdown-menu'
import { Smile, ChevronDown, CalendarDays, ChevronLeft, ChevronRight, Trash2, Check } from 'lucide-react'
import { date, dateLabel, daysOfWeek, offset } from '../shared/domain'
import { moods, type Mood } from '../shared/life'
import { useApp } from './store'
import { Button, IconButton } from './ui'

const faces = ['😄', '🙂', '😐', '😔', '😟']
function Choices({ value, choose, busy }: { value?: number; choose: (n: number) => void; busy?: boolean }) {
  return (
    <div className="moodChoices" role="group" aria-label="选择心情">
      {moods.map((name, i) => (
        <button
          type="button"
          key={name}
          className={'feeling f' + i}
          aria-pressed={value === i}
          disabled={busy}
          onClick={() => choose(i)}
        >
          <span aria-hidden>{faces[i]}</span>
          {name}
        </button>
      ))}
    </div>
  )
}

export function TodayMood() {
  const { data, go, save, attempt, busy } = useApp()
  const m = data.moods.find((x) => x.day === data.today)
  const label = m ? moods[m.feeling] : '心情'
  return (
    <Dropdown.Root>
      <Dropdown.Trigger
        className="todayMood"
        title="记录今天的心情"
        aria-label={m ? '今日心情，' + label : '记录今日心情'}
      >
        {m ? (
          <span className="chosenFace" aria-hidden>
            {faces[m.feeling]}
          </span>
        ) : (
          <Smile />
        )}
        <span className="feelingLabel">{label}</span>
        <ChevronDown />
      </Dropdown.Trigger>
      <Dropdown.Portal>
        <Dropdown.Content className="moodPopover" align="start" collisionPadding={12} sideOffset={7}>
          <Dropdown.Label>今天心情怎么样？</Dropdown.Label>
          <Dropdown.RadioGroup
            className="moodOptions"
            value={m ? String(m.feeling) : ''}
            onValueChange={(v) => {
              if (m?.feeling === Number(v)) return
              attempt(
                save(
                  'mood',
                  { day: data.today, feeling: Number(v), note: m?.note ?? '', version: m?.version ?? 0 },
                  '已记下今天的心情',
                ),
              )
            }}
          >
            {moods.map((name, i) => (
              <Dropdown.RadioItem className={'feeling f' + i} key={name} disabled={busy} value={String(i)}>
                <span aria-hidden>{faces[i]}</span>
                {name}
              </Dropdown.RadioItem>
            ))}
          </Dropdown.RadioGroup>
          <Dropdown.Separator />
          <Dropdown.Item className="openMoodCalendar" onSelect={() => go(13)}>
            <CalendarDays />
            心情日历
            <ChevronRight />
          </Dropdown.Item>
        </Dropdown.Content>
      </Dropdown.Portal>
    </Dropdown.Root>
  )
}

function MoodEntry({ day, record }: { day: string; record?: Mood }) {
  const { save, busy, data } = useApp()
  const [feeling, setFeeling] = useState(record?.feeling)
  const [note, setNote] = useState(record?.note ?? '')
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState(false)
  async function submit(value: number | null) {
    try {
      await save(
        'mood',
        { day, feeling: value, note: value === null ? '' : note, version: record?.version ?? 0 },
        value === null ? '记录已删除' : '已记下这一天',
      )
    } catch (e) {
      setError((e as Error).message)
    }
  }
  return (
    <section className="blockCard moodEntry">
      <h2>
        {day === data.today ? '今天 · ' : ''}
        {dateLabel(day)}
      </h2>
      <Choices
        value={feeling}
        choose={(n) => {
          setFeeling(n)
          setConfirm(false)
        }}
      />
      <label>
        想给这一天留句话吗？
        <textarea
          value={note}
          maxLength={300}
          onChange={(e) => setNote(e.target.value)}
          placeholder="可以写下一件小事，也可以留空。"
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <div className="row between">
        {record &&
          (confirm ? (
            <Button variant="danger" disabled={busy} onClick={() => submit(null)}>
              确认删除
            </Button>
          ) : (
            <IconButton label="删除心情" onClick={() => setConfirm(true)}>
              <Trash2 />
            </IconButton>
          ))}
        {confirm ? (
          <Button onClick={() => setConfirm(false)}>取消</Button>
        ) : (
          <Button
            variant="default"
            busy={busy}
            disabled={feeling === undefined}
            onClick={() => feeling !== undefined && submit(feeling)}
          >
            <Check />
            保存心情
          </Button>
        )}
      </div>
    </section>
  )
}

export default function MoodCalendar() {
  const {
    data: { today, moods: records },
  } = useApp()
  const [selected, set] = useState(today)
  const month = date(selected).startOf('month'),
    start = month.toISODate()!
  const days = month.daysInMonth!,
    padding = month.weekday - 1
  const entries = records.filter((r) => r.day.slice(0, 7) === start.slice(0, 7))
  const byDay = new Map(entries.map((m) => [m.day, m]))
  const record = byDay.get(selected)
  const change = (n: number) => {
    const d = date(selected).plus({ months: n }).toISODate()!
    set(d > today ? today : d)
  }
  return (
    <div className="moodGrid">
      <section className="blockCard monthCard">
        <div className="row">
          <IconButton label="上个月" disabled={start === '2000-01-01'} onClick={() => change(-1)}>
            <ChevronLeft />
          </IconButton>
          <h2>{month.toFormat('yyyy 年 M 月')}</h2>
          <IconButton
            label="下个月"
            disabled={start.slice(0, 7) === today.slice(0, 7)}
            onClick={() => change(1)}
          >
            <ChevronRight />
          </IconButton>
          <div className="spacer" />
          <Button size="sm" onClick={() => set(today)}>
            今天
          </Button>
        </div>
        <div className="monthCells">
          {daysOfWeek.map((w) => (
            <small key={w}>{w}</small>
          ))}
          {Array.from({ length: padding }, (_, n) => (
            <span key={'pre' + n} />
          ))}
          {Array.from({ length: days }, (_, n) => {
            const d = offset(start, n),
              entry = byDay.get(d)
            return (
              <button
                key={d}
                className={entry ? 'f' + entry.feeling : ''}
                aria-pressed={d === selected}
                aria-current={d === today ? 'date' : undefined}
                disabled={d > today}
                onClick={() => set(d)}
                aria-label={d + ' ' + (entry ? moods[entry.feeling] : '未记录')}
                title={entry?.note}
              >
                {n + 1}
                <span>{entry ? faces[entry.feeling] : ''}</span>
                {entry?.note && <i />}
              </button>
            )
          })}
        </div>
        <small>本月已记录 {entries.length} 天　·　小圆点表示有留言</small>
      </section>
      <div className="homeStack">
        <MoodEntry key={selected + ':' + (record?.version ?? 0)} day={selected} record={record} />
        <section className="blockCard moodBreakdown">
          <h2>这个月的心情</h2>
          {moods.map((name, i) => {
            const n = entries.filter((m) => m.feeling === i).length
            return (
              <div className={'row f' + i} key={name}>
                <span>
                  {faces[i]} {name}
                </span>
                <div>
                  <i style={{ width: (n * 100) / (entries.length || 1) + '%' }} />
                </div>
                <small>{n} 天</small>
              </div>
            )
          })}
        </section>
      </div>
    </div>
  )
}

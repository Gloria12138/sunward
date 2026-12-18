import {
  today,
  date,
  offset,
  empty,
  newTask,
  every,
  instance,
  type Plan,
  type Task,
  type Snapshot,
} from '../shared/domain'
import type { Extras, Job } from '../shared/life'

// A fictional product designer in the middle of a job search. Dates move with the visit.
export function example(): Omit<Snapshot, 'model' | 'aiRevision'> & Extras {
  const d = today(),
    day = (n: number) => offset(d, n)
  const goals = [
    ['准备产品岗求职', '每周认真投递 3 个合适的岗位'],
    ['发布个人作品集', '展示 2 个项目，手机上也能读完'],
    ['掌握 SQL 查询', '用真实问题练习，每周写一份小报告'],
    ['恢复运动习惯', '每天出门走一走，累了就休息'],
    ['和朋友保持联系', '每周约一次散步或聊天'],
  ].map(([name, metric], category) => ({ id: 'g' + category, name, metric, category, archived: false }))
  const tasks: Task[] = []
  function add(
    category: number,
    n: number,
    name: string,
    time: string,
    minutes: number,
    info: Partial<Task> = {},
  ) {
    const task = {
      ...newTask(
        { ...empty(day(n), category, 'g' + category), name, time, minutes },
        'example' + tasks.length,
        (tasks.length + 1) * 1000,
      ),
      version: 1,
      ...info,
    }
    if (task.status === 2) {
      task.real ??= minutes
      task.doneAt = new Date(
        Math.min(Date.now(), Date.parse(day(n) + 'T' + time + ':00+08:00') + task.real * 60000),
      ).toISOString()
    }
    tasks.push(task)
    return task
  }
  add(0, 0, '筛选 3 个感兴趣的岗位', '15:00', 30, { next: '先看看团队在做什么，再比较岗位要求' })
  add(4, 0, '约朋友周末喝咖啡', '18:00', 5, { next: '问问阿宁周六有没有空' })
  add(1, 0, '搭建作品集首页', '13:30', 60, {
    status: 1,
    count: 2,
    total: 3,
    first: '完成了首页介绍和两个项目的摘要。',
    second: '还缺一张手机端截图',
    next: '检查首页在小屏幕上的排版',
  })
  const sql = add(2, 0, '练习 SQL 表连接', '10:00', 45, {
    status: 2,
    reported: true,
    first: '学会用左连接找出没有下单的客户。',
    second: '交付查询脚本 inactive-customers.sql。5 个样例客户中，准确找出 2 人。',
    next: '把范围限定在最近 30 天。',
  })
  add(0, -1, '准备二面的项目复盘', '16:00', 40, {
    jobId: 'island',
    status: 1,
    first: '已整理完改版前后的转化漏斗',
    next: '练习用两分钟讲清项目取舍',
  })
  add(1, -2, '精简结算页改版案例', '14:30', 40, { next: '去掉重复的流程图' })
  add(2, 1, '用窗口函数计算每周留存', '10:00', 50, { next: '先按注册周分组' })
  add(0, 1, '和小岛团队聊产品案例', '14:00', 45, { jobId: 'island', next: '带上结算页的前后对比图' })
  add(4, 3, '和阿宁去看摄影展', '14:30', 90)
  const study = add(2, -2, '写一份复购率分析笔记', '09:30', 40, {
    status: 2,
    reported: true,
    first: '复购率的分母是下过单的人，不能用所有注册用户。',
    second: '写了 2 条校验查询，手算 8 个用户的结果与查询一致。',
  })
  const milestones: [number, number, string, string][] = [
    [0, -1, '确认二面时间', '对方发来了视频会议邀请，约在后天下午。'],
    [1, -3, '梳理结算页的改版过程', '选了 3 张关键页面，补上改版前后的差异。'],
    [0, -4, '投递松间科技', '在简历里加上了做过的数据分析。'],
    [4, -5, '和前同事吃晚饭', '原来大家都会有一段不知道下一步往哪走的时间。'],
    [0, -6, '完成小岛的一面', '讲项目时有点快，下次留时间给面试官提问。'],
    [1, -8, '挑选作品集案例', '留下结算页改版和用户反馈看板两个项目。'],
    [0, -9, '更新产品经理简历', '删掉重复的职责，用两个结果讲清楚我做了什么。'],
    [4, -12, '和爸妈通电话', '聊了半小时家常，心情轻松不少。'],
    [2, -15, '练习订单分组统计', '能用 GROUP BY 计算每周的订单数了。'],
    [1, -18, '画出作品集结构草图', '决定把项目放在最前面。'],
    [0, -23, '整理想做的产品方向', '更想服务真实的小团队，先关注效率工具。'],
    [4, -30, '给阳台的薄荷换盆', '留了两枝插在水里。'],
    [3, -39, '重新试着出门跑步', '走跑交替，去了家附近的小公园。'],
  ]
  for (const [cat, n, name, first] of milestones)
    add(cat, n, name, '15:00', cat === 4 ? 60 : 35, { status: 2, first })
  const walk: Plan = {
    ...empty(day(-24), 3, 'g3'),
    name: '去公园走走',
    minutes: 30,
    time: '09:00',
    days: every,
    id: 'walk',
    paused: false,
    deleted: false,
    version: 1,
  }
  const notes = [
    '在树荫下坐了五分钟，听见了鸟叫。',
    '绕湖一圈，比昨天走得远一点。',
    '出门时还有点困，回来精神好多了。',
    '下过雨，空气很清新。',
    '尝试没戴耳机，慢慢走完了全程。',
  ]
  for (let i = 0; i <= 24; i++) {
    const skipped = [4, 10, 11, 17, 22].includes(i)
    tasks.push({
      ...instance(walk, day(-i)),
      skipped,
      status: skipped ? 0 : 2,
      version: 1,
      real: skipped ? null : [30, 35, 22, 28, 18][i % 5],
      first: skipped || i >= 5 ? '' : notes[i],
      doneAt: skipped
        ? ''
        : new Date(Math.min(Date.now(), date(day(-i)).plus({ minutes: 575 }).toMillis())).toISOString(),
    })
  }
  const job: Job = {
    id: 'island',
    company: '小岛协作',
    role: '产品经理 · 效率工具',
    stage: 2,
    salary: '18–24K',
    place: '杭州 · 西湖区',
    link: '',
    resume: '协作工具版 v3',
    contact: '林老师',
    applied: day(-8),
    follow: '',
    interview: day(1),
    time: '14:00',
    source: 'BOSS直聘',
    experience: '3–5年',
    education: '本科',
    industry: '企业服务',
    scale: '100–499人',
    funding: 'B轮',
    recruiter: '招聘经理',
    skills: 'SaaS、用户研究、数据分析',
    interviews: [
      {
        round: 0,
        day: day(-5),
        time: '10:30',
        result: '通过',
        place: '视频面试',
        note: '聊了新手引导和团队协作。',
      },
      { round: 1, day: day(1), time: '14:00', result: '待面试', place: '杭州 · 西湖区', note: '' },
    ],
    details: '主要负责小团队的协作流程和新手引导。',
    review: '一面聊了留存变化，二面需要说明如何排除活动带来的影响。',
    next: '带上项目数据参加二面',
    version: 1,
    history: [
      { day: day(-9), stage: 0 },
      { day: day(-8), stage: 1 },
      { day: day(-6), stage: 2 },
    ],
  }
  return {
    today: d,
    worker: new Date().toISOString(),
    prefs: { name: '小禾', custom: '', quote: true },
    goals,
    tasks,
    plans: [
      walk,
      { ...walk, id: 'stretch', day: day(1), days: [1, 3, 5], name: '睡前拉伸', time: '21:30', minutes: 15 },
    ],
    moods: Array.from({ length: 49 }, (_, i) => i + 1)
      .filter((n) => n % 5 !== 0)
      .map((n) => ({
        day: day(-n),
        version: 1,
        feeling: [1, 0, 1, 3, 2, 1, 4, 0, 2, 1, 0, 3, 1][(n * 7) % 13],
        note:
          n === 1
            ? '下午和朋友在河边散步，看到了很漂亮的晚霞。'
            : n === 6
              ? '一面结束，还有几道题想再理一理。'
              : '',
      })),
    jobs: [
      job,
      {
        ...job,
        interviews: [],
        skills: '',
        recruiter: '',
        industry: '',
        scale: '',
        funding: '',
        id: 'pine',
        company: '松间科技',
        role: '数据产品经理',
        stage: 1,
        place: '杭州 · 滨江区',
        salary: '16–22K',
        resume: '数据方向 v2',
        contact: '',
        applied: day(-4),
        interview: '',
        time: '',
        follow: day(2),
        details: '为连锁门店做经营分析。',
        review: '',
        next: '发一封邮件确认简历是否收到',
        history: [{ day: day(-4), stage: 1 }],
      },
      {
        ...job,
        interviews: [],
        skills: '',
        recruiter: '',
        industry: '',
        scale: '',
        funding: '',
        id: 'hill',
        company: '远山阅读',
        role: '用户增长产品经理',
        stage: 0,
        place: '杭州 · 拱墅区',
        salary: '15–20K',
        resume: '',
        contact: '',
        applied: '',
        interview: '',
        time: '',
        details: '想先了解团队对读者留存的看法。',
        review: '',
        next: '补充读书活动的案例',
        history: [{ day: day(-1), stage: 0 }],
      },
    ],
    letters: [
      {
        id: 'later',
        sent: day(-3),
        day: day(27),
        version: 1,
        title: '一个月后，想问问你过得怎么样',
        body: '希望你还在散步。找到新工作的话，记得给自己放一天假。',
      },
      {
        id: 'before',
        sent: day(-31),
        day: day(-1),
        version: 1,
        title: '第一次按下投递，有点紧张',
        body: '今天终于把简历发了出去。你现在每天都在做些什么？希望你还记得，慢一点也没关系。',
      },
    ],
    wins: [
      ['主动给老朋友发了消息', '本来担心会打扰她，结果聊了很久。'],
      ['把一段难讲的经历说清楚了', '录第三遍的时候，我终于听懂了自己想表达什么。'],
      ['做了一顿热乎的午饭', '第一次试着做番茄炖牛腩。'],
      ['雨停后出门散步了', '路边的小花开了。'],
    ].map(([title, body], i) => ({
      title,
      body,
      id: 'win' + i,
      day: day(-[1, 4, 8, 14][i]),
      color: i,
      version: 1,
    })),
    sessions: [sql, study, tasks[4], tasks[10]].map((t, i) => ({
      id: 'session' + i,
      task: t.id,
      name: t.name,
      category: t.category,
      day: t.day,
      seconds: [1500, 2100, 1200, 1800][i],
      note: t.first,
    })),
    timer: null,
    serverTime: Date.now(),
  }
}

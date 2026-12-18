// Keep the ordinary path offline. An optional model can suggest additional source terms.
type Lesson = { skill: string; exercise: string }
const areas: [RegExp, string][] = [
  [/SQL|MySQL|PostgreSQL|SQLite|Oracle|数据库/gi, '用两张示例表做关联查询，核对重复记录和空值。'],
  [/Excel|WPS|数据透视表|Power ?BI|Tableau|数据可视化/gi, '用一份公开数据做可筛选的月报，写下两个发现。'],
  [
    /数据分析|统计分析|数据建模|经营分析|用户分析|埋点|A\/B 测试|A\/B测试|留存分析/g,
    '挑一个业务问题，画出指标拆解图，列出假设和验证办法。',
  ],
  [
    /Python|JavaScript|TypeScript|Java|C\+\+|C#|Go(?:lang)?|PHP|Rust|Swift|Kotlin|R语言/gi,
    '读写一份样例数据，独立完成一次转换，补上三个边界测试。',
  ],
  [
    /React(?:\.js)?|Vue(?:\.js|[23])?|Angular|Svelte|Next\.js|HTML5?|CSS3?|Tailwind(?: CSS)?|前端开发|小程序/gi,
    '做一个支持筛选和空状态的小页面，在手机和桌面分别验收。',
  ],
  [
    /Node\.js|Spring(?: ?Boot| ?Cloud)?|Django|Flask|FastAPI|后端开发|微服务|REST(?:ful)? API/gi,
    '完成一个查询接口，验证正常、空结果和异常输入并记录调用示例。',
  ],
  [
    /Docker|Kubernetes|K8s|Linux|CI\/CD|Git(?:Hub)?|自动化部署|运维/gi,
    '在测试项目里整理一份可复现的环境搭建、验证和回退记录。',
  ],
  [
    /Redis|Kafka|RabbitMQ|Elasticsearch|分布式|高并发|性能优化/gi,
    '给小项目做一次前后对照实验，画出数据流和耗时变化。',
  ],
  [
    /机器学习|深度学习|大模型|LLM|NLP|PyTorch|TensorFlow|RAG|提示词|人工智能|智能体/gi,
    '准备五组样例，跑通一个小实验，对比输出并解释一个失败案例。',
  ],
  [
    /Figma|Sketch|Photoshop|Illustrator|Canva|平面设计|视觉设计|UI设计|UX设计|交互设计|原型设计|Axure|绘画/gi,
    '选一个真实使用场景，完成初稿和修订稿，标出三处改进。',
  ],
  [
    /用户调研|用户研究|用户访谈|需求分析|产品设计|产品经理|竞品分析|PRD|需求文档|SaaS/gi,
    '选一款产品，写清目标用户、使用障碍、改进方案和验收标准。',
  ],
  [
    /文案(?:策划|写作)?|内容(?:运营|创作|策划)|新媒体(?:运营)?|公众号|小红书|品牌(?:运营|策划)|SEO|市场营销|活动策划|社群运营|电商运营|直播运营|用户运营|抖音/gi,
    '为一个受众设计三条选题，完成一条样稿，写下如何衡量效果。',
  ],
  [
    /摄影|短视频|视频(?:剪辑|制作)|剪映|Premiere|达芬奇|After Effects|剪辑/gi,
    '用手边素材做一个有开头、转折和结尾的 30 秒作品。',
  ],
  [
    /英语(?:口语|写作)?|日语|法语|德语|西班牙语|韩语|翻译|商务写作/gi,
    '模拟一次岗位沟通，录下 60 秒自述或写一封邮件并修订。',
  ],
  [
    /销售|客户开发|谈判|沟通(?:能力)?|跨部门协作|客户服务|客服|表达能力|演讲|团队协作|客户关系管理/g,
    '设计一次情景对话，录下回答，回听并改写一处表达。',
  ],
  [
    /项目管理|团队管理|进度管理|敏捷开发|供应链|采购|物流|库存管理/g,
    '为一个小项目列出里程碑、分工和风险，模拟一次延迟并调整安排。',
  ],
  [
    /财务分析|成本核算|财务报表|会计|预算管理|审计|记账/g,
    '用虚构数据做一份明细和汇总表，交叉核对合计并标出异常。',
  ],
  [
    /招聘|绩效管理|薪酬管理|人力资源|培训|课程设计|教学|备课/g,
    '为一个具体对象做一页方案，试讲五分钟并记下反馈。',
  ],
  [
    /AutoCAD|SolidWorks|Blender|建模|机械制图|室内设计|工业设计/gi,
    '选身边的一件物品，完成带尺寸的草图和一个基础模型。',
  ],
  [
    /测试用例|软件测试|单元测试|自动化测试|质量管理|质量控制/g,
    '选择一个常见场景，写下五条验收用例并记录实际结果。',
  ],
]
const privateLine = (line: string) =>
  /https?:\/\/|@|\d{8,}|(?:^|[：: ])\d{1,3}[-–~至]\d{1,3}[kK千万元]|^招聘(?:岗位|职位|要求)[:：]?$/.test(line)
const ignore =
  /薪[资酬]待遇|五险|双休|带薪|福利|公司介绍|招聘人数|工作地点|工作时间|加班|岁以下|经验|年限|学历|本科|大专|硕士|及以上|应届|性别|包吃|岗位职责$|任职要求$/
const practice = new Map(
  Object.entries({
    typescript: '给表单数据添加类型，使用联合类型处理成功、空数据和失败三种状态。',
    javascript: '给搜索框加入防抖，对照快速输入时的请求次数。',
    react: '写一个可筛选的岗位列表，提取一个复用组件，检查列表更新是否正确。',
    css: '用网格实现手机单列、电脑多列的卡片布局，检查长标题的换行。',
    html: '将一个表单改为语义化结构，用键盘走完填写和提交过程。',
    python: '使用一份公开 CSV 文件去重、填补缺失值，导出清洗前后的行数对照表。',
    excel: '用数据透视表按月汇总一份销售明细，检查总额是否一致。',
    数据可视化: '为同一组数据各做一张柱形图和折线图，比较哪张更容易看出趋势。',
    用户分析: '用一组模拟数据按首周行为给用户分组，比较各组次周留存率。',
    用户研究: '选择一个日常困扰，准备五个开放式问题，试访一人并整理洞察。',
    用户访谈: '围绕一次真实使用经历，写下五个不带诱导的问题并进行试访。',
    竞品分析: '用同一个任务体验两款产品，记录完成路径和三个差异点。',
    需求分析: '用一个用户故事写清使用场景、必要功能、例外情况和验收条件。',
    figma: '做一个带默认、悬停和禁用状态的按钮组件，放进一页交互原型。',
    剪映: '整理三段手机素材，剪出 15 秒小片，校对字幕并导出。',
    小红书: '以一个真实生活经验为主题，拟三种标题和一篇图文草稿。',
    社群运营: '做一份新人入群第一周活动表，说明每次活动的目标和观察指标。',
    招聘: '选一个具体岗位，写一组结构化面试问题和相应的评价标准。',
    git: '建一个练习仓库，在两个分支修改同一处文本，再解决合并冲突。',
  }),
)
const key = (s: string) => s.toLowerCase().replace(/\s+/g, '')
const clean = (s: string) =>
  s
    .trim()
    .replace(
      /^(?:[-•·\d.)）、\s]+|我(?:想|要|希望|正在)|能够|擅长|具备|负责|岗位要求|任职要求|工作内容|专业技能|要求|需要|熟练|精通|了解|熟悉|掌握|学习|学会|提高|提升|使用|会|能|从零开始|技能|[:：\s])+/,
      '',
    )
    .replace(/(?:等工具|的能力|优先|能力强|技能|相关知识|。)+$/, '')
    .trim()
export function analyze(text: string, extra = ''): Lesson[] {
  const source = text.normalize('NFKC')
  const results = new Map<string, Lesson>()
  const add = (skill: string, exercise = '找一个入门示例，独立完成一次练习，整理步骤、结果和一个疑问。') => {
    if (skill && !results.has(key(skill)))
      results.set(key(skill), { skill, exercise: practice.get(key(skill)) ?? exercise })
  }
  const chunks = source
    .split(/[，,、；;。\n！？!？|]+/)
    .map((x) => x.trim())
    .filter(Boolean)
  for (const line of chunks) {
    // Extract terms in reading order, keeping words like JavaScript intact.
    const matches: { skill: string; exercise: string; position: number }[] = []
    for (const [re, exercise] of areas) {
      for (const m of line.matchAll(re)) {
        if (
          /^[A-Za-z]/.test(m[0]) &&
          (/[a-z0-9]/i.test(line[m.index - 1] || '') || /[a-z]/i.test(line[m.index + m[0].length] || ''))
        )
          continue
        if (
          matches.some(
            (v) =>
              v.skill.includes(m[0]) &&
              v.position <= m.index &&
              v.position + v.skill.length >= m.index + m[0].length,
          )
        )
          continue
        matches.push({ skill: m[0], exercise, position: m.index })
      }
    }
    for (const v of matches.sort((a, b) => a.position - b.position)) add(v.skill, v.exercise)
    if (
      !privateLine(line) &&
      !matches.length &&
      !ignore.test(line) &&
      (/学习|学会|熟悉|熟练|负责|精通|掌握|技能|擅长|提升|使用|具备/.test(line) || line.length <= 12)
    ) {
      for (const s of clean(line).split(/以及|和|与|及|或/)) {
        const word = clean(s)
        if (
          word.length >= 2 &&
          word.length <= 32 &&
          !/^(?:任职|岗位|工作|职位)(?:要求|职责|描述|资格|内容)$/.test(word)
        )
          add(word)
      }
    }
  }
  // The assistant sometimes returns an entire clause for a skill already found.
  const evidence = key(source)
  for (const v of extra.normalize('NFKC').split(/[,，、;；\n]|以及|与|和/)) {
    const word = clean(v)
    const id = key(word)
    if ([...results.keys()].some((known) => known.includes(id) || id.includes(known))) continue
    if (
      word.length >= 2 &&
      word.length <= 32 &&
      evidence.includes(id) &&
      !ignore.test(word) &&
      !privateLine(word)
    )
      add(word)
  }
  if (!results.size) {
    const phrase = chunks.find((s) => !privateLine(s) && !ignore.test(s) && clean(s).length >= 2)
    if (phrase) add(clean(phrase).slice(0, 32))
  }
  return [...results.values()].slice(0, 12)
}

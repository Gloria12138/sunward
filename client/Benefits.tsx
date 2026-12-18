import { useState } from 'react'
import {
  Smartphone,
  Monitor,
  Landmark,
  ExternalLink,
  Search,
  ChevronRight,
  BadgeCheck,
  ShieldCheck,
  ClipboardList,
  MousePointer2,
  FileText,
  MapPin,
  CreditCard,
  CircleCheck,
  ListChecks,
  ChevronDown,
} from 'lucide-react'
const links = {
  portal: ['国家社会保险公共服务平台', 'https://si.12333.gov.cn/'],
  fraud: ['社保中心 · 防骗提示与核实方法', 'https://www.hukou.gov.cn/zx/03/202605/t20260507_7233717.html'],
  guide: ['全国人社政务服务平台 · 办事指南', 'https://www.12333.gov.cn/portal/common/bszn/sydysl'],
  law: [
    '《社会保险法》第 45 至 52 条',
    'https://www.samr.gov.cn/zw/zfxxgk/fdzdgknr/bgt/art/2023/art_e81d115419b4463ebb59ec46467fb136.html',
  ],
  explain: [
    '人社部 · 申领高频问答',
    'https://rst.xinjiang.gov.cn/xjrst/c112710/202611/8977fd8c596c4589801e19fa669916b6.shtml',
  ],
  quit: [
    '人社部 · 主动与协商离职',
    'https://rst.xinjiang.gov.cn/xjrst/c112710/202501/624ec282ddb747488d7f7250b229aeed.shtml',
  ],
  register: [
    '鄂州市 · 同步失业登记',
    'https://www.ezhou.gov.cn/gk/zcwdpt/12345zsk/202510/t20251021_730535.html',
  ],
  screen: ['施甸人社 · 电脑和手机逐屏图解', 'https://www.shidian.gov.cn/info/5263/343473.htm'],
  picture: [
    '湖南人社 · 国务院客户端图解',
    'https://rst.hunan.gov.cn/rst/xxgk/zcfg/qta/202311/t20231129_32451422.html',
  ],
  sh: ['上海人社 · 窗口与收款材料', 'https://rsj.sh.gov.cn/tlqtj_17563/20260817/t0035_1443147.html'],
  jinan: [
    '济南市 · 办理流程与网点',
    'https://www.jinan.gov.cn/col/col118356/art/2026/art_eaa1ea3a91b04ab4a643dee59532e701.html',
  ],
}
function Link({ to }: { to: keyof typeof links }) {
  const [label, href] = links[to]
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {label}
      <ExternalLink />
    </a>
  )
}
const routes = [
  {
    name: '手机办理',
    icon: Smartphone,
    steps: [
      [
        '找到官方小程序',
        '在微信或支付宝搜索「电子社保卡」，核对官方主体，再按提示登录、领卡或验证身份。也可以打开「掌上12333」，从「服务」进入失业保险。',
        '微信 / 支付宝',
        '电子社保卡',
        Search,
      ],
      [
        '找到申领业务',
        '在电子社保卡首页进入「人社办事」，找到「失业保险」。有的版本显示「失业保险待遇申领」，请在其中选「失业保险金申领」。也可直接搜索业务名。',
        '人社办事 · 失业保险',
        '失业保险金申领',
        FileText,
      ],
      [
        '确认申领地区',
        '查看开通地区，选实际办理地。核实身份、参保信息，仔细阅读条件和承诺。未查到记录时先联系经办机构，不要随意换城市提交。',
        '选择参保地',
        '核对参保记录',
        MapPin,
      ],
      [
        '填完再核对一次',
        '按页面提示填写联系方式和本人收款账户，核对银行、户名及卡号。若提示同步失业登记，按实际情况填写求职意向。确认信息无误再提交。',
        '本人收款账户',
        '提交申请',
        CreditCard,
      ],
      [
        '回到原入口查进度',
        '保存提交回执。在同一服务的申请记录或「查看详情」中查看审核结果，留意补正通知。已提交和已通过是两个阶段。',
        '申请记录',
        '查看详情',
        ClipboardList,
      ],
    ],
  },
  {
    name: '电脑办理',
    icon: Monitor,
    steps: [
      [
        '打开全国平台',
        '通过上方官方入口进入国家社会保险公共服务平台。检查域名为 si.12333.gov.cn，选择个人登录，按页面提示完成认证。',
        'si.12333.gov.cn',
        '个人登录',
        ShieldCheck,
      ],
      [
        '进入失业待遇申领',
        '找到「失业保险」下的待遇申领服务。查看「申领开通地区查询」，确认参保地已接入。找不到入口时可用站内搜索。',
        '失业保险',
        '失业待遇申领',
        Search,
      ],
      [
        '选择正确业务',
        '打开「失业保险金网上申领」，按提示进行实人认证，阅读承诺和办事说明。注意与其他名称相似的补助业务区分。',
        '待遇申领',
        '失业保险金网上申领',
        FileText,
      ],
      [
        '核对个人信息',
        '检查系统带出的申领地和银行账户，按实际情况补齐必填字段。若信息有误，先向经办机构核实更正方式。提交后保留业务编号。',
        '参保地 · 银行信息',
        '确认并申请',
        CreditCard,
      ],
      [
        '查看审核结论',
        '在失业待遇申领服务中查找「失业保险金审核结果查询」。对照决定核实起领月份、核定月数和金额，若被退回，查看具体原因再处理。',
        '办理记录',
        '审核结果查询',
        ListChecks,
      ],
    ],
  },
  {
    name: '线下窗口',
    icon: Landmark,
    steps: [
      [
        '先确认去哪儿办',
        '联系参保地人社部门或拨打 12333，询问可办此项业务的公共就业服务机构或社保经办网点、开放时间和预约方式。',
        '参保地人社部门',
        '确认经办网点',
        MapPin,
      ],
      [
        '准备身份和账户信息',
        '带上本人有效身份证件或社保卡，提前核实当地接受的本人收款账户。用社保卡领款时确认金融账户可用，有疑问请向发卡银行核实。',
        '有效证件 · 社保卡',
        '本人收款账户',
        CreditCard,
      ],
      [
        '到窗口说明情况',
        '说明最后参保地、劳动关系终止情况和求职意向，咨询失业登记是否可同步办。核对表格后再签字。记录与实际不符时，先询问更正途径。',
        '失业保险经办窗口',
        '核对申请表',
        FileText,
      ],
      [
        '记好查询方式',
        '收好回执，问清受理日期、补充材料的方式、如何查询进度，以及核准后应何时核对首笔款项。',
        '受理回执',
        '查询审核结果',
        ClipboardList,
      ],
    ],
  },
] as const
const faq = [
  [
    '收到短信说要转账验证身份，该怎么做？',
    '先停止操作，不点陌生链接，不向来电者提供银行卡密码或短信验证码。自己打开官方平台查看记录，或自行拨打 12333 核实。',
    'fraud',
  ],
  [
    '主动辞职或协商离职，怎么判断？',
    '因个人原因主动辞职通常不满足非本人意愿这一项。单位提出并协商一致解除、合同期满终止，或因单位欠薪欠保等违法情形依法解除，情况可能不同。保留真实的合同、通知和相关记录，由经办机构核实。',
    'quit',
  ],
  [
    '已经过了 60 天，或者换了城市怎么办？',
    '只要仍符合申领条件，未在 60 天内申请不会自动丧失资格。建议尽早办理，具体起算时间向经办机构确认。通常可在最后参保地申领，选择回户籍地领取需要办理关系转移，发放期间不能随意更换发放地。',
    'explain',
  ],
  [
    '是否要先跑一趟做失业登记？',
    '失业登记和求职要求属于申领条件。部分地区支持申领时同步登记，例如鄂州。先看当地提示，若要求单独登记，按当地公共就业服务指引办理，完成后再核对状态。',
    'register',
  ],
  [
    '查不到记录或申请被退回了怎么办？',
    '先核对申领地、缴费记录和身份信息，再看退回理由。若离职原因或参保状态有误，向原单位和经办机构核实。账户异常则联系发卡行。按反馈更正或补充，保留回执，避免重复提交。',
    'guide',
  ],
  [
    '多久能办完？一直没到账怎么办？',
    '人社部公布的办理时限为经办机构收到申请之日起 10 个工作日内。实际发款日由当地安排。审核通过却没到账时，先核对首发月份和账户状态，再带业务编号联系发放地经办机构。',
    'explain',
  ],
  [
    '领取期间医保怎么衔接？',
    '领取失业保险金期间参加职工基本医疗保险，相关基本医保费由失业保险基金支付。若此前自行参保或跨地区转移，先向当地医保和失业保险经办机构确认起止月份，避免重复或断缴。',
    'law',
  ],
  [
    '找到新工作或情况变化了要做什么？',
    '重新就业、应征入伍、移居境外、享受基本养老保险待遇，或无正当理由拒绝指定机构介绍的适当工作或提供的培训，属于法定停领情形。及时联系发放地经办机构申报变化，核实停领和多领款处理。',
    'law',
  ],
] as const
export default function Benefits() {
  const [channel, choose] = useState(0)
  const [checks, mark] = useState<boolean[]>([false, false, false])
  const route = routes[channel]
  return (
    <div className="benefits">
      <section className="blockCard serviceHead">
        <div>
          <h2 className="row">
            <ShieldCheck />
            申请失业保险金
          </h2>
          <p>中国大陆职工失业保险通用指引 · 2026 年 12 月核对</p>
        </div>
        <Link to="portal" />
        <small>
          向晴仅提供指引，不代办、不收集证件或银行卡信息。当地要求与页面可能更新，请以经办机构最新说明为准。不要向代办人员提供验证码。
        </small>
      </section>
      <div className="serviceGrid">
        <aside className="homeStack guidePrep">
          <section className="blockCard checkList">
            <h2 className="row">
              <ListChecks />
              先核对三项条件
            </h2>
            {[
              '失业前，单位和本人累计缴纳失业保险费满 1 年',
              '非因本人意愿中断就业',
              '已进行失业登记，并有求职要求',
            ].map((label, i) => (
              <label key={i}>
                <input
                  type="checkbox"
                  checked={checks[i]}
                  onChange={() => mark(checks.map((v, n) => (n === i ? !v : v)))}
                />
                {label}
              </label>
            ))}
            <small aria-live="polite">
              {checks.every(Boolean)
                ? '已逐项核对，可继续查看申请步骤。能否领取由经办机构审核。'
                : '勾选仅供自己核对，离开页面即清空。不确定的情形可查看下方问答。'}
            </small>
            <Link to="law" />
          </section>
          <section className="blockCard limits">
            <h2>一般能领多久？</h2>
            <p>以下是按累计缴费年限划分的法定上限，实际月数和金额需由当地核定。</p>
            {['满 1 年，未满 5 年', '满 5 年，未满 10 年', '满 10 年及以上'].map((v, i) => (
              <div key={i}>
                <span>{v}</span>
                <b>最长 {[12, 18, 24][i]} 个月</b>
              </div>
            ))}
            <small>无需在同一家单位连续缴满一年。再次失业、尚有未领期限等情况请单独核算。</small>
            <Link to="explain" />
          </section>
        </aside>
        <section className="blockCard routeGuide">
          <h2>选一种方式，跟着步骤办理</h2>
          <div className="serviceTabs">
            {routes.map((r, i) => (
              <button key={r.name} aria-pressed={channel === i} onClick={() => choose(i)}>
                <r.icon />
                {r.name}
              </button>
            ))}
          </div>
          <small>操作示意图 · 菜单名称以当前官方页面为准</small>
          <ol>
            {route.steps.map(([title, detail, top, bottom, Icon], i) => (
              <li key={title}>
                <div className="stepFigure" aria-hidden>
                  <div>
                    <Icon />
                    {top}
                  </div>
                  <div>
                    {bottom}
                    {i === route.steps.length - 1 ? <CircleCheck /> : <ChevronRight />}
                  </div>
                  <MousePointer2 />
                </div>
                <div>
                  <h3>
                    <b>{i + 1}</b>
                    {title}
                  </h3>
                  <p>{detail}</p>
                </div>
              </li>
            ))}
          </ol>
          <div className="sourceRow">
            {channel === 2 ? (
              <>
                <Link to="sh" />
                <Link to="jinan" />
              </>
            ) : (
              <>
                <Link to="screen" />
                <Link to="picture" />
              </>
            )}
          </div>
        </section>
      </div>
      <section className="blockCard qna">
        <h2 className="row">
          <BadgeCheck />
          申领前后，常见问题
        </h2>
        {faq.map(([q, a, ref]) => (
          <details key={q}>
            <summary>
              {q}
              <ChevronDown />
            </summary>
            <p>{a}</p>
            <Link to={ref} />
          </details>
        ))}
        <div className="sourceRow">
          <Link to="guide" />
          <Link to="explain" />
        </div>
      </section>
    </div>
  )
}

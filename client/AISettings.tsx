import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  KeyRound,
  ExternalLink,
  ShieldCheck,
  Trash2,
  Cable,
  Check,
  Settings2,
  ScanText,
  MessageSquareText,
} from 'lucide-react'
import { platformFor, modelFor } from '../shared/domestic'
import { today, publicLimits, fallbackNote, type AISettings, type AIProvider } from '../shared/domain'
import { keyPages, credentialTips, termsFor } from './modelAccess'
import { account, space, connect } from './account'
import { settings as readSettings, free, configure } from './model'
import { capability, screenshotModel, noKeyNotice } from './vision'
import { key, useApp } from './store'
import { Button, Field, Sheet } from './ui'

export default function AISettingsButton({ compact = false }: { compact?: boolean }) {
  const [visible, show] = useState(false)
  const { data } = useApp()
  return (
    <>
      {compact ? (
        <button type="button" className="textBtn aiConfigLink" onClick={() => show(true)}>
          <Settings2 />
          配置 API Key
        </button>
      ) : (
        <button type="button" className="settingsEntry aiConfigEntry row" onClick={() => show(true)}>
          <KeyRound />
          <span>
            对话助手与 API Key<small>{data.model}</small>
          </span>
          <Settings2 />
        </button>
      )}
      {visible && <Config close={() => show(false)} />}
    </>
  )
}
function LocalLimit({
  disabled,
  shared = false,
  service,
}: {
  disabled: boolean
  shared?: boolean
  service?: AIProvider
}) {
  const [reading, read] = useState(false)
  const [remaining, show] = useState('')
  const unlimited = space === 'home' && account.user?.aiUnlimited
  async function refresh() {
    read(true)
    try {
      const stats = await connect(shared ? 'public-quota' : 'local-quota')
      show(
        stats.unlimited
          ? '内测账号 · 不限个人次数'
          : `今日剩 ${stats.dayLeft} 次 · 每分钟额度剩 ${stats.minuteLeft} 次`,
      )
    } catch {
      show('暂时无法查询，稍后再试。')
    } finally {
      read(false)
    }
  }
  return (
    <section className="accessLimits" aria-label={shared ? '向晴免费 AI 额度' : '本地模型免费额度'}>
      <div>
        {unlimited ? (
          <strong>内测账号 · 不限个人次数</strong>
        ) : (
          <strong>
            每天 {shared ? (space === 'demo' ? publicLimits.guest : publicLimits.daily) : account.daily} 次 ·
            每分钟 {shared ? publicLimits.rpm : account.rpm} 次
          </strong>
        )}
        <button className="accessLink" type="button" disabled={disabled || reading} onClick={refresh}>
          {reading ? '查询中…' : remaining ? '刷新额度' : '查看剩余额度'}
        </button>
      </div>
      {remaining && <strong role="status">{remaining}</strong>}
      <p>
        {unlimited
          ? shared
            ? '仍受服务商限流和站点备用预算约束。'
            : '本地模型仍受并发限制。'
          : '北京时间零点重置。' + (space === 'demo' ? '体验空间按 IP 共享。' : '个人空间按账号计数。')}
        {shared
          ? '对话、岗位识别、简历优化和连接测试共用额度。优先使用智谱免费模型' +
            fallbackNote(service) +
            '。每次请求只计一次，备用费用由站点承担。'
          : '对话、岗位文字识别和连接测试共用额度，同时仅处理一个请求。'}
        浏览器本地识图不占额度。
      </p>
    </section>
  )
}
function Config({ close }: { close: () => void }) {
  const cache = useQueryClient()
  const { notify } = useApp()
  const [settings, set] = useState<AISettings>()
  const [provider, choose] = useState(''),
    [model, setModel] = useState(''),
    [secret, enter] = useState('')
  const [pending, wait] = useState(''),
    [error, fail] = useState(''),
    [message, report] = useState('')
  const feedback = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (message || error) feedback.current?.scrollIntoView({ block: 'nearest' })
  }, [message, error])
  const [verified, verify] = useState(false)
  const [removing, confirmRemoval] = useState(false)
  useEffect(() => {
    readSettings()
      .then((config: AISettings) => {
        set(config)
        choose(config.provider)
        setModel(config.model)
        verify(!!config.verifiedImageModel)
      })
      .catch((e) => {
        fail(e.message)
      })
  }, [])
  const service = settings?.providers.find((p) => p.id === provider)
  const platform = platformFor(provider)
  const selected = modelFor(provider, model)
  const terms = termsFor(provider, model, today())
  const groups = [
    ['local', '免费 · 无需密钥'],
    ['free', '含免费模型 · 需平台密钥'],
    ['quota', '含免费额度 · 需平台密钥'],
    ['standard', '其他国内平台 · 需平台密钥'],
  ]
  const canKeep = settings?.available && provider === settings.provider
  const direct = service && !free(service)
  const ready = !!service && (!direct || (!!selected && (!!secret.trim() || canKeep)))
  const vision = screenshotModel(provider, model)
  const sameModel = !!vision && vision === model.trim()
  const textSupport = capability(provider, model)
  const photoSupport = capability(provider, vision)
  const label = (support: ReturnType<typeof capability>, tested: boolean) =>
    tested
      ? '识图已验证'
      : support === 'text'
        ? '仅文字'
        : support === 'vision'
          ? '支持图片识别'
          : '识图待验证'
  function reset() {
    verify(false)
    fail('')
    report('')
    confirmRemoval(false)
  }
  async function run(action: 'test' | 'vision' | 'save' | 'clear') {
    if (!settings || pending) return
    wait(action)
    if (action === 'vision') verify(false)
    fail('')
    report('')
    try {
      const message = await configure(action, service!, model, secret, settings.revision, verified)
      if (action === 'test' || action === 'vision') {
        if (action === 'vision') verify(true)
        report(message)
        return
      }
      enter('')
      await cache.invalidateQueries({ queryKey: key })
      notify(message)
      close()
    } catch (e) {
      fail((e as Error).message)
    } finally {
      wait('')
    }
  }
  return (
    <Sheet
      title={
        <>
          <KeyRound />
          配置 AI 助手
        </>
      }
      close={() => {
        if (!pending) close()
      }}
    >
      <form
        className="sheetForm"
        onSubmit={(e) => {
          e.preventDefault()
          e.stopPropagation()
          if (ready && !removing) run('save')
        }}
      >
        <div className="panelContent modelSettings">
          {!settings && !error && <p>正在读取配置…</p>}
          {settings && (
            <>
              <div className="configStatus">
                <ShieldCheck />
                <span>
                  {space === 'demo'
                    ? '体验空间 · API Key 仅在当前页面临时使用，刷新即清除。'
                    : 'API Key 仅加密保存在当前浏览器，按账号独立使用。清除网站数据或换设备后需重新填写。'}
                  个人密钥由浏览器直连服务商，密钥不会发送到向晴服务器。
                </span>
              </div>
              {settings.unsupported && (
                <div className="warning">
                  旧配置不在国内模型清单内，已停用。保存新选择可替换旧配置，也可以直接移除旧密钥。
                </div>
              )}
              <Field label="模型服务">
                <select
                  value={provider}
                  disabled={!!pending}
                  onChange={(e) => {
                    const id = e.target.value
                    choose(id)
                    enter('')
                    reset()
                    setModel(
                      id === settings.provider
                        ? settings.model
                        : settings.providers.find((p) => p.id === id)!.model,
                    )
                  }}
                >
                  {groups.map(([group, title]) => {
                    const options = settings.providers.filter(
                      (p) => (free(p) ? 'local' : platformFor(p.id)?.models[0].tier) === group,
                    )
                    if (!options.length) return null
                    return (
                      <optgroup label={title} key={group}>
                        {options.map((p) => (
                          <option value={p.id} key={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </optgroup>
                    )
                  })}
                </select>
              </Field>
              <small className="hint endpoint">
                {platform ? '国内接口 · ' + platform.url : '仅支持清单内的国内模型与平台。'}
              </small>
              {platform && (
                <Field label="模型名称">
                  <select
                    value={model}
                    disabled={!!pending}
                    onChange={(e) => {
                      reset()
                      setModel(e.target.value)
                    }}
                  >
                    {platform.models.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.tier === 'free' ? '免费 · ' : m.tier === 'quota' ? '免费额度 · ' : ''}
                        {m.label || m.id} ·{' '}
                        {m.mode === 'text' ? '仅文字' : m.mode === 'vision' ? '支持图片识别' : '识图待验证'}
                      </option>
                    ))}
                  </select>
                </Field>
              )}
              {service && (!direct || model.trim()) && (
                <section className="modelCaps" aria-label="模型能力" aria-live="polite">
                  <div>
                    <MessageSquareText />
                    <span>
                      {sameModel ? '文字对话与截图识别' : '文字对话'}
                      <strong>{model.trim()}</strong>
                    </span>
                    <small className={textSupport === 'vision' || (verified && sameModel) ? 'canRead' : ''}>
                      {label(textSupport, verified && sameModel)}
                    </small>
                  </div>
                  {!sameModel && (
                    <div>
                      <ScanText />
                      <span>
                        截图识别<strong>{vision || '浏览器本地文字识别（OCR）'}</strong>
                      </span>
                      <small className={!vision || verified || photoSupport === 'vision' ? 'canRead' : ''}>
                        {vision ? label(photoSupport, verified) : '图片不上传'}
                      </small>
                    </div>
                  )}
                  {direct && vision ? (
                    <p>
                      文字对话和图片识别共用同一个 API Key。
                      {!canKeep && !secret.trim() ? noKeyNotice : '实际可用性取决于密钥权限。'}
                    </p>
                  ) : (
                    <p>
                      {provider === 'public'
                        ? '无需个人密钥。对话及你确认提交的材料通过向晴服务器发送给智谱' +
                          fallbackNote(service) +
                          '。'
                        : direct
                          ? '此模型仅支持文字，截图由浏览器在本机处理。'
                          : noKeyNotice}
                    </p>
                  )}
                </section>
              )}
              {direct ? (
                <>
                  <div className="field credentialField">
                    <div className="credentialLabel">
                      <label htmlFor="sunward-model-secret">{platform?.credential || 'API Key'}</label>
                      <a
                        className="accessLink"
                        href={keyPages[provider]}
                        target="_blank"
                        rel="noopener noreferrer"
                        referrerPolicy="no-referrer"
                      >
                        获取 {platform?.credential || 'API Key'}
                        <ExternalLink aria-hidden="true" />
                      </a>
                    </div>
                    <input
                      id="sunward-model-secret"
                      aria-describedby="credentialHelp"
                      type="password"
                      required={!canKeep}
                      disabled={!!pending}
                      autoComplete="new-password"
                      spellCheck={false}
                      autoCapitalize="none"
                      maxLength={1024}
                      value={secret}
                      onChange={(e) => {
                        reset()
                        enter(e.target.value)
                      }}
                      placeholder={
                        canKeep ? '留空保留当前密钥，填写即可替换' : '粘贴此服务的 ' + platform?.credential
                      }
                    />
                    <small id="credentialHelp">
                      {credentialTips[provider]}
                      {!credentialTips[provider] && '登录平台后创建凭据，复制到此处即可。'}
                    </small>
                  </div>
                  {terms && (
                    <section className="accessLimits" aria-label="免费额度与限制" aria-live="polite">
                      <div>
                        <strong>免费额度与限制</strong>
                        <a
                          className="accessLink"
                          href={terms.source}
                          target="_blank"
                          rel="noopener noreferrer"
                          referrerPolicy="no-referrer"
                        >
                          {provider === 'hunyuan' ? '查看控制台' : '官方规则'}
                          <ExternalLink aria-hidden="true" />
                        </a>
                      </div>
                      <p>
                        {terms.allowance}
                        {terms.limit}
                      </p>
                    </section>
                  )}
                  <p className="modelPrivacy">
                    {terms ? '实际额度以平台为准。' : '调用可能收费。'}
                    对话和待确认任务名会发给服务商。切换服务后保存会替换密钥。测试连接只发示例。
                    {vision && '测试识图只发随机数字图。'}
                  </p>
                </>
              ) : (
                <>
                  {service?.id === 'local' || service?.id === 'public' ? (
                    <LocalLimit
                      key={provider + pending}
                      disabled={!!pending}
                      shared={provider === 'public'}
                      service={service}
                    />
                  ) : (
                    <div className="softHint">
                      本地规则免费，不限次数，无需密钥。支持解析常见时间和任务，截图由浏览器本地识别，不调用对话模型。
                    </div>
                  )}
                  {settings.configured && <p className="modelPrivacy">保存后会清除原密钥。</p>}
                </>
              )}
              <div className="modelTests">
                <Button disabled={!!pending || !ready} busy={pending === 'test'} onClick={() => run('test')}>
                  <Cable />
                  测试连接
                </Button>
                {direct && vision && (
                  <Button
                    disabled={!!pending || !ready}
                    busy={pending === 'vision'}
                    onClick={() => run('vision')}
                  >
                    <ScanText />
                    测试识图
                  </Button>
                )}
              </div>
              {message && (
                <p ref={feedback} className="configStatus" role="status">
                  <Check />
                  {message}
                </p>
              )}
              {(settings.configured || settings.unsupported) &&
                (removing ? (
                  <div className="warning">
                    移除后恢复默认免费服务，已有任务和定时计划不受影响。
                    <div className="row mt-2">
                      <Button size="sm" onClick={() => confirmRemoval(false)}>
                        取消
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        busy={pending === 'clear'}
                        onClick={() => run('clear')}
                      >
                        确认移除
                      </Button>
                    </div>
                  </div>
                ) : (
                  <Button
                    variant="ghost"
                    className="removeGoal"
                    disabled={!!pending}
                    onClick={() => confirmRemoval(true)}
                  >
                    <Trash2 />
                    移除 API Key
                  </Button>
                ))}
            </>
          )}
          {error && (
            <p ref={feedback} className="warning" role="alert">
              {error}
            </p>
          )}
        </div>
        <div className="footArea row">
          <div className="spacer" />
          <Button disabled={!!pending} onClick={close}>
            取消
          </Button>
          <Button
            variant="default"
            type="submit"
            busy={pending === 'save'}
            disabled={!!pending || !ready || removing}
          >
            保存配置
          </Button>
        </div>
      </form>
    </Sheet>
  )
}

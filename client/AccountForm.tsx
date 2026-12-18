import { useState } from 'react'
import { LogIn, UserRound, LockKeyhole } from 'lucide-react'
import { account, changeSession, ownerCode } from './account'
import { Button, Field, Sheet } from './ui'

export function AccountForm({ close }: { close: () => void }) {
  const [mode, choose] = useState(ownerCode && account.legacyAvailable ? 'bind' : 'login')
  const [working, wait] = useState(false),
    [error, fail] = useState('')
  const login = mode === 'login',
    bind = mode === 'bind'
  const tabs = [
    ['login', '账号登录'],
    ['register', '注册新账号'],
    ...(account.legacyAvailable ? [['bind', '绑定原空间']] : []),
  ]
  return (
    <Sheet
      title={
        <>
          <UserRound />
          个人空间
        </>
      }
      close={close}
    >
      <form
        className="sheetForm"
        onSubmit={async (e) => {
          e.preventDefault()
          if (working) return
          const values = new FormData(e.currentTarget)
          const username = values.get('username'),
            password = values.get('password')
          if (!login && password !== values.get('confirm')) return fail('两次输入的密码不一致')
          fail('')
          wait(true)
          try {
            await changeSession(login ? 'login' : 'register', {
              username,
              password,
              ...(bind ? { ownerCode: values.get('ownerCode') } : {}),
            })
          } catch (err) {
            fail(err instanceof TypeError ? '连接失败，请稍后重试' : (err as Error).message)
            wait(false)
          }
        }}
      >
        <div className="panelContent">
          <div className="filterRow signTabs">
            {tabs.map(([id, title]) => (
              <button
                type="button"
                key={id}
                disabled={working}
                aria-pressed={mode === id}
                onClick={() => {
                  choose(id)
                  fail('')
                }}
              >
                {title}
              </button>
            ))}
          </div>
          <div className="softHint">
            {login
              ? '登录后继续上次的计划。体验空间的改动不会带入个人空间。'
              : bind
                ? '为原来的个人空间设置账号和密码，已有目标、任务和记录会保留。仅可绑定一次。'
                : '新账号拥有独立空间。登录后可以挑选目标、写下自己的目标，或先四处看看。'}
          </div>
          <Field label="账号">
            <input
              name="username"
              autoComplete="username"
              required
              minLength={2}
              maxLength={32}
              placeholder="2 至 32 位，可用中文"
            />
          </Field>
          <Field label="密码">
            <input
              type="password"
              name="password"
              autoComplete={login ? 'current-password' : 'new-password'}
              required
              minLength={8}
              maxLength={128}
              placeholder="至少 8 位"
            />
          </Field>
          {!login && (
            <Field label="确认密码">
              <input
                type="password"
                name="confirm"
                autoComplete="new-password"
                required
                placeholder="再次输入密码"
              />
            </Field>
          )}
          {bind && (
            <>
              <Field label="原空间绑定码">
                <input
                  type="password"
                  name="ownerCode"
                  defaultValue={ownerCode}
                  required
                  autoComplete="off"
                />
              </Field>
              <small className="hint">
                {ownerCode
                  ? '已从本机启动程序填入绑定码。'
                  : 'Mac 上双击「启动向晴.command」可自动填入。旧版服务器请使用原空间密码。'}
              </small>
            </>
          )}
          {error && (
            <p role="alert" className="warning">
              {error}
            </p>
          )}
        </div>
        <div className="footArea row">
          <Button disabled={working} onClick={close}>
            继续体验
          </Button>
          <div className="spacer" />
          <Button variant="default" type="submit" busy={working}>
            {bind ? <LockKeyhole /> : <LogIn />}
            {login ? '登录' : bind ? '绑定并登录' : '注册并登录'}
          </Button>
        </div>
      </form>
    </Sheet>
  )
}

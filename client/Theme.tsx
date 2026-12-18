import { useLayoutEffect } from 'react'
import { Check } from 'lucide-react'
import type { Prefs } from '../shared/domain'
type Style = NonNullable<Prefs['theme']>
const styles: [Style, string, string, string][] = [
  ['jade', '晴日', '白底青绿 · 默认', '#176a56'],
  ['coast', '海盐', '雾蓝 · 轻圆角', '#285fa8'],
  ['apricot', '暖笺', '杏茶 · 纸张', '#984928'],
  ['iris', '花园', '丁香 · 气泡', '#7450a1'],
]
export function useTheme(value: Prefs['theme'], editing = false) {
  useLayoutEffect(() => {
    if (!editing) document.documentElement.dataset.theme = value ?? 'jade'
  }, [value, editing])
}
export function ThemePicker({
  value = 'jade',
  change,
}: {
  value: Prefs['theme']
  change: (t: Style) => void
}) {
  useTheme(value)
  return (
    <fieldset className="themePicker">
      <legend>画面风格</legend>
      <div>
        {styles.map(([id, name, desc, color]) => (
          <button
            key={id}
            type="button"
            className={'sample ' + id}
            aria-pressed={value === id}
            onClick={() => change(id)}
          >
            <span style={{ color }}>
              <i />
              <i />
              <b />
            </span>
            <strong>
              {name}
              {value === id && <Check />}
            </strong>
            <small>{desc}</small>
          </button>
        ))}
      </div>
      <small>点击预览，保存设置后生效。</small>
    </fieldset>
  )
}

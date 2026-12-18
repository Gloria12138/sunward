import { expect, test } from 'vitest'
import { capability, screenshotModel } from '../client/vision'

test('未配密钥的服务和已知纯文字模型使用浏览器识别', () => {
  for (const [id, model] of [
    ['local', 'Qwen2.5-1.5B'],
    ['rules', '本地规则'],
    ['deepseek', 'deepseek-v4-pro'],
  ]) {
    expect(capability(id, model)).toBe('text')
    expect(screenshotModel(id, model)).toBe('')
  }
})
test('百炼可以共用密钥，分别使用对话和识图模型', () => {
  expect(capability('bailian', 'qwen-plus')).toBe('text')
  expect(screenshotModel('bailian', ' qwen-plus ')).toBe('qwen3-vl-plus')
  expect(capability('bailian', 'qwen3-vl-plus')).toBe('vision')
  expect(screenshotModel('bailian', 'qwen3.6-plus')).toBe('qwen3.6-plus')
})
test('拒绝未收录的服务和型号，无法作为临时识图模型', () => {
  expect(capability('deepseek', 'deepseek-flash')).toBe('vision')
  expect(capability('custom', 'deepseek-flash')).toBe('unknown')
  expect(capability('custom', 'abc-vl')).toBe('unknown')
  expect(capability('bailian', 'unknown-vl')).toBe('unknown')
  expect(screenshotModel('custom', 'alias')).toBe('')
})

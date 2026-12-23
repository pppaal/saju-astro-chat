/**
 * 질문 칸의 보내기 버튼(홈 · 타로 · 두 상담사가 같은 칸을 쓴다) — 컴퓨터에서 폭 18px · 높이 44px 의
 * 띠였다(전역 button 최소 높이가 44px 라 폭만 줄었다). 폰과 같은 정사각형이어야 한다.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'

const css = readFileSync(
  join(process.cwd(), 'src/components/destiny-map/chat-panels/ChatInputArea.module.css'),
  'utf8'
).replace(/\/\*[\s\S]*?\*\//g, '')

it('the send button is a square of at least 44 px on every screen', () => {
  const rule = css.match(/(?:^|\n)\.sendButton\s*\{([^}]*)\}/)?.[1] ?? ''
  const px = (name: string) =>
    Number(rule.match(new RegExp(`(?:^|[\\s;])${name}:\\s*(\\d+)px`))?.[1] ?? 0)
  expect(px('width')).toBeGreaterThanOrEqual(44)
  expect(px('min-width')).toBe(px('width'))
  expect(px('height')).toBe(px('width'))
})

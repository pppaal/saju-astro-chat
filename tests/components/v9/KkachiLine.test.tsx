/**
 * KkachiLine — 캘린더에서 공용 v9 부품으로 옮긴 까치 한 줄(S1a). 모양 · 동작은 그대로: 장식 까치 마크 +
 * 문장, 글자 크기용 --vem(문장 너비 어림), 한국어 줄은 lang 으로 산세리프(.voice:lang(ko) — 캘린더
 * 루트가 locale 을 lang 과 .ko 에 함께 단다).
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import path from 'path'
import { render, screen } from '@testing-library/react'
import KkachiLine from '@/components/v9/KkachiLine'

const ROOT = path.resolve(__dirname, '../../..')
const CSS = readFileSync(path.join(ROOT, 'src/components/v9/KkachiLine.module.css'), 'utf8')
const CAL_CSS = readFileSync(
  path.join(ROOT, 'src/components/calendar/v9/calendar.module.css'),
  'utf8'
)
const CAL_CLIENT = readFileSync(path.join(ROOT, 'src/app/calendar/CalendarClient.tsx'), 'utf8')

describe('KkachiLine', () => {
  it('장식 마크 + 문장, --vem 을 단다', () => {
    const { container } = render(<KkachiLine text="Give the plan one night." />)
    const line = container.querySelector('[data-kkachi-line]') as HTMLElement
    expect(line).not.toBeNull()
    expect(line.querySelector('[data-kkachi]')).toHaveAttribute('aria-hidden', 'true')
    const p = screen.getByText('Give the plan one night.')
    expect(Number(p.style.getPropertyValue('--vem'))).toBeGreaterThan(5)
  })

  it('긴 문장일수록 --vem 이 크다(글자를 줄여 한 줄에 맞춘다)', () => {
    render(
      <>
        <KkachiLine text="Short." />
        <KkachiLine text="A much longer sentence that needs a smaller size." />
      </>
    )
    const short = Number(screen.getByText('Short.').style.getPropertyValue('--vem'))
    const long = Number(
      screen
        .getByText('A much longer sentence that needs a smaller size.')
        .style.getPropertyValue('--vem')
    )
    expect(long).toBeGreaterThan(short)
  })

  it('CSS 가 캘린더 모듈에서 옮겨 왔다(캘린더 모듈엔 .kk · .voice 가 남지 않는다)', () => {
    for (const cls of ['.kk', '.kkAv', '.voice']) expect(CSS).toContain(`${cls} {`)
    expect(CSS).toMatch(/\.voice:lang\(ko\)\s*\{/)
    expect(CAL_CSS).not.toMatch(/^\.kk\s*\{/m)
    expect(CAL_CSS).not.toMatch(/^\.(ko )?\.voice\s*\{/m)
  })

  it('한국어 판정 조건이 같다 — 캘린더 루트가 locale 을 lang 과 .ko 에 함께 단다', () => {
    expect(CAL_CLIENT).toMatch(/locale === 'ko' \? s\.ko : ''[^>]*lang=\{locale\}/)
  })
})

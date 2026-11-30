/**
 * CrossPairRow — 궁합 A × B 짝 교차 행(S1b, 시안 Compat9). trait: 리포트와 같은 VERDICT 라벨(짧은 꼴
 * 보임 + 긴 꼴 숨은 글자). timing: mark 가 있을 때만 ▲ Favorable / ▼ Adverse — 없으면 표지 없음.
 * 라벨은 'A · {name}' / 'B · {name}', 한자는 lang="ko".
 */
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import CrossPairRow from '@/components/v9/CrossPairRow'
import { VERDICT } from '@/components/v9/v9Copy'

const A = { name: 'You', hanja: '戌', text: 'Dog', w: 'Earth, steady', sub: 'Day branch' }
const B = { name: 'Alex', hanja: '巳', text: 'Snake', w: 'Fire, quick', sub: 'Day branch' }

describe('CrossPairRow', () => {
  it('trait — 축 이름 · 판정 · A/B 칸 · 노트', () => {
    const { container } = render(
      <CrossPairRow
        kind="trait"
        verdict="tension"
        axis="The spouse seat"
        kicker="Top tension · Saju"
        a={A}
        b={B}
        note="Say the little thing on the day it happens."
        locale="en"
      />
    )
    const row = container.querySelector('[data-v9-pair]')!
    expect(row).toHaveAttribute('data-kind', 'trait')
    expect(row).toHaveAttribute('data-verdict', 'twoPulls')
    expect(row).toHaveTextContent('Top tension · Saju')
    expect(row).toHaveTextContent('The spouse seat')
    expect(row).toHaveTextContent(VERDICT.twoPulls.short.en)
    // 긴 판정은 화면 낭독기용 숨은 글자.
    expect(screen.getByText(VERDICT.twoPulls.long.en)).toBeInTheDocument()
    expect(container.querySelector('[data-side="A"]')).toHaveTextContent('A · You')
    expect(container.querySelector('[data-side="B"]')).toHaveTextContent('B · Alex')
    expect(row).toHaveTextContent('Say the little thing on the day it happens.')
    // 한자에는 lang="ko".
    const hanja = Array.from(container.querySelectorAll('[lang="ko"]')).map((n) => n.textContent)
    expect(hanja).toEqual(expect.arrayContaining(['戌', '巳']))
    // × 는 장식.
    expect(screen.getByText('×')).toHaveAttribute('aria-hidden', 'true')
  })

  it.each([
    ['resonant', 'same'],
    ['complement', 'supportive'],
    ['neutral', 'unrelated'],
  ] as const)('trait %s → %s', (tone, verdict) => {
    const { container } = render(
      <CrossPairRow kind="trait" verdict={tone} axis="Axis" a={A} b={B} locale="en" />
    )
    expect(container.querySelector('[data-v9-pair]')).toHaveAttribute('data-verdict', verdict)
  })

  it('timing up — ▲ Favorable 표지', () => {
    const { container } = render(
      <CrossPairRow
        kind="timing"
        mark="up"
        axis="This year"
        kicker="Timing · 2026 丙午"
        a={{ name: 'You', hanja: '偏財', text: 'Indirect Wealth' }}
        b={{ name: 'Alex', hanja: '正官', text: 'Direct Officer', sub: '丙 + 辛 combine' }}
        locale="en"
      />
    )
    const row = container.querySelector('[data-v9-pair]')!
    expect(row).toHaveAttribute('data-mark', 'up')
    expect(row).toHaveTextContent('Favorable')
    // kicker · sub 속 한자 묶음도 lang="ko".
    const hanja = Array.from(container.querySelectorAll('[lang="ko"]')).map((n) => n.textContent)
    expect(hanja).toEqual(expect.arrayContaining(['丙午', '丙', '辛']))
  })

  it('timing — mark 가 없으면 방향 표지를 지어내지 않는다', () => {
    const { container } = render(
      <CrossPairRow kind="timing" axis="This year" a={A} b={B} locale="en" />
    )
    const row = container.querySelector('[data-v9-pair]')!
    expect(row).toHaveAttribute('data-mark', 'none')
    expect(row).not.toHaveTextContent('Favorable')
    expect(row).not.toHaveTextContent('Adverse')
    expect(row.querySelector('svg')).toBeNull()
  })

  it('first — 위 실선 없는 첫 행 클래스', () => {
    const { container } = render(
      <CrossPairRow kind="trait" verdict="resonant" axis="Axis" a={A} b={B} first locale="ko" />
    )
    const row = container.querySelector('[data-v9-pair]')!
    expect(row.className).toContain('first')
    expect(row).toHaveTextContent(VERDICT.same.short.ko)
  })
})

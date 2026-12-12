/**
 * 과거 턴 범위 맞추기(scopePriorTurns) + 만나이 줄(buildAgeLine).
 *
 * 예전엔 지금 꺼진 소스를 쓴 턴이 하나라도 있으면 그 지점까지 질문·답을 통째로 버렸다. 둘 다→점성만
 * 전환, 그리고 세션 재개(저장본에서 턴별 소스 태그가 지워져 전부 '둘 다'로 보였다) 뒤엔 모델이 대화를
 * 전혀 못 보고 답해 "점성만 하면 내용이 안 이어진다"는 인상을 줬다. 이제 사용자 질문은 늘 남기고,
 * 꺼진 소스를 쓴 답변 본문만 결정적인 자리표시 한 줄로 바꾼다.
 */
import { describe, it, expect } from 'vitest'
import {
  buildAgeLine,
  offScopeReplyStub,
  scopePriorTurns,
  turnUsedOffSource,
  type DestinySources,
} from '@/lib/destiny/counselorRequest'

const BOTH: DestinySources = { saju: true, astro: true }
const SAJU: DestinySources = { saju: true, astro: false }
const ASTRO: DestinySources = { saju: false, astro: true }

type Turn = {
  role: 'user' | 'assistant'
  content: string
  sources?: { saju: boolean; astro: boolean }
}

const history: Turn[] = [
  { role: 'user', content: 'How is my year?', sources: BOTH },
  { role: 'assistant', content: 'Your day master and Saturn both say...', sources: BOTH },
  { role: 'user', content: 'And love?', sources: ASTRO },
  { role: 'assistant', content: 'Venus in your 7th house...', sources: ASTRO },
  { role: 'user', content: 'What about money?', sources: SAJU },
  { role: 'assistant', content: 'Your wealth element...', sources: SAJU },
]

describe('turnUsedOffSource', () => {
  it('an untagged turn counts as both (conservative)', () => {
    expect(turnUsedOffSource(undefined, BOTH)).toBe(false)
    expect(turnUsedOffSource(undefined, ASTRO)).toBe(true)
    expect(turnUsedOffSource(undefined, SAJU)).toBe(true)
  })

  it('a tagged turn is off-scope only if it used a source that is now off', () => {
    expect(turnUsedOffSource(ASTRO, ASTRO)).toBe(false)
    expect(turnUsedOffSource(ASTRO, BOTH)).toBe(false)
    expect(turnUsedOffSource(BOTH, ASTRO)).toBe(true)
    expect(turnUsedOffSource(SAJU, ASTRO)).toBe(true)
    expect(turnUsedOffSource(ASTRO, SAJU)).toBe(true)
  })
})

describe('scopePriorTurns', () => {
  it('both mode: history is returned unchanged', () => {
    expect(scopePriorTurns(history, BOTH, 'en')).toEqual(history)
  })

  it('astro-only: keeps every user turn, hides only answers that used saju', () => {
    const out = scopePriorTurns(history, ASTRO, 'en')
    expect(out).toHaveLength(history.length)
    expect(out.map((t) => t.role)).toEqual(history.map((t) => t.role))
    for (const [i, t] of out.entries()) {
      if (t.role === 'user') expect(t.content).toBe(history[i].content)
    }
    expect(out[1].content).toBe(offScopeReplyStub(ASTRO, 'en'))
    expect(out[3].content).toBe('Venus in your 7th house...') // 점성만 답은 그대로
    expect(out[5].content).toBe(offScopeReplyStub(ASTRO, 'en'))
    expect(out.map((t) => t.content).join('\n')).not.toMatch(/day master|wealth element/)
  })

  it('saju-only: hides answers that used astrology', () => {
    const out = scopePriorTurns(history, SAJU, 'ko')
    expect(out[1].content).toBe(offScopeReplyStub(SAJU, 'ko'))
    expect(out[3].content).toBe(offScopeReplyStub(SAJU, 'ko'))
    expect(out[5].content).toBe('Your wealth element...')
  })

  it('resumed session (untagged turns): user turns survive in single-source mode', () => {
    const untagged = history.map(({ role, content }) => ({ role, content }))
    const out = scopePriorTurns(untagged, ASTRO, 'en')
    expect(out.filter((t) => t.role === 'user').map((t) => t.content)).toEqual([
      'How is my year?',
      'And love?',
      'What about money?',
    ])
    expect(
      out
        .filter((t) => t.role === 'assistant')
        .every((t) => t.content === offScopeReplyStub(ASTRO, 'en'))
    ).toBe(true)
    // 둘 다면 태그 없는 턴도 그대로.
    expect(scopePriorTurns(untagged, BOTH, 'en')).toEqual(untagged)
  })

  it('does not mutate its input', () => {
    const copy = structuredClone(history)
    scopePriorTurns(history, ASTRO, 'en')
    expect(history).toEqual(copy)
  })
})

describe('offScopeReplyStub', () => {
  it('names the switched-off system (ko/en pair), deterministic', () => {
    expect(offScopeReplyStub(ASTRO, 'en')).toContain('used Saju data')
    expect(offScopeReplyStub(SAJU, 'en')).toContain('used astrology data')
    expect(offScopeReplyStub(ASTRO, 'ko')).toContain('꺼 둔 사주 데이터')
    expect(offScopeReplyStub(SAJU, 'ko')).toContain('꺼 둔 점성 데이터')
    expect(offScopeReplyStub(ASTRO, 'en')).toBe(offScopeReplyStub(ASTRO, 'en'))
    expect(offScopeReplyStub(ASTRO, 'en')).not.toMatch(/[가-힣]/)
  })
})

describe('buildAgeLine', () => {
  it('mentions daeun only when saju is on', () => {
    expect(buildAgeLine(36, BOTH, 'en')).toBe(
      "[Age today] 36 (use as the 'current age' anchor; do not confuse with daeun start ages)."
    )
    expect(buildAgeLine(36, SAJU, 'en')).toContain('daeun')
    expect(buildAgeLine(36, ASTRO, 'en')).toBe("[Age today] 36 (use as the 'current age' anchor).")
    expect(buildAgeLine(36, BOTH, 'ko')).toBe(
      '[오늘 기준 만나이] 36세 (한국 37세) — 현재 나이 앵커로 사용, 대운 시작 나이와 혼동 금지.'
    )
    expect(buildAgeLine(36, ASTRO, 'ko')).toBe(
      '[오늘 기준 만나이] 36세 (한국 37세) — 현재 나이 앵커로 사용.'
    )
  })
})

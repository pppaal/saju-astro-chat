/**
 * 과거 턴 범위 맞추기(scopePriorTurns) + 만나이 줄(buildAgeLine).
 *
 * 예전엔 지금 꺼진 소스를 쓴 턴이 하나라도 있으면 그 지점까지 질문·답을 통째로 버렸다. 둘 다→점성만
 * 전환, 그리고 세션 재개(저장본에서 턴별 소스 태그가 지워져 전부 '둘 다'로 보였다) 뒤엔 모델이 대화를
 * 전혀 못 보고 답해 "점성만 하면 내용이 안 이어진다"는 인상을 줬다. 이제 사용자 질문은 늘 남기고,
 * 꺼진 소스를 쓴 답변 본문만 결정적인 자리표시 한 줄로 바꾼다.
 */
import '../../helpers/rulesForm'
import { describe, it, expect, vi } from 'vitest'
import { normalizePriorTurns } from '@/lib/llm/claude'
import { NO_CHART_SOURCES } from '@/components/destiny-map/chat-types'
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

const STUB_EN = offScopeReplyStub('en')
const STUB_KO = offScopeReplyStub('ko')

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
    expect(out[1].content).toBe(STUB_EN)
    expect(out[3].content).toBe('Venus in your 7th house...') // 점성만 답은 그대로
    expect(out[5].content).toBe(STUB_EN)
    expect(out.map((t) => t.content).join('\n')).not.toMatch(/day master|wealth element/)
  })

  it('saju-only: hides answers that used astrology', () => {
    const out = scopePriorTurns(history, SAJU, 'ko')
    expect(out[1].content).toBe(STUB_KO)
    expect(out[3].content).toBe(STUB_KO)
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
    expect(out.filter((t) => t.role === 'assistant').every((t) => t.content === STUB_EN)).toBe(true)
    // 둘 다면 태그 없는 턴도 그대로.
    expect(scopePriorTurns(untagged, BOTH, 'en')).toEqual(untagged)
  })

  // 인라인 타로 결과 요약은 차트 데이터를 안 쓴다 — 태그(NO_CHART_SOURCES)를 달면 어떤 범위에서도
  // 그대로 재생된다. 예전엔 태그가 없어 '둘 다'로 읽혀 "사주 데이터를 쓴 답"이라는 거짓 자리표시로
  // 바뀌었고, 클래리파이어 규칙이 이어 붙일 '지금까지의 리딩'이 사라졌다.
  it('a tarot reading summary (no-chart tag) survives every scope', () => {
    const tarot = '🃏 Tarot reading — The Star (upright): hope returns.'
    const withTarot: Turn[] = [
      { role: 'user', content: 'Love?', sources: ASTRO },
      { role: 'assistant', content: 'Venus in your 7th house...', sources: ASTRO },
      { role: 'assistant', content: tarot, sources: { ...NO_CHART_SOURCES } },
    ]
    for (const scope of [ASTRO, SAJU, BOTH]) {
      expect(scopePriorTurns(withTarot, scope, 'en')[2].content).toBe(tarot)
    }
    // 정규화 뒤에도 타로 요약이 원문 그대로 앞 답에 이어진다(자리표시 없음).
    const merged = normalizePriorTurns(
      scopePriorTurns(withTarot, ASTRO, 'en') as { role: 'user' | 'assistant'; content: string }[]
    )
    expect(merged).toHaveLength(2)
    expect(merged[1].content).toBe(`Venus in your 7th house...\n\n${tarot}`)
    expect(merged[1].content).not.toContain(STUB_EN)
  })

  // 첫 토큰 전에 실패한 턴은 빈 말풍선을 남긴다 — 자리표시로 채우면 normalizePriorTurns 가 못 버리고
  // 앞 답에 합쳐 버린다. 빈 답은 그대로 두어 정규화가 버리게 한다.
  it('an empty (failed) assistant bubble is left empty so normalization drops it', () => {
    const withEmpty: Turn[] = [
      { role: 'user', content: 'Love?', sources: ASTRO },
      { role: 'assistant', content: 'Venus in your 7th house...', sources: ASTRO },
      { role: 'user', content: 'And work?', sources: ASTRO },
      { role: 'assistant', content: '   ' },
    ]
    const scoped = scopePriorTurns(withEmpty, ASTRO, 'en')
    expect(scoped[3].content).toBe('   ')
    const normalized = normalizePriorTurns(
      scoped as { role: 'user' | 'assistant'; content: string }[]
    )
    expect(normalized.map((t) => t.content)).toEqual([
      'Love?',
      'Venus in your 7th house...',
      'And work?',
    ])
  })

  it('does not mutate its input', () => {
    const copy = structuredClone(history)
    scopePriorTurns(history, ASTRO, 'en')
    expect(history).toEqual(copy)
  })
})

describe('offScopeReplyStub', () => {
  // 어느 시스템도 이름 대지 않는다 — 태그 없는 옛 답(무엇을 썼는지 모름)에도 거짓이 아니고, 점성만
  // 대화 기록에 '사주' 낱말이 새지 않는다(사주만도 같다).
  it('is neutral about which system the hidden answer used (ko/en pair), deterministic', () => {
    expect(STUB_EN).toBe(
      "[Earlier answer not shown: it may draw on data that is switched off for this answer. The user's questions above still show what we talked about.]"
    )
    expect(STUB_EN).not.toMatch(/saju|astrolog|[가-힣]/i)
    expect(STUB_KO).toContain('꺼 둔 자료')
    expect(STUB_KO).not.toMatch(/사주|점성/)
    expect(offScopeReplyStub('en')).toBe(STUB_EN)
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

  it('the short sheet has no daeun word, so the line warns of none', () => {
    vi.stubEnv('COUNSELOR_FORM', 'sheet')
    for (const lang of ['en', 'ko'] as const)
      expect(buildAgeLine(36, BOTH, lang)).toBe(buildAgeLine(36, ASTRO, lang))
    vi.unstubAllEnvs()
  })
})

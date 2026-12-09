// src/lib/social/agent/facts.ts
//
// 턴마다 바뀌는 사실(지금 시각 ET·어드민 시간대, 예산, 정지, 방향, 처리된 카드, 남은 단계)을
// 영어 평문 <turn_facts> 블록으로 만든다. 이 블록은 대화 중간 {role:'system'} 메시지로 user
// 메시지 바로 뒤에 붙는다 — 최상위 system 프롬프트는 절대 고치지 않는다(캐시 접두사).
// 출처 하나가 실패하면 그 줄만 unknown. 댓글 원문 같은 신뢰 못 할 텍스트는 넣지 않는다.
// 이번 주 방향의 자유 텍스트도 넣지 않는다 — system 역할로 매 턴 다시 읽히면 지시처럼 보이므로
// 구조화된 사실(집중 카테고리·기한·누가 정했나·글 있음)만 싣고, 글은 get_status 결과로만 준다.

import { socialDayKey } from '@/lib/social/dayKey'
import { getDirection, type SocialDirection } from '@/lib/social/direction'
import { effectivePause, readPauseState, type PauseState } from '@/lib/social/pause'
import { getSocialBudget, type SocialBudget } from '@/lib/social/spend'
import { cardsHandledSince, loadCards, type PublishCard } from './cards'
import { adminTimeZone, ET_TIME_ZONE, longZoned, zonedParts } from './view'

const money = (n: number) => `$${(Number.isFinite(n) ? n : 0).toFixed(2)}`

function budgetLine(b: SocialBudget): string {
  if (b.ledger === 'unavailable')
    return 'budget: UNKNOWN (ledger unreadable; model calls are blocked)'
  const a = b.agent
  return `budget: mode=${b.mode}${b.reason && b.reason !== 'ok' ? ` (${b.reason})` : ''}; month ${money(b.spentUsd)} of ${money(b.budgetUsd)}; agent today ${money(a.todayUsd)} of ${money(a.dailyCapUsd)}; agent month ${money(a.monthUsd)} of ${money(a.monthlyCapUsd)}`
}

function pauseLine(state: PauseState): string {
  if (!state.readable) {
    return 'pause: UNKNOWN (posting and replies are held while the pause state cannot be read)'
  }
  const parts = (['threads', 'instagram', 'replies', 'drafts'] as const).map((t) => {
    const e = effectivePause(state, t)
    if (!e.paused) return `${t}=on`
    const flag = e.by && e.by !== 'unknown' ? state.flags[e.by] : undefined
    const until = e.until ? `until ${longZoned(e.until, ET_TIME_ZONE)}` : 'until resumed'
    const by = e.by === 'all' ? ' by all' : ''
    const who = flag ? ` (${flag.via}, ${flag.setBy})` : ''
    return `${t}=PAUSED${by} ${until}${who}`
  })
  return `pause: ${parts.join('; ')}`
}

function directionLine(d: SocialDirection | null): string {
  if (!d) return 'direction: none'
  const focus = d.focusCategories.length ? d.focusCategories.join(',') : 'none'
  const hasText = d.text.trim() ? 'yes (read it with get_status)' : 'no'
  return `direction: set_via=${d.via} focus=${focus} until ${longZoned(d.until, ET_TIME_ZONE)} has_text=${hasText}`
}

function cardsLine(cards: PublishCard[]): string {
  if (cards.length === 0) return 'publish_cards_since_last_turn: none'
  const parts = cards.slice(0, 8).map((c) => {
    const platforms = c.platforms.join('+')
    if (c.status === 'published' || c.status === 'partial') {
      const urls = (c.results ?? [])
        .map((r) => (r.ok ? `${r.platform} ${r.url ?? 'ok'}` : `${r.platform} failed`))
        .join(', ')
      return `${c.cardId} draft ${c.draftId} ${platforms} → ${c.status} ${urls}`
    }
    if (c.status === 'failed') {
      const errs = (c.results ?? []).map((r) => `${r.platform} ${r.error ?? r.skipped ?? 'failed'}`)
      return `${c.cardId} draft ${c.draftId} ${platforms} → failed (${errs.join(', ')})`
    }
    return `${c.cardId} draft ${c.draftId} ${platforms} → ${c.status}`
  })
  return `publish_cards_since_last_turn: ${parts.join('; ')}`
}

async function safe<T>(fn: () => Promise<T>): Promise<T | undefined> {
  try {
    return await fn()
  } catch {
    return undefined
  }
}

/** <turn_facts> 블록 텍스트. */
export async function buildTurnFacts(input: {
  now?: Date
  cardIds: readonly string[]
  lastFactsAt: string | null
  stepsLeft: number
}): Promise<string> {
  const now = input.now ?? new Date()
  const tz = adminTimeZone()
  const et = zonedParts(now, ET_TIME_ZONE)
  const ad = zonedParts(now, tz)

  const [budget, pause, direction, cards] = await Promise.all([
    safe(() => getSocialBudget(now)),
    safe(() => readPauseState(now)),
    safe(() => getDirection(now)),
    safe(async () => {
      const loaded = await loadCards(input.cardIds)
      return loaded.ok ? cardsHandledSince(loaded.cards, input.lastFactsAt) : undefined
    }),
  ])

  const lines = [
    '<turn_facts>',
    `now_et: ${et.ymd} ${et.hm} ${et.abbr} (${et.weekday})`,
    `now_admin: ${ad.ymd} ${ad.hm} ${ad.abbr} (${tz})`,
    `social_day: ${socialDayKey(now)}`,
    budget ? budgetLine(budget) : 'budget: unknown',
    pause ? pauseLine(pause) : pauseLine({ readable: false }),
    direction === undefined ? 'direction: unknown' : directionLine(direction),
    cards === undefined ? 'publish_cards_since_last_turn: unknown' : cardsLine(cards),
    `steps_left_this_turn: ${Math.max(0, input.stepsLeft)}`,
    '</turn_facts>',
  ]
  return lines.join('\n')
}

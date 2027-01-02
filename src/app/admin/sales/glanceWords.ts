// "매출 AI" 첫 화면의 세 줄: 이번 주에 무엇을 바꿨나, 이번 달 글은 어디로 보내나, 고장 난 곳이 있나. 순수 함수.
//
// 못 읽은 것은 "괜찮다"고 하지 않고 못 읽었다고 쓴다.

import { CARD_NAME } from '@/lib/sales/cards'
import { PROOF_VISITORS } from '@/lib/sales/leak'
import { goalServed } from '@/lib/sales/levers'
import { FIXED_NAME, PAY_FAULT_NAME, PLACE_NAME } from '@/lib/sales/names'
import {
  FIRST_VALUES,
  type PostGoal,
  type SalesReport,
  type SalesState,
  type SalesView,
} from '@/lib/sales/types'
import { DAY_MS, nextReviewDay } from '@/lib/sales/windows'
import { socialDayKey } from '@/lib/social/dayKey'
import { countText, dayKeyText, isQuiet } from './words'

const STORE_AWAY = '저장해 둔 기록을 못 읽었어요.'

// ── 결제가 고장 났을 때만 맨 위에 ─────────────────────────────────────────────

/** 지금 살 수 없거나, 돈만 내고 못 받은 사람이 있다. 없으면 빈 목록. */
export function payTrouble({ setup, paidWithoutCredits }: SalesReport['pay']): string[] {
  const lines = setup.state === 'fault' ? setup.faults.map((fault) => PAY_FAULT_NAME[fault]) : []
  if (typeof paidWithoutCredits === 'number' && paidWithoutCredits > 0) {
    lines.push(`돈은 냈는데 크레딧이 안 간 결제가 ${countText(paidWithoutCredits, '건')} 있어요.`)
  }
  return lines
}

// ── 이번 주 ───────────────────────────────────────────────────────────────────

/** 일주일 안에 기계가 바꾼 것 모두: 골라 바꾼 것, 줄어서 스스로 되돌린 것, 그 밖에 정한 것. 새것이 먼저. */
function weekEvents({ changes, fixed }: SalesState, now: string): string[] {
  const from = Date.parse(now) - 7 * DAY_MS
  const events = [
    ...changes
      .filter((c) => !c.undoneAt)
      .map((c) => ({ at: c.at, text: `${PLACE_NAME[c.place]}: ‘${CARD_NAME[c.to]}’로 바꿨어요.` })),
    ...changes
      .filter((c) => c.undoneAt && c.verdict?.is === 'fewer')
      .map((c) => ({ at: c.undoneAt ?? c.at, text: `${PLACE_NAME[c.place]}: 줄어서 되돌렸어요.` })),
    ...fixed.filter((f) => !f.undoneAt).map((f) => ({ at: f.at, text: FIXED_NAME[f.what] })),
  ]
  return events
    .filter(({ at }) => Date.parse(at) >= from)
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .map(({ text }) => text)
}

export function thisWeekText({ mode, state }: SalesView, now: string): string {
  if (!state) return STORE_AWAY
  if (mode !== 'on') return '멈춰 있어서 아무것도 안 바꿔요.'
  const [newest, ...more] = weekEvents(state, now)
  if (!newest) return '아무것도 안 바꿨어요.'
  return more.length > 0 ? `${newest} 그 밖에 ${more.length}가지 더 있어요.` : newest
}

// ── 이번 달 방향 ──────────────────────────────────────────────────────────────

const DIRECTION: Record<PostGoal, string> = {
  goal_own: '글마다 자기 페이지로 보내요.',
  goal_year: '모든 글을 2027 페이지로 보내요.',
  goal_calendar: '모든 글을 캘린더로 보내요.',
}

export function monthText({ mode, state, months, yearOnSale }: SalesView, now: string): string {
  const kept = mode === 'on' && state ? state.cards.post_goal : FIRST_VALUES.post_goal
  const goal = DIRECTION[goalServed(kept, socialDayKey(new Date(now)), yearOnSale)]
  if (mode !== 'on' || months === 'unread') return goal
  const day = dayKeyText(nextReviewDay(new Date(now), months))
  return `${goal} ${months.length === 0 ? '첫 달 점검은' : '다음 달 점검은'} ${day}이에요.`
}

/** 값이나 상품을 바꾸자는 제안. AI 는 혼자 못 바꾸니 첫 화면에 그대로 둔다. */
export function waitsForAYes({ months }: SalesView): string | null {
  const proposal = months === 'unread' ? '' : months[0]?.proposal
  return proposal ? `${proposal} Claude에게 좋아요 또는 싫어요라고 말해 주세요.` : null
}

// ── 고장 난 곳 ────────────────────────────────────────────────────────────────

export interface Broken {
  /** 지금 잘못된 것이 있다. */
  bad: boolean
  text: string
}

export function brokenText({ mode, state, report, reach }: SalesView): Broken {
  const { pay, answers, site } = report
  const bad: string[] = []
  if (mode === 'no_store') bad.push('저장해 둔 기록을 못 읽어요. AI가 쉬고 있어요.')
  if (payTrouble(pay).length > 0) bad.push('결제가 이상해요. 맨 위를 봐 주세요.')
  if (typeof answers.missing === 'number' && answers.missing > 0) {
    bad.push(`크레딧을 냈는데 답을 못 받은 일이 ${countText(answers.missing, '건')} 있어요.`)
  }
  if (site.last7.visitors === 0) bad.push('7일 동안 아무도 안 왔어요.')
  if (reach && reach.threads.limit < reach.threads.planned) {
    bad.push('사이트 설정 때문에 쓰레드 글이 덜 올라가요.')
  }
  if (mode === 'on' && isQuiet(state?.lastRun?.at, report.at)) bad.push('AI가 이틀 넘게 안 봤어요.')

  const unread = [
    pay.setup.state === 'unread' && '결제 설정',
    pay.paidWithoutCredits === 'unread' && '돈을 낸 사람의 크레딧',
    pay.windows.opened === 'unread' && '결제 창 수',
    answers.failed === 'unread' && '답이 안 나온 일',
    answers.missing === 'unread' && '못 받은 답',
    site.last7.sales === 'unread' && '판매 수',
  ].filter((name): name is string => !!name)
  const rest = unread.length > 0 ? `지금 확인 못 한 것: ${unread.join(', ')}.` : ''
  if (bad.length > 0) return { bad: true, text: [...bad, rest].filter(Boolean).join(' ') }
  return { bad: false, text: rest ? `${rest} 나머지는 괜찮아요.` : '없어요.' }
}

// ── 까닭과 증거 ───────────────────────────────────────────────────────────────

export function reasonsNotProof({ site }: SalesReport): string | null {
  const came = site.last7.visitors
  return typeof came === 'number' && came < PROOF_VISITORS
    ? '아직 온 사람이 적어서, AI가 짐작으로 골라요.'
    : null
}

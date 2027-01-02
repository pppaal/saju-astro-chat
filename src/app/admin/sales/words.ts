// "매출 AI" 화면의 모든 말. 순수 함수라 화면과 테스트가 같이 쓴다.
//
// 지키는 것: 읽지 못한 숫자를 0 으로 쓰지 않는다. 서로 다른 숫자는 나란히 두고 "몇 명 남았다"로 말하지 않는다.
// 사람이 적으면 "아직 몰라요"라고 쓴다. 팔린다고 약속하지 않는다.

import { KST_OFFSET_MS } from '@/lib/admin/businessDay'
import { socialDayKey } from '@/lib/social/dayKey'
import { CARD_NAME } from '@/lib/sales/cards'
import {
  CARD_PLACES,
  CARDS_AT,
  DEAD_BUTTONS,
  FIRST_CARDS,
  LEAK_MIN_PEOPLE,
  ONE_BUYS_IN,
  SALES_DAY_CAP_USD,
  SALES_MONTH_CAP_USD,
  SALES_PRODUCTS,
  type CardCount,
  type CardId,
  type CardPlace,
  type Count,
  type Leak,
  type LeakPair,
  type PlanReason,
  type RunOutcome,
  type SalesMode,
  type SalesPlan,
  type SalesProduct,
  type SalesReport,
  type SalesStep,
  type SalesStore,
  type SalesWindow,
  type SiteStep,
  type WindowKey,
} from '@/lib/sales/types'

/** 한 주에 팔고 싶은 수. */
export const WEEK_GOAL = 1

export const PRODUCT_NAME: Record<SalesProduct, string> = {
  tarot: '타로',
  year: '2027 리포트',
  couple: '커플 리포트',
  counselor: '상담사',
  calendar: '캘린더',
}

export const PLACE_NAME: Record<CardPlace, string> = {
  calendar: '캘린더 결과 아래',
  couple: '커플 결과 아래',
  daily: '오늘의 타로 아래',
}

export const WINDOW_NAME: Record<WindowKey, string> = {
  today: '오늘',
  yesterday: '어제',
  last7: '지난 7일',
  prev7: '그 전 7일',
  last28: '지난 28일',
}

// ── 숫자와 날짜 ───────────────────────────────────────────────────────────────

const plain = (n: number) => n.toLocaleString('ko-KR')

/** 표의 한 칸. */
export function cellText(count: Count): string {
  if (typeof count === 'number') return plain(count)
  return { unread: '못 읽음', none: '–', new: '아직' }[count]
}

/** 단위가 붙은 숫자. 사람 수는 대략이라 `about` 이면 "약"을 붙인다. */
export function countText(count: Count, unit: '명' | '건', about = false): string {
  if (typeof count !== 'number') {
    return { unread: '못 읽었어요', none: '없는 숫자예요', new: '아직 세는 중이에요' }[count]
  }
  return `${about && count > 0 ? '약 ' : ''}${plain(count)}${unit}`
}

export function moneyText(cents: Count): string {
  if (typeof cents !== 'number') return cellText(cents)
  return `$${cents % 100 === 0 ? plain(cents / 100) : (cents / 100).toFixed(2)}`
}

const kst = (iso: string) => new Date(new Date(iso).getTime() + KST_OFFSET_MS)

/** '1월 4일' (한국 날짜). */
export function dayText(iso: string): string {
  const d = kst(iso)
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일`
}

function clockText(iso: string): string {
  const d = kst(iso)
  const h = d.getUTCHours()
  return `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}:${String(d.getUTCMinutes()).padStart(2, '0')}`
}

const usDay = (at: number) => {
  const [, month, day] = socialDayKey(new Date(at)).split('-').map(Number)
  return `${month}월 ${day}일`
}

/** '12월 26일~1월 1일' (미국 동부 날짜, 마지막 날 포함). */
export function windowDays({ from, to }: SalesWindow): string {
  return `${usDay(Date.parse(from))}~${usDay(Date.parse(to) - 1)}`
}

// ── 지금 어떤 상태인가 ────────────────────────────────────────────────────────

export const MODE: Record<SalesMode, { label: string; title?: string; lines: string[] }> = {
  on: { label: '켜짐', lines: [] },
  stopped: {
    label: '멈춤',
    title: '멈춰 있어요.',
    lines: [
      '분석도 안 하고 아무것도 안 바꿔요. 손님은 원래 카드를 봐요.',
      '숫자는 계속 세고 있어요. 맨 아래에서 다시 켤 수 있어요.',
    ],
  },
  off: {
    label: '꺼짐',
    title: '사이트 설정에서 꺼져 있어요.',
    lines: [
      '분석도 안 하고 아무것도 안 바꿔요. 숫자는 계속 세고 있어요.',
      '이 화면에서는 켤 수 없어요. Vercel 설정에서 SALES_AI를 지우고 다시 배포하면 켜져요.',
    ],
  },
  no_store: {
    label: '기록 못 읽음',
    title: '기록을 둔 곳이 지금 답하지 않아요.',
    lines: [
      'AI의 분석과 바꾼 것을 볼 수 없어요. 그동안은 아무것도 안 바뀌고, 손님은 원래 카드를 봐요.',
      '아래 숫자는 그대로 볼 수 있어요. 잠시 뒤 새로고침을 눌러 보세요.',
    ],
  },
}

/** 하루 한 번 도는데 이만큼 조용하면 말한다. */
const QUIET_HOURS = 50

/** 제목 아래 한 줄. */
export function lastLook({ mode, state }: SalesStore, now: string): string | null {
  if (!state) return null
  if (!state.lastRun) return 'AI가 아직 한 번도 안 봤어요.'
  const { at } = state.lastRun
  const looked = `마지막으로 본 때: ${dayText(at)} ${clockText(at)}`
  const quiet = Date.parse(now) - Date.parse(at) > QUIET_HOURS * 3_600_000
  return mode === 'on' && quiet ? `${looked}. 하루에 한 번 봐야 하는데 멈춰 있어요.` : looked
}

// ── 맨 위 ─────────────────────────────────────────────────────────────────────

export function goalText(sales: Count): string {
  if (typeof sales !== 'number') return '0건이라는 뜻이 아니에요.'
  return sales >= WEEK_GOAL ? `목표 ${WEEK_GOAL}건을 채웠어요` : `목표는 ${WEEK_GOAL}건이에요`
}

/** 어느 상품에서 팔렸나. 모르면 모른다고 쓴다. */
export function soldWhere(report: SalesReport, window: WindowKey): string | null {
  const sold = SALES_PRODUCTS.flatMap((product) => {
    const n = report.products[product][window].sold
    return typeof n === 'number' && n > 0 ? [`${PRODUCT_NAME[product]} ${plain(n)}건`] : []
  })
  const unknown = report.unknownSales[window]
  if (typeof unknown === 'number' && unknown > 0) {
    sold.push(`어디서 왔는지 모름 ${plain(unknown)}건`)
  }
  return sold.length > 0 ? `팔린 곳: ${sold.join(', ')}` : null
}

/** 숫자 아래 짧은 문장들, 많아야 셋. */
export function topLines(report: SalesReport): string[] {
  const lines: string[] = []
  const { visitors, sales } = report.site.today
  if (typeof visitors === 'number' && typeof sales === 'number') {
    const came =
      visitors > 0 ? `오늘은 지금까지 약 ${plain(visitors)}명이 왔고` : '오늘은 아직 온 사람이 없고'
    lines.push(`${came}, ${sales > 0 ? `${plain(sales)}건 팔렸어요` : '판매는 0건이에요'}.`)
  }
  const dry = report.daysWithoutSale
  if (dry === 'never') lines.push('아직 한 번도 팔린 적이 없어요.')
  else if (typeof dry === 'number' && dry > 0) lines.push(`판매 없이 ${plain(dry)}일이 지났어요.`)

  const week = report.site.last7
  if (week.visitors === 0) {
    lines.push('지난 7일에 온 사람이 없어요. 사이트가 열리는지 한번 봐 주세요.')
  } else if (week.sales === 0 && typeof report.noSaleChance === 'number') {
    lines.push(
      `손님 ${ONE_BUYS_IN}명 중 1명이 산다고 치면, 이만큼 와도 한 주에 하나도 안 팔릴 확률이 ${report.noSaleChance}%예요.`
    )
  }
  return lines
}

/**
 * 버튼이 안 눌린 날이 들어간 기간이 있으면 한 줄. 두 주를 나란히 보는 맨 위에 쓰고,
 * 두 주가 다 지나갔으면 28일 표 아래에 쓴다.
 */
export function deadButtonsText(
  windows: SalesReport['windows'],
  place: 'top' | 'table'
): string | null {
  const keys = (['last7', 'prev7', 'last28'] as const).filter((key) => windows[key].deadButtons)
  const atTop = keys.includes('last7') || keys.includes('prev7')
  if (keys.length === 0 || atTop !== (place === 'top')) return null
  const { from, to } = DEAD_BUTTONS
  const hours = Math.round((Date.parse(to) - Date.parse(from)) / 3_600_000)
  const names = keys.map((key) => WINDOW_NAME[key]).join(', ')
  return `${dayText(from)}에 ${hours}시간쯤 사이트 버튼이 안 눌렸어요. 그래서 ${names} 숫자는 실제보다 적어요.`
}

// ── AI 의 분석 ────────────────────────────────────────────────────────────────

export const FIRST_ANALYSIS =
  '아직 분석한 적이 없어요. 매주 월요일 오후 3시쯤 해요. 지금 보려면 맨 아래 ‘지금 분석하기’를 누르세요.'

const REASON: Record<PlanReason, string> = {
  weekly: '월요일마다 하는 분석',
  dry: '7일 동안 안 팔려서 한 번 더',
  asked: '직접 눌러서 한 분석',
}
export const planWhen = (plan: SalesPlan) => `${dayText(plan.at)} · ${REASON[plan.reason]}`

const placeOf = (card: CardId): CardPlace | undefined =>
  CARD_PLACES.find((place) => (CARDS_AT[place] as readonly CardId[]).includes(card))

/** 카드의 이름. AI 가 손대기 전에 있던 카드는 어디서나 같은 말로. */
export const cardName = (card: CardId): string =>
  Object.values(FIRST_CARDS).includes(card) ? '원래 카드' : CARD_NAME[card]

/** 카드 하나를 본 사람과 누른 사람. */
export function cardCountText({ shown, pressed }: CardCount): string {
  if (typeof shown !== 'number' && shown === pressed) {
    return `본 사람과 누른 사람은 ${countText(shown, '명')}.`
  }
  return `본 사람 ${countText(shown, '명')} · 누른 사람 ${countText(pressed, '명')}`
}

export function planPick(plan: SalesPlan): string {
  const place = plan.pick && placeOf(plan.pick)
  return plan.pick && place
    ? `${PLACE_NAME[place]}: ‘${cardName(plan.pick)}’로 바꿨어요.`
    : '이번에는 아무것도 안 바꿨어요.'
}

export const FROM_CODE = {
  analysis:
    'AI가 쓴 글에 확인 안 되는 숫자가 있어서 뺐어요. 이 글은 프로그램이 숫자만 보고 썼어요.',
  proposal: 'AI가 쓴 글은 확인을 통과하지 못했어요. 이 글은 프로그램이 썼어요.',
} satisfies Record<SalesPlan['fromCode'][number], string>

type Spent = SalesStore['spentUsd']
const usd = (n: number) => `$${n.toFixed(2)}`

export function spentText(spent: NonNullable<Spent>): string {
  return `AI에 쓴 돈: 오늘 ${usd(spent.day)} (한도 $${SALES_DAY_CAP_USD}), 이번 달 ${usd(spent.month)} (한도 $${SALES_MONTH_CAP_USD})`
}

/** 마지막 실행이 분석까지 못 간 까닭. 말할 것이 없으면 null. */
export function outcomeText(outcome: RunOutcome | undefined, spent: Spent): string | null {
  if (outcome === 'ai_failed') {
    return 'AI가 답을 끝내지 못했어요. 바뀐 건 없어요. 나중에 다시 눌러 주세요.'
  }
  if (outcome !== 'no_money') return null
  // 남은 돈이 더 적은 쪽이 막은 쪽이다.
  const monthIsFull = !spent || SALES_MONTH_CAP_USD - spent.month <= SALES_DAY_CAP_USD - spent.day
  return monthIsFull
    ? `이번 달 AI에 쓸 돈 $${SALES_MONTH_CAP_USD}가 거의 다 찼어요. 분석은 다음 달에 다시 해요. 숫자는 계속 세고 있어요.`
    : `오늘 AI에 쓸 돈 $${SALES_DAY_CAP_USD}가 거의 다 찼어요. 분석은 내일 다시 할 수 있어요. 숫자는 계속 세고 있어요.`
}

// ── 상품 표 ───────────────────────────────────────────────────────────────────

/** 표의 다섯 칸. `leak` 은 그 칸에서 막혔을 때의 이름. */
export const COLUMNS: { step: SalesStep; head: [string, string?]; leak?: LeakPair }[] = [
  { step: 'came', head: ['온', '사람'] },
  { step: 'got', head: ['무료', '결과'], leak: 'got' },
  { step: 'pressed', head: ['유료', '버튼'], leak: 'pressed' },
  { step: 'checkout', head: ['결제', '창'], leak: 'checkout' },
  { step: 'sold', head: ['팔림'] },
]

export const STEP_NAME: Record<SalesStep, string> = {
  came: '온 사람',
  got: '무료 결과를 본 사람',
  pressed: '유료 버튼을 누른 사람',
  signin: '로그인 창을 본 사람',
  stopped: '그날 로그인 안 한 사람',
  inapp: '앱 안이라 구글 로그인이 막힌 사람',
  no_credits: '크레딧이 모자란 사람',
  checkout: '결제 창으로 간 사람',
  used: '크레딧을 쓴 사람',
  used_paid: '산 크레딧을 쓴 사람',
  sold: '팔린 팩 (건)',
}

export const SITE_NAME: Record<SiteStep, string> = {
  visitors: '온 사람',
  members: '새 회원',
  checkout: '결제 창으로 간 사람',
  buyers: '산 사람',
  sales: '팔린 팩 (건)',
  cents: '들어온 돈',
}

const LEAK_AT: Record<LeakPair, string> = {
  got: '무료 결과 보기',
  pressed: '유료 버튼',
  signin: '로그인 창',
  checkout: '크레딧이 모자랄 때',
}

/** 막힌 곳의 앞 숫자와 뒤 숫자가 누구인지. `step` 은 앞 숫자의 칸. */
function leakPeople(at: LeakPair, got: Count): { step: SalesStep; from: string; to: string } {
  switch (at) {
    case 'got':
      return { step: 'came', from: '온 사람', to: '무료 결과를 본 사람' }
    case 'pressed':
      // 무료 결과를 셀 수 없는 상품은 온 사람과 나란히 본다.
      return typeof got === 'number'
        ? { step: 'got', from: '무료 결과를 본 사람', to: '누른 사람' }
        : { step: 'came', from: '온 사람', to: '누른 사람' }
    case 'signin':
      return { step: 'signin', from: '로그인 창을 본 사람', to: '로그인한 사람' }
    case 'checkout':
      return { step: 'no_credits', from: '크레딧이 모자란 사람', to: '결제 창으로 간 사람' }
  }
}

export interface LeakWords {
  /** 막힌 곳의 이름. 막힌 곳이 있을 때만. */
  place?: string
  text: string
}

export function leakWords(leak: Leak, counts: Record<SalesStep, Count>): LeakWords {
  switch (leak.kind) {
    case 'leak': {
      const { from, to } = leakPeople(leak.at, counts.got)
      return {
        place: `막힌 곳: ${LEAK_AT[leak.at]}`,
        text: `${from} ${plain(leak.from)}명, ${to} ${plain(leak.to)}명`,
      }
    }
    case 'few': {
      const { step, from } = leakPeople(leak.at, counts.got)
      // 0 은 두 가지다: 정말 없거나, 아직 덜 세었거나.
      if (leak.from > 0) return { text: `아직 몰라요. ${from}이 ${plain(leak.from)}명이라 적어요.` }
      return {
        text: `아직 몰라요. ${counts[step] === 0 ? `${from}이 없었어요.` : '세기 시작한 지 얼마 안 됐어요.'}`,
      }
    }
    case 'ok':
      return { text: '눈에 띄게 막힌 곳은 없어요.' }
    case 'unread':
      return { text: '못 읽은 숫자가 있어서 말할 수 없어요.' }
  }
}

/** 다섯 줄이 모두 "아직 몰라요"이면 한 번만 말한다. */
export function allTooFew(report: SalesReport): string | null {
  return SALES_PRODUCTS.every((product) => report.leaks[product].kind === 'few')
    ? '사람이 아직 적어서 어디서 막히는지 몰라요.'
    : null
}

/** 표 아래 작은 글씨. 표에 나온 표시만 설명한다. */
export function tableNotes(report: SalesReport): string[] {
  const cells = SALES_PRODUCTS.flatMap((product) =>
    COLUMNS.map(({ step }) => report.products[product].last28[step])
  )
  const notes = ['칸마다 따로 센 숫자예요. 사람 수는 대략이에요.']
  if (SALES_PRODUCTS.some((product) => report.leaks[product].kind === 'few')) {
    notes.push(`${LEAK_MIN_PEOPLE}명이 안 되면 막혔는지 말하지 않아요.`)
  }
  if (cells.includes('none')) notes.push('–는 그 상품에 없는 칸이에요.')
  if (cells.includes('new')) notes.push('‘아직’은 세기 시작한 지 얼마 안 됐다는 뜻이에요.')
  const unknown = report.unknownSales.last28
  if (unknown === 'unread') notes.push('어느 상품인지 모르는 판매는 읽지 못했어요.')
  else if (typeof unknown === 'number' && unknown > 0) {
    notes.push(`어느 상품인지 모르는 판매가 ${plain(unknown)}건 더 있어요.`)
  }
  return notes
}

export const HOW_WE_COUNT: readonly string[] = [
  '하루는 미국 동부 날짜예요. 오늘은 아직 안 끝나서 표에 안 넣어요.',
  '방문 표시가 날마다 바뀌어서, 이틀 온 사람은 두 명으로 셀 수 있어요.',
  '로봇과 로그인한 관리자는 빼요. 로그인 안 한 우리 방문은 가려낼 수 없어서 들어 있어요.',
  '‘막힌 곳’은 우리가 정한 기준으로 찾아요. 어림이라 틀릴 수 있어요.',
  '팔린 곳은 결제 창을 열기 전에 마지막으로 본 상품이에요. 환불한 것은 빼요.',
  '들어온 돈은 팩의 정가로 계산해요.',
]

// ── 바꾼 것 ───────────────────────────────────────────────────────────────────

export const MINUTES = '손님 화면에는 몇 분 안에 바뀌어요.'

// ── 단추를 누른 뒤 ────────────────────────────────────────────────────────────

const REFUSED: Record<string, string> = {
  locked: '지금 다른 분석이 돌고 있어요. 몇 분 뒤에 새로고침해 주세요.',
  stopped: '멈춰 있어서 분석하지 않았어요. 먼저 다시 켜 주세요.',
  off: '사이트 설정에서 꺼져 있어서 분석하지 않았어요.',
  moved_on: '그 뒤에 또 바뀌어서 이건 되돌릴 수 없어요. 새로고침해 주세요.',
  not_found: '이 기록을 찾지 못했어요. 새로고침해 주세요.',
  not_saved: '저장이 안 돼서 아무것도 바뀌지 않았어요. 잠시 뒤 다시 눌러 주세요.',
}

/** 서버가 거절한 까닭. 모르는 까닭이면 그대로 말한다. */
export function refusedText(code: unknown, analyzing: boolean): string {
  if (typeof code === 'string' && Object.hasOwn(REFUSED, code)) return REFUSED[code]
  // 폰 화면이 꺼지면 연결이 끊기지만 분석은 서버에서 끝까지 간다.
  return analyzing
    ? '답을 받기 전에 연결이 끊겼어요. 분석은 계속되고 있을 수 있어요. 몇 분 뒤에 새로고침해 주세요.'
    : '하지 못했어요. 새로고침한 뒤 다시 눌러 주세요.'
}

// "매출 AI" 화면의 모든 말. 순수 함수라 화면과 테스트가 같이 쓴다.
//
// 지키는 것: 읽지 못한 숫자를 0 으로 쓰지 않는다. 서로 다른 숫자는 나란히 두고 "몇 명 남았다"로 말하지 않는다.
// 사람이 적으면 "아직 몰라요"라고 쓴다. 팔린다고 약속하지 않는다.

import { KST_OFFSET_MS } from '@/lib/admin/businessDay'
import { socialDayKey } from '@/lib/social/dayKey'
import { CARD_NAME } from '@/lib/sales/cards'
import { leakPeople, PLACE_NAME, PRODUCT_NAME, WINDOW_NAME } from '@/lib/sales/names'
import {
  ASKED_DAY_CAP_USD,
  ASKED_MONTH_CAP_USD,
  DEAD_BUTTONS,
  LEAK_MIN_PEOPLE,
  ONE_BUYS_IN,
  SALES_DAY_CAP_USD,
  SALES_MONTH_CAP_USD,
  SALES_PRODUCTS,
  type CardChange,
  type CardCount,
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
  type WindowKey,
} from '@/lib/sales/types'

/** 한 주에 팔고 싶은 수. */
export const WEEK_GOAL = 1

// ── 숫자와 날짜 ───────────────────────────────────────────────────────────────

export const plain = (n: number) => n.toLocaleString('ko-KR')

/** 표의 한 칸. */
export function cellText(count: Count): string {
  if (typeof count === 'number') return plain(count)
  return { unread: '못 읽음', none: '–', new: '아직' }[count]
}

/** 단위가 붙은 숫자. 사람 수는 대략이라 `about` 이면 "약"을 붙인다. */
export function countText(count: Count, unit: '명' | '건' | '번', about = false): string {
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

/** '2월 1일'. 이미 미국 날짜인 'YYYY-MM-DD' 그대로. */
export function dayKeyText(day: string): string {
  const [, month, date] = day.split('-').map(Number)
  return `${month}월 ${date}일`
}

function clockText(iso: string): string {
  const d = kst(iso)
  const h = d.getUTCHours()
  return `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}:${String(d.getUTCMinutes()).padStart(2, '0')}`
}

const usDay = (at: number) => dayKeyText(socialDayKey(new Date(at)))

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
      '분석도 안 하고 아무것도 안 바꿔요. 손님은 처음 화면을 보고, 새 만화와 글은 눌러 줘야 올라가요.',
      '숫자는 계속 세고 있어요. 맨 아래에서 다시 켤 수 있어요.',
    ],
  },
  off: {
    label: '꺼짐',
    title: '사이트 설정에서 꺼져 있어요.',
    lines: [
      '분석도 안 하고 아무것도 안 바꿔요. 새 만화와 글은 눌러 줘야 올라가요. 숫자는 계속 세고 있어요.',
      '누가 설정에서 일부러 끈 거예요. 다시 켜고 싶을 때만 Claude에게 「매출 AI를 켜 줘」라고 말하세요.',
    ],
  },
  no_store: {
    label: '기록 못 읽음',
    title: '저장해 둔 기록을 지금 못 읽어요.',
    lines: [
      'AI의 분석과 바꾼 것을 볼 수 없어요. 그동안은 아무것도 안 바뀌고, 손님은 처음 화면을 봐요.',
      '아래 숫자는 그대로 볼 수 있어요. 잠시 뒤 새로고침을 눌러 보세요.',
    ],
  },
}

/** 하루 한 번 도는데 이만큼 조용하면 말한다. */
const QUIET_HOURS = 50
export const isQuiet = (lastRunAt: string | undefined, now: string): boolean =>
  lastRunAt !== undefined && Date.parse(now) - Date.parse(lastRunAt) > QUIET_HOURS * 3_600_000

/** 제목 아래 한 줄. */
export function lastLook({ mode, state }: SalesStore, now: string): string | null {
  if (!state) return null
  if (!state.lastRun) return 'AI가 아직 한 번도 안 봤어요.'
  const { at } = state.lastRun
  const looked = `마지막으로 본 때: ${dayText(at)} ${clockText(at)}`
  return mode === 'on' && isQuiet(at, now)
    ? `${looked}. 하루에 한 번 봐야 하는데 멈춰 있어요.`
    : looked
}

// ── 맨 위 ─────────────────────────────────────────────────────────────────────

export function goalText(sales: Count): string {
  if (typeof sales !== 'number') return '지금 못 읽었어요. 0건이 아닐 수 있어요.'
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
    sold.push(`어느 상품인지 모름 ${plain(unknown)}건`)
  }
  return sold.length > 0 ? `팔린 곳: ${sold.join(', ')}` : null
}

/** 오늘 온 사람과 판매. 하나만 읽었으면 그것만 말하고 나머지는 못 읽었다고 쓴다. */
function todayLine({ visitors, sales }: SalesReport['site']['today']): string | null {
  const today = '오늘(미국 날짜)은'
  if (typeof visitors !== 'number') {
    return typeof sales === 'number' && sales > 0
      ? `${today} 지금까지 ${plain(sales)}건 팔렸어요. 온 사람 수는 못 읽었어요.`
      : null
  }
  const came = visitors > 0 ? `지금까지 약 ${plain(visitors)}명이 왔` : '아직 온 사람이 없'
  if (typeof sales !== 'number') return `${today} ${came}어요. 판매 수는 못 읽었어요.`
  return `${today} ${came}고, ${sales > 0 ? `${plain(sales)}건 팔렸어요` : '판매는 0건이에요'}.`
}

/**
 * 안 팔린 한 주가 우연일 수 있는지. 1 과 99 는 "그보다 더"라는 뜻이다 (types.ts). 한 주만의 이야기라, 몇 주째 안 팔린 때에도
 * 맞도록 안심시키는 말은 쓰지 않는다.
 */
function chanceLine(percent: number): string {
  if (percent <= 1) {
    return '이만큼 왔는데 하나도 안 팔리는 주는 100번에 한 번도 안 돼요. 어디서 막히는지는 ‘상품 다섯 개’에 있어요.'
  }
  if (percent >= 99) {
    return '온 사람이 이만큼이면 거의 늘 하나도 안 팔려요. 그러니 이번 주만 보고는 아직 몰라요.'
  }
  return (
    `이 정도 손님이면 하나도 안 팔리는 주가 100번에 ${percent}번쯤이에요. ` +
    (percent >= 20
      ? '그러니 이번 주만 보고는 아직 몰라요.'
      : '어디서 막히는지는 ‘상품 다섯 개’에 있어요.')
  )
}

/** 이보다 짧으면 이번 주에 팔린 것이라, "판매 없이 며칠"이 좋은 소식 아래에서 이상하게 들린다. */
const DRY_FROM_DAYS = 7

/** 첫 화면 끝의 짧은 문장들. */
export function topLines(report: SalesReport): string[] {
  const today = todayLine(report.site.today)
  const lines = today ? [today] : []
  const dry = report.daysWithoutSale
  if (dry === 'never') lines.push('아직 한 번도 팔린 적이 없어요.')
  else if (typeof dry === 'number' && dry >= DRY_FROM_DAYS) {
    lines.push(`판매 없이 ${plain(dry)}일이 지났어요.`)
  }

  const week = report.site.last7
  if (week.visitors === 0) {
    lines.push('지난 7일에 온 사람이 없어요. 사이트가 열리는지 한번 봐 주세요.')
  } else if (week.sales === 0 && typeof report.noSaleChance === 'number') {
    lines.push(chanceLine(report.noSaleChance))
  }
  const unpriced = unpricedText(report, 'last7')
  if (unpriced) lines.push(unpriced)
  return lines
}

function unpricedText(report: SalesReport, window: WindowKey): string | null {
  const count = report.unpricedSales[window]
  return typeof count === 'number' && count > 0
    ? `팔린 팩 ${plain(count)}건은 값을 몰라서 들어온 돈에 안 넣었어요.`
    : null
}

/**
 * 버튼이 안 눌린 날이 들어간 기간이 있으면 한 줄. 첫 화면에 나오는 기간이면 거기에 쓰고,
 * 28일에만 남았으면 28일 표 아래에 쓴다.
 */
export function deadButtonsText(
  windows: SalesReport['windows'],
  place: 'top' | 'table'
): string | null {
  const keys = (Object.keys(WINDOW_NAME) as WindowKey[]).filter((key) => windows[key].deadButtons)
  const atTop = keys.some((key) => key !== 'last28')
  if (keys.length === 0 || atTop !== (place === 'top')) return null
  const { from, to } = DEAD_BUTTONS
  const hours = Math.round((Date.parse(to) - Date.parse(from)) / 3_600_000)
  const names = keys.map((key) => WINDOW_NAME[key]).join(', ')
  return `한국 시간 ${dayText(from)}에 ${hours}시간쯤 사이트 버튼이 안 눌렸어요. 그래서 ${names} 숫자는 실제보다 적어요.`
}

// ── AI 의 분석 ────────────────────────────────────────────────────────────────

export const FIRST_ANALYSIS =
  '아직 분석한 적이 없어요. 매주 월요일 오후 3시쯤 해요. 지금 보려면 맨 아래 ‘지금 분석하기’를 누르세요.'

const REASON: Record<PlanReason, string> = {
  weekly: '월요일마다 하는 분석',
  dry: '오래 안 팔려서 한 번 더',
  asked: '직접 눌러서 한 분석',
}
export const planWhen = (plan: SalesPlan) => `${dayText(plan.at)} · ${REASON[plan.reason]}`

/** 카드 하나를 본 사람과 누른 사람. */
export function cardCountText({ shown, pressed }: CardCount): string {
  if (shown === 'unread' && pressed === 'unread') return '본 사람 수와 누른 사람 수를 못 읽었어요.'
  if (shown === 'new' && pressed === 'new') return '본 사람과 누른 사람은 아직 세는 중이에요.'
  const people = (count: Count) =>
    typeof count === 'number' ? `${plain(count)}명` : cellText(count)
  return `본 사람 ${people(shown)} · 누른 사람 ${people(pressed)}`
}

/** `changes`: 새것이 먼저. 되돌린 카드를 아직 걸려 있는 것처럼 말하지 않는다. */
export function planPick({ pick }: SalesPlan, changes: CardChange[]): string {
  const change = changes.find(({ to }) => to === pick)
  if (!pick || !change) return '이번에는 아무것도 안 바꿨어요.'
  return `${PLACE_NAME[change.place]}: ‘${CARD_NAME[pick]}’로 ${change.undoneAt ? '바꿨다가 되돌렸어요' : '바꿨어요'}.`
}

export const FROM_CODE = {
  analysis: 'AI 글에 틀린 데가 있어서 뺐어요. 대신 숫자만 보고 쓴 짧은 글이에요.',
  proposal: 'AI 글에 틀린 데가 있어서 뺐어요. 대신 미리 준비해 둔 글이에요.',
  order: 'AI가 고른 번호가 목록에 없어서, 목록의 첫 번째 일로 했어요.',
} satisfies Record<SalesPlan['fromCode'][number], string>

type Spent = SalesStore['spentUsd']
const usd = (n: number) => `$${n.toFixed(2)}`

export function spentText(spent: NonNullable<Spent>): string {
  return `AI에 쓴 돈: 오늘 ${usd(spent.day)} (한도 $${SALES_DAY_CAP_USD}), 이번 달 ${usd(spent.month)} (한도 $${SALES_MONTH_CAP_USD})`
}

/** 한 번 부를 때 미리 떼어 두는 돈보다 조금 많은 값. 이만큼 남아 있으면 그 한도에 걸린 것이 아니다. */
const ONE_CALL_USD = 0.75

/** 마지막 실행이 분석까지 못 간 까닭. 말할 것이 없으면 null. */
export function outcomeText(outcome: RunOutcome | undefined, spent: Spent): string | null {
  if (outcome === 'ai_failed') {
    return 'AI가 답을 끝내지 못했어요. 바뀐 건 없어요. 나중에 다시 눌러 주세요.'
  }
  if (outcome === 'unread') {
    return '숫자를 못 읽어서 AI에게 묻지 않았어요. 돈도 안 썼고, 바뀐 것도 없어요.'
  }
  if (outcome !== 'no_money') return null
  if (
    spent &&
    SALES_DAY_CAP_USD - spent.day >= ONE_CALL_USD &&
    SALES_MONTH_CAP_USD - spent.month >= ONE_CALL_USD
  ) {
    // 전체 한도는 남았으니 단추에만 있는 작은 한도다 (spend.ts).
    return ASKED_MONTH_CAP_USD - spent.month <= ASKED_DAY_CAP_USD - spent.day
      ? '이번 달에는 ‘지금 분석하기’를 다 썼어요. 월요일 분석은 그대로 해요.'
      : '오늘은 ‘지금 분석하기’를 다 썼어요. 내일 다시 누를 수 있어요.'
  }
  // 남은 돈이 더 적은 쪽이 막은 쪽이다.
  const monthIsFull = !spent || SALES_MONTH_CAP_USD - spent.month <= SALES_DAY_CAP_USD - spent.day
  return monthIsFull
    ? `이번 달 AI에 쓸 돈 $${SALES_MONTH_CAP_USD}가 거의 다 찼어요. 분석은 다음 달에 다시 해요. 숫자는 계속 세고 있어요.`
    : `오늘 AI에 쓸 돈 $${SALES_DAY_CAP_USD}가 거의 다 찼어요. 분석은 내일 다시 할 수 있어요. 숫자는 계속 세고 있어요.`
}

const OLD_PLAN_DAYS = 8

/** 월요일 분석이 실패해도 다음 날 실행은 '봤음'으로 끝나서, 글이 오래됐는지는 글의 날짜로 본다. */
export function oldPlanText({ mode, state }: SalesStore, now: string): string | null {
  const age = state?.plan ? Date.parse(now) - Date.parse(state.plan.at) : 0
  return mode === 'on' && age > OLD_PLAN_DAYS * 86_400_000
    ? '오래된 글이에요. 그 뒤로 새 분석이 없어요. 맨 아래 ‘지금 분석하기’를 누르면 새로 써요.'
    : null
}

// ── 상품 표 ───────────────────────────────────────────────────────────────────

/** 표의 다섯 칸. `leak` 은 그 칸에서 막혔을 때의 이름. */
export const COLUMNS: { step: SalesStep; head: [string, string?]; leak?: LeakPair }[] = [
  { step: 'came', head: ['온', '사람'] },
  { step: 'got', head: ['무료', '결과'], leak: 'got' },
  { step: 'pressed', head: ['다음', '단계'], leak: 'pressed' },
  { step: 'checkout', head: ['결제', '창'], leak: 'checkout' },
  { step: 'sold', head: ['팔림'] },
]

const LEAK_AT: Record<LeakPair, string> = {
  got: '무료 결과 보기',
  pressed: '다음 단계로 가기',
  signin: '로그인 창',
  checkout: '크레딧이 떨어진 뒤',
}

export interface LeakWords {
  /** 막힌 것 같은 곳의 이름. 있을 때만. */
  place?: string
  text: string
}

export function leakWords(
  leak: Leak,
  product: SalesProduct,
  counts: Record<SalesStep, Count>
): LeakWords {
  switch (leak.kind) {
    case 'leak': {
      const { from, to } = leakPeople(leak.at, product, counts)
      return {
        place: `막힌 것 같은 곳: ${LEAK_AT[leak.at]}`,
        text: `${from} ${plain(leak.from)}명, ${to} ${plain(leak.to)}명`,
      }
    }
    case 'few': {
      const { from } = leakPeople(leak.at, product, counts)
      const n = plain(leak.from)
      if (leak.fineBefore) {
        return { text: `${from}이 ${n}명뿐이라 그다음은 아직 몰라요. 그 앞은 괜찮아 보여요.` }
      }
      return {
        text: `아직 몰라요. ${leak.from > 0 ? `${from}이 ${n}명이라 적어요.` : `${from}이 없었어요.`}`,
      }
    }
    case 'new':
      return { text: '아직 몰라요. 세기 시작한 지 얼마 안 됐어요.' }
    case 'ok':
      return { text: '눈에 띄게 막힌 곳은 없어요.' }
    case 'unread':
      return { text: '못 읽은 숫자가 있어서 말할 수 없어요.' }
  }
}

/** 접힌 줄: 막힌 것 같은 상품의 이름. */
export function productsHint(report: SalesReport): string {
  const stuck = SALES_PRODUCTS.filter((product) => report.leaks[product].kind === 'leak')
  if (stuck.length > 0) {
    return `막힌 것 같은 곳: ${stuck.map((product) => PRODUCT_NAME[product]).join(', ')}`
  }
  const kinds = SALES_PRODUCTS.map((product) => report.leaks[product].kind)
  if (kinds.every((kind) => kind === 'unread')) return '못 읽었어요.'
  return kinds.includes('ok') ? '눈에 띄게 막힌 곳은 없어요.' : '어디서 막히는지 아직 몰라요.'
}

/** 다섯 줄이 모두 같은 까닭으로 "아직 몰라요"이면 한 번만 말한다. */
export function sameForAll(report: SalesReport): string | null {
  const leaks = SALES_PRODUCTS.map((product) => report.leaks[product])
  if (leaks.every((leak) => leak.kind === 'few' && !leak.fineBefore)) {
    return '사람이 아직 적어서 어디서 막히는지 몰라요.'
  }
  return leaks.every((leak) => leak.kind === 'new')
    ? '세기 시작한 지 얼마 안 돼서 어디서 막히는지 아직 몰라요.'
    : null
}

/** 표 아래 작은 글씨. 표에 나온 표시만 설명한다. */
export function tableNotes(report: SalesReport): string[] {
  const cells = SALES_PRODUCTS.flatMap((product) =>
    COLUMNS.map(({ step }) => report.products[product].last28[step])
  )
  const notes = ['칸마다 따로 센 숫자라서 서로 빼면 안 맞아요. 사람 수는 대략이에요.']
  if (SALES_PRODUCTS.some((product) => report.leaks[product].kind === 'few')) {
    notes.push(`${LEAK_MIN_PEOPLE}명보다 적으면 아직 모른다고 써요.`)
  }
  if (cells.includes('none')) notes.push('–는 그 상품에는 없는 단계라는 뜻이에요.')
  if (cells.includes('new')) notes.push('‘아직’은 세기 시작한 지 얼마 안 됐다는 뜻이에요.')
  const unknown = report.unknownSales.last28
  if (unknown === 'unread') notes.push('어느 상품인지 모르는 판매는 읽지 못했어요.')
  else if (typeof unknown === 'number' && unknown > 0) {
    notes.push(`어느 상품인지 모르는 판매가 ${plain(unknown)}건 더 있어요.`)
  }
  const unpriced = unpricedText(report, 'last28')
  if (unpriced) notes.push(unpriced)
  return notes
}

export const HOW_WE_COUNT: readonly string[] = [
  '하루는 미국 동부 날짜예요. 오늘은 아직 안 끝나서 표에 안 넣어요.',
  '같은 사람이 이틀 오면 두 명으로 셀 수 있어요.',
  '로봇과 로그인한 관리자는 빼요. 로그인 안 한 우리 방문은 가려낼 수 없어서 들어 있어요.',
  '다른 브라우저로 옮겨서 로그인한 사람은 로그인 안 한 사람으로 셀 수 있어요.',
  '답이 실패해서 크레딧을 돌려받은 사람도 ‘크레딧을 쓴 사람’에 들어 있어요.',
  '‘막힌 것 같은 곳’은 짐작이에요. 틀릴 수 있어요.',
  '팔린 곳은 결제 창을 열기 전에 마지막으로 본 상품이에요.',
  '환불한 것은 빼요. 다 쓴 팩을 Stripe에서 직접 환불하면 여기서는 몰라요.',
  '들어온 돈은 가격표 값으로 계산해요. 수수료는 안 뺐어요.',
  `‘하나도 안 팔리는 주’는 손님 ${ONE_BUYS_IN}명 중 1명이 산다고 치고 계산해요. 우리가 정한 숫자예요.`,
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
  // 늦게라도 저장됐을 수 있어서 "안 바뀌었다"고 단정하지 않는다.
  not_saved: '저장이 안 됐어요. 새로고침해서 보고, 그대로면 다시 눌러 주세요.',
}

/** 서버가 거절한 까닭. 모르는 까닭이면 그대로 말한다. */
export function refusedText(code: unknown, analyzing: boolean): string {
  if (typeof code === 'string' && Object.hasOwn(REFUSED, code)) return REFUSED[code]
  // 폰 화면이 꺼지면 연결이 끊기지만 분석은 서버에서 끝까지 간다.
  return analyzing
    ? '답을 받기 전에 연결이 끊겼어요. 분석은 계속되고 있을 수 있어요. 몇 분 뒤에 새로고침해 주세요.'
    : '하지 못했어요. 새로고침한 뒤 다시 눌러 주세요.'
}

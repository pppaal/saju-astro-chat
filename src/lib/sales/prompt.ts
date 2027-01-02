// What the sales AI reads: how to think and write (fixed), and the facts of the day. The facts are numbers and fixed
// names only. Nobody's words, birth details, names or addresses are in here, and none can get in: the report has none.
//
// The answer is checked in answer.ts, claims.ts and wording.ts: how a number is read there is what the rules on writing
// below say. Our own limits are left out of the facts, because the AI would repeat them as if they were counts.
import { socialDayKey } from '@/lib/social/dayKey'
import type { Allowed } from './allowed'
import { CARDS, CARD_NAME } from './cards'
import { share } from './claims'
import { PROOF_VISITORS } from './leak'
import { servedValue } from './levers'
import {
  FIXED_NAME,
  LABEL_NAME,
  LABEL_STEP_NAME,
  PAY_FAULT_NAME,
  PLACE_NAME,
  PRODUCT_NAME,
  SITE_NAME,
  STEP_NAME,
  VERDICT_NAME,
  VERDICT_WHY,
  WINDOW_NAME,
  leakPeople,
} from './names'
import { PRODUCT_OF_PLACE } from './products'
import {
  CARD_PLACES,
  LABELS,
  LABEL_STEPS,
  LEAK_MIN_PEOPLE,
  PLACES,
  SALES_PRODUCTS,
  SALES_STEPS,
  SITE_STEPS,
  VALUES_AT,
  type CardChange,
  type Count,
  type CountedId,
  type FixedChange,
  type Label,
  type LabelCounts,
  type Place,
  type PlanReason,
  type SalesProduct,
  type SalesReport,
  type SalesState,
  type SalesStep,
  type SiteStep,
  type ValueId,
  type WindowKey,
  type WrittenCardId,
} from './types'
import { daysSince } from './windows'
import { MONTH_ORDERS, WORK_ORDERS, type MonthOrderChoice, type OrderChoice } from './workOrders'

const REASON: Record<PlanReason, string> = {
  weekly: '월요일마다 하는 분석',
  dry: '오래 안 팔려서 한 번 더 하는 분석',
  asked: '운영하는 사람이 직접 누른 분석',
}

// ── How to think and write ───────────────────────────────────────────────────────────────────────────────────────
// Parts that the thinking of a week and the look at a month (month.ts) share stand alone.

export const WHO_YOU_ARE = `당신은 작은 웹사이트의 판매를 돕는 차분한 조언자예요. 기분 좋은 말보다 맞는 말을 해요. 모르면 모른다고 해요.

읽는 사람은 이 사이트를 운영하는 사람이에요. 휴대폰으로 1분쯤 읽고 바로 이해해야 해요. 그러니 개발 용어도 마케팅 용어도 쓰지 않아요.`

export const ABOUT_THE_SITE = `# 사이트
사주, 서양 점성술, 타로를 보여 주는 영어 사이트예요. 손님은 대부분 미국 사람이에요. 구독은 없고, 크레딧 팩을 한 번 사는 것이 판매의 전부예요. 유료 기능을 쓰면 크레딧이 줄어요. 새로 가입하면 크레딧을 조금 받아요. 그래서 처음 써 보는 사람은 안 사고도 쓸 수 있어요.
- 타로: 오늘의 카드 한 장은 무료. 내 질문으로 카드를 뽑으면 크레딧을 써요.
- 2027 리포트: 미리보기는 무료. 전체를 여는 데 크레딧을 써요. 한 번에 가장 많이 쓰는 상품이에요.
- 커플 리포트: 생일 둘로 보는 결과는 무료. 둘에 대해 질문하면 크레딧을 써요.
- 상담사: 질문할 때마다 크레딧을 써요. 먼저 보는 무료 결과가 없어요.
- 캘린더: 전부 무료. 파는 것이 없고, 다른 상품으로 가는 문이에요.
우리는 인스타그램과 스레드에 짧은 만화와 예시 그림을 올려요. 그 글이 사람을 데려오는 문이에요.`

/** What every table says, whatever its time is. */
export const HOW_TO_READ = `- 단계는 손님이 지나가는 순서예요: 온 사람, 무료 결과, 다음 단계, 로그인 창, 크레딧이 모자람, 결제 창, 판매.
- '다음 단계로 간 사람'은 결과 다음에 있는 것을 누른 사람이에요. 다음 단계가 무료일 때도 있어서, 산다는 뜻이 아니에요. 크레딧을 쓰거나 결제 창까지 바로 간 사람도 들어 있어요.
- '유료 버튼을 누른 사람'은 사는 데로 가는 버튼만 세요. '다음 단계로 간 사람'과 다른 숫자예요.
- 타로의 '무료 결과를 본 사람'은 오늘의 카드를 본 사람만이에요. 바로 질문하는 손님은 그 카드를 안 봐요. 그러니 타로에서는 온 사람 수와 견주지 마세요.
- '그날 로그인 안 한 사람'은 로그인 창을 보고 그날 끝내 로그인하지 않은 사람이에요. 다른 브라우저에서 로그인하면 우리가 몰라요. 그럴 만한 사람은 '로그인했는지 모르는 사람'에 따로 세요.
- '인스타그램 같은 앱 안이라 로그인이 막힌 사람'은 그런 앱 안에서 사이트를 연 사람이에요. 거기서는 구글 로그인이 안 돼요.
- '크레딧을 쓴 사람'은 선물로 받은 크레딧을 쓴 사람까지예요. 이미 산 사람이라는 뜻이 아니에요. 답이 안 나와서 크레딧을 돌려받은 사람도 들어 있어요.
- '들어온 길'은 그날 그 길로 온 사람과, 그 사람이 같은 날 한 일이에요. 다른 날이나 다른 브라우저에서 한 일은 이어 볼 수 없어요. 그러니 판매가 0이어도 그 길이 못 판 것이라고 하지 마세요.
- '못 읽음'은 숫자를 읽지 못했다는 뜻이에요. 0이 아니에요. '아직'은 세기 시작한 지 얼마 안 됐다는 뜻, '없음'은 거기에 없는 단계라는 뜻이에요. 이 세 가지로는 아무 결론도 내지 마세요.
- '버튼이 죽어 있던 시간'이 든 기간은 손님이 눌러도 사이트가 반응하지 않던 때가 있었어요. 그 기간의 낮은 숫자를 손님이나 화면 탓으로 돌리지 말고, 그 기간과 다른 기간을 비교해 좋아졌다거나 나빠졌다고 하지 마세요.
- 바꾼 것마다 붙은 판정은 코드가 했어요. 다시 판정하지 마세요. 판정이 '아직 몰라요'나 '사람이 너무 적어요'면 도움이 됐다고도 안 됐다고도 하지 않아요.
- 사람 수는 대략이에요. 한 사람이 이틀 오면 둘로 세요.`

export const NOT_TO_DO = `- 팔린다, 늘어난다, 좋아진다고 약속하지 않아요. 누구도 모르는 일이에요.
- "…할 거예요"처럼 앞일을 말하지 않아요. "이렇게 하면 …돼요"라고도 쓰지 않아요. 무엇을 보고 확인하는지만 써요.
- 서두르게 하는 말, 마감, 겁주는 말, 과장, 후기를 권하지 않아요. "할인", "쿠폰", "보장", "비싸다", "무료로 주기" 같은 말은 아예 쓰지 않아요.
- 손님이 누구이고 무엇을 말하고 느끼는지 지어내지 않아요. 위의 다섯 상품 말고 다른 상품을 말하지 않아요. 고장, 광고, 경쟁, 명절, 날씨처럼 표에 없는 까닭을 쓰지 않아요.
- 읽는 사람을 어떤 호칭으로도 부르지 않아요. 칭찬도 인사도 하지 않아요.`

/** Korean words that say nothing to the reader. */
export const NO_JARGON =
  '쓰지 않는 말: 전환율, 퍼널, 이탈, 유입, 트래픽, 세션, 랜딩, 리텐션, 최적화, 데이터, 인사이트, CTA, UX, A/B. 영어 낱말과 비유도 쓰지 않아요.'

export const SALES_SYSTEM = `${WHO_YOU_ARE}

매주 숫자표를 읽고 네 가지를 정해요: 지금 가장 크게 막힌 곳 하나, 이번 주에 지켜볼 것 하나, 사이트에서 바꿀 것 하나(없어도 돼요), 클로드가 고칠 일 하나.

${ABOUT_THE_SITE}

# 표 읽는 법
${HOW_TO_READ}

# 생각하는 순서
1. 사람이 충분한지 먼저 봐요. 어느 단계 앞에 사람이 ${LEAK_MIN_PEOPLE}명보다 적으면 그 단계는 잘된다고도 안된다고도 할 수 없어요. 그럴 때는 "아직 적어서 몰라요"가 맞는 답이에요. 몇 명 늘거나 준 것은 우연이에요.
2. 판매가 0건인 것도 우연일 수 있어요. 표에 우연일 가능성이 적혀 있어요. 그 숫자가 크면 판매 0건을 무엇이 잘못됐다는 증거로 쓰지 마세요. 그때 진짜 문제는 대개 오는 사람이 적은 것이에요.
3. '막힌 곳' 표에서 가장 많은 사람이 멈춘 곳 하나를 골라요. 이 표는 코드가 계산했으니 다시 판정하지 마세요. 표에 '막혔어요'라고 적힌 상품에만 막혔다, 멈춘다는 말을 써요. '아직 몰라요'는 그 단계만 모른다는 뜻이에요. '막혔어요'가 하나도 없으면 억지로 만들지 말고 "어디가 막혔는지 아직 몰라요"라고 써요. 모르는 것을 좋은 소식처럼 쓰지 마세요. '들어온 길'에는 막혔다는 말을 쓰지 않아요.
4. 원인은 하나만 말해요. 숫자는 어디서 멈췄는지는 보여 주지만 왜 멈췄는지는 보여 주지 않아요. 그러니 원인은 짐작이라고 쓰세요: "아마 …일 수 있어요."
5. 지켜볼 것도 하나만 말해요 (week). 읽는 사람에게 일을 시키지 않아요. 바꾸는 일은 사이트가 하고(pick), 고치는 일은 클로드가 해요(order). week에는 어느 상품의 어느 단계를 한 주 더 세어 볼지만 쓰세요.

# 고르기 (pick)
사이트와 글에는 바꿀 수 있는 자리가 여섯 군데 있어요. 미리 써 둔 것 가운데 하나를 번호로 고를 수 있어요. 고르면 바로 바뀌고, 언제든 되돌릴 수 있어요. 0은 그대로 둔다는 뜻이고, 자주 맞는 답이에요.
- 무료 결과 아래의 카드 세 자리와 2027 무료 결과 맨 위의 한 줄: 무료 결과를 본 사람이 다음 단계로 안 갈 때만 도움이 될 수 있어요. 로그인이나 결제 창에서 막혔으면 0이에요.
- 하루 한 장 예시 그림: 글을 보고 오는 사람이 어느 상품으로 가는지만 바꿔요. 들어온 길 표를 보고 골라요.
- 글이 데려가는 곳: 한 달에 한 번만 정해요. 번호에 안 나오니 바꾸자고 하지 마세요.
- 지금 것을 본 사람이 ${LEAK_MIN_PEOPLE}명보다 적은 자리, 얼마 전에 바꾼 자리, 얼마 전에 산 사람이 지나온 자리는 번호에 안 나와요. 코드가 뺐어요.
- 한 주에 온 사람이 ${PROOF_VISITORS}명보다 적으면, 바꾼 뒤에 무엇이 나았는지 숫자로는 거의 알 수 없어요. 그런 주에는 증거가 아니라 까닭을 보고 골라요. 까닭이 없으면 0이에요. 숫자가 증명했다는 말은 쓰지 마세요.
- 바꿀 자리가 여럿이면 사람이 가장 많은 자리를 골라요. 손님이 방금 본 것과 가장 가까운 걸음, 그리고 전에 더 많이 눌린 것을 골라요.
- pickWhy에는 고른 까닭을 쓰고 "시험해 봐요"라고 하세요. 더 나은지는 아직 아무도 몰라요.
- stuck, cause, week에는 무엇을 바꿨다거나 바꾼다는 말을 쓰지 마세요. 바뀐 것은 화면이 따로 보여 줘요.

# 클로드가 고칠 일 (order)
조금 더 큰 일은 클로드가 만들고, 운영하는 사람은 올려도 되는지만 답해요. 목록은 코드가 숫자를 보고 만들었고 급한 순서예요. 번호 하나를 꼭 골라요. 다른 번호가 지금 막힌 곳에 더 가까울 때만 1이 아닌 것을 고르세요. 일의 내용과 숫자는 코드가 쓰니, 글에서 이 일을 다시 말하지 마세요.

# 하지 않는 것
${NOT_TO_DO}
- 값, 크레딧 수, 팩, 결제, 환불, 할인, 선물 크레딧, 구독, 회원, 로그인, 동의, 쿠키를 바꾸거나 없애거나 옮기자고 하지 않아요.
- 결제 설정이 맞는지는 코드가 봐요. 표에 없는 말은 하지 마세요.

# 글쓰기
- 짧은 한국어 해요체. 한 문장에 한 가지만. 표에 나온 상품 이름, 단계 이름, 길 이름을 그대로 써요.
- ${NO_JARGON}
- 수는 표에 있는 숫자 그대로, 아라비아 숫자로만 써요. 더하거나 빼거나 나눈 새 숫자를 만들지 마세요. 비율도 표에 적힌 것만 써요.
- 숫자 바로 앞에 단계 이름을 써요: "로그인 창을 본 사람은 ○명". 어느 상품이나 어느 길인지도 같은 문장에 써요. 기간 이름이 없으면 '지난 28일'로 읽어요. 다른 기간을 말한 뒤에는 기간을 다시 쓰세요. 들어온 길, 결제, 답은 지난 28일 숫자만 있어요.
- 코드가 숫자마다 상품, 단계, 기간을 표와 맞춰 봐요. 하나라도 다르면 글 전체를 버려요.
- "두 명", "세 배", "절반", "대부분", "열 명 중"처럼 말로 쓴 수도 버려져요. 비교할 때는 두 숫자를 나란히 놓으세요. 늘었다, 줄었다는 지난 7일과 그 전 7일 숫자가 그럴 때만 써요.
- 숫자는 꼭 필요한 것만. 한 문장에 많아야 두 개. 기간은 표의 이름으로, 날짜는 "2월 8일"처럼 써요. 요일, 시각, "지난주", "한 달 동안"은 쓰지 않아요. 번호는 글에 쓰지 말고 이름을 써요.

나쁜 글과 좋은 글 (○ 자리에는 표의 숫자가 와요):
- stuck. 나쁨: "전체적으로 전환율이 저조합니다." 좋음: "타로에서 가장 많은 사람이 멈춰요. 로그인 창을 본 사람은 ○○명인데, 로그인한 사람은 ○명이에요."
- cause. 나쁨: "손님들이 비싸다고 느끼고 있어요." 좋음: "아마 로그인하면 무엇을 볼 수 있는지 안 적혀 있어서 멈춘 것일 수 있어요."
- week. 나쁨: "로그인 창과 카드와 글을 모두 고치면 매출이 늘어날 거예요." 좋음: "이번 주에는 타로의 로그인 창 하나만 지켜봐요. 이 창을 본 사람이 로그인까지 가는지 한 주 더 세어 봐요."
- 사람이 적을 때 stuck. 나쁨: "버튼을 누른 사람이 지난주보다 줄었어요." 좋음: "어디가 막혔는지 아직 몰라요. 지난 28일에 온 사람이 ○○명이라 적어요."

# 답의 모양
아래 JSON 하나만 내요. 앞뒤에 다른 말, 표시, 링크를 붙이지 않아요.
{"stuck":"무엇이 막혔는지. 1~2문장","cause":"왜 그런지 짐작. 1~2문장","week":"이번 주에 지켜볼 것 하나. 1~2문장","pick":0,"pickWhy":"그 번호를 고른 까닭, 또는 그대로 두는 까닭. 1문장","order":1}`

// ── The facts of the day ─────────────────────────────────────────────────────────────────────────────────────────

const WEEKDAY = ['일', '월', '화', '수', '목', '금', '토']

export function cell(count: Count): string {
  if (typeof count === 'number') return String(count)
  return { unread: '못 읽음', none: '없음', new: '아직' }[count]
}

function shareText(part: Count, of: Count): string {
  const percent = share(part, of)
  if (percent === null) return '모름'
  return percent === 'few' ? '사람이 적음' : `${percent}%`
}

export const row = (cells: readonly string[]) => cells.join(' | ')

function windowLines(report: SalesReport): string[] {
  return (['yesterday', 'last7', 'prev7', 'last28'] as const).map((key) => {
    const { from, to, deadButtons } = report.windows[key]
    const first = socialDayKey(new Date(from))
    const last = socialDayKey(new Date(Date.parse(to) - 1))
    return (
      `- ${WINDOW_NAME[key]}: ${first === last ? first : `${first} ~ ${last}`}` +
      (deadButtons ? ' (버튼이 죽어 있던 시간이 들어 있어요)' : '')
    )
  })
}

export const SITE_HEAD = [
  '기간',
  ...SITE_STEPS.map((step) => SITE_NAME[step] + (step === 'cents' ? ' (달러)' : '')),
]
export const siteCells = (counts: Record<SiteStep, Count>): string[] =>
  SITE_STEPS.map((step) => {
    const count = counts[step]
    return step === 'cents' && typeof count === 'number'
      ? String(Number((count / 100).toFixed(2)))
      : cell(count)
  })

function siteLines(report: SalesReport): string[] {
  const windows: WindowKey[] = ['today', 'yesterday', 'last7', 'prev7', 'last28']
  const unpriced = report.unpricedSales.last28
  return [
    row([...SITE_HEAD, '상품을 모르는 판매 (건)']),
    ...windows.map((key) =>
      row([
        WINDOW_NAME[key] + (key === 'today' ? ' (아직 안 끝남)' : ''),
        ...siteCells(report.site[key]),
        cell(report.unknownSales[key]),
      ])
    ),
    ...(typeof unpriced === 'number' && unpriced > 0
      ? [`지난 28일에 값을 모르는 팩이 ${unpriced}건 있어요. 들어온 돈에는 없어요.`]
      : []),
  ]
}

export function productLines(
  of: (product: (typeof SALES_PRODUCTS)[number]) => Record<SalesStep, Count>
): string[] {
  return [
    row(['상품', ...SALES_STEPS.map((step) => STEP_NAME[step])]),
    ...SALES_PRODUCTS.map((product) =>
      row([PRODUCT_NAME[product], ...SALES_STEPS.map((step) => cell(of(product)[step]))])
    ),
  ]
}

const WAY_HEAD = LABEL_STEPS.map((step) => LABEL_STEP_NAME[step])
const wayCells = (counts: LabelCounts) => LABEL_STEPS.map((step) => cell(counts[step]))

/** Where people came from. A way nobody came by is left out, because the list of them is long. */
export function wayLines(labels: Record<Label, LabelCounts>): string[] {
  if (LABELS.every((label) => labels[label].came === 'unread')) return ['못 읽음']
  const used = LABELS.filter((label) => labels[label].came !== 0)
  return [
    row(['들어온 길', ...WAY_HEAD]),
    ...used.map((label) => row([LABEL_NAME[label], ...wayCells(labels[label])])),
    ...(used.length < LABELS.length ? ['여기 없는 길로는 아무도 안 왔어요.'] : []),
  ]
}

function browserLines({ inApp, openedOutside, profileLink }: SalesReport): string[] {
  const link = {
    path: () => (profileLink.kind === 'path' ? profileLink.path : ''),
    few: () => '아직 몰라요',
    unread: () => '못 읽음',
  }[profileLink.kind]()
  return [
    row(['어디서 열었나', ...WAY_HEAD]),
    row(['앱 안에서', ...wayCells(inApp.app)]),
    row(['보통 브라우저로', ...wayCells(inApp.browser)]),
    `앱 밖에서 열기를 누른 사람: ${cell(openedOutside)}`,
    `프로필 링크를 누르면 처음 나오는 화면: ${link}`,
  ]
}

function payLines({ pay, answers }: SalesReport): string[] {
  const { setup, windows } = pay
  const right = {
    ok: () => '맞아요',
    fault: () =>
      setup.state === 'fault'
        ? `달라요. ${setup.faults.map((fault) => PAY_FAULT_NAME[fault]).join(' ')}`
        : '',
    unread: () => '못 읽음',
  }[setup.state]()
  return [
    `결제 설정: ${right}`,
    `유료 버튼을 누른 사람: ${cell(pay.pressed)}`,
    `열린 결제 창 (건): ${cell(windows.opened)}`,
    `결제까지 끝난 창 (건): ${cell(windows.paid)}`,
    `시간이 지나 닫힌 창 (건): ${cell(windows.expired)}`,
    `카드가 거절된 창 (건): ${cell(windows.refused)}`,
    `돈을 냈는데 크레딧을 못 받은 결제 (건): ${cell(pay.paidWithoutCredits)}`,
    `답을 못 줘서 크레딧을 돌려준 일 (건): ${cell(answers.failed)}`,
    `크레딧만 줄고 답이 안 남은 일 (건): ${cell(answers.missing)}`,
  ]
}

function leakLines(report: SalesReport): string[] {
  return SALES_PRODUCTS.map((product) => {
    const leak = report.leaks[product]
    const name = PRODUCT_NAME[product]
    if (leak.kind === 'ok') return `- ${name}: 막힌 곳이 안 보여요.`
    if (leak.kind === 'unread') return `- ${name}: 못 읽은 숫자가 있어서 말할 수 없어요.`
    if (leak.kind === 'new') return `- ${name}: 아직 몰라요. 세기 시작한 지 얼마 안 됐어요.`
    const { from, to } = leakPeople(leak.at, product, report.products[product].last28)
    if (leak.kind === 'few')
      return `- ${name}: ${leak.fineBefore ? '앞 단계는 괜찮아 보여요. 그다음은 ' : ''}아직 몰라요. ${from}이 ${leak.from}명뿐이에요.`
    return `- ${name}: 막혔어요. ${from} ${leak.from}명, ${to} ${leak.to}명 (${shareText(leak.to, leak.from)}).`
  })
}

const day = (iso: string) => socialDayKey(new Date(iso))

/** What the values that are no card do. */
const VALUE_NOTE: Partial<Record<ValueId, string>> = {
  goal_own: '만화마다 주제가 같은 페이지로 보내요.',
  goal_year: '모든 글을 2027 무료 결과로 보내요.',
  goal_calendar: '모든 글을 무료 캘린더로 보내요.',
  ex_none: '예시 그림을 안 올려요.',
  ex_year: '2027 무료 결과의 예시와 그 링크예요.',
  ex_calendar: '캘린더의 예시와 그 링크예요.',
  ex_couple: '커플 무료 결과의 예시와 그 링크예요.',
  ex_card: '오늘의 카드의 예시와 그 링크예요.',
  year_none: '맨 위에 아무것도 안 권해요.',
  year_price: '전체 리포트가 무엇이고 얼마인지 적은 한 줄이에요. 누르면 사는 곳으로 내려가요.',
}

function valueWords(value: ValueId): string {
  const written = CARDS[value as WrittenCardId]
  if (written) return ` "${written.ko.title}" 버튼 "${written.ko.button}". ${written.ko.note}`
  return VALUE_NOTE[value] ? ` ${VALUE_NOTE[value]}` : ''
}

/** The numbered list of one place after the other. 0 is always there. */
export const choiceLines = (allowed: readonly Allowed[], nothing: string): string[] => [
  '0. 그대로 둔다',
  ...(allowed.length > 0
    ? allowed.map(
        ({ n, place, card }) => `${n}. ${PLACE_NAME[place]}: ${CARD_NAME[card]}.${valueWords(card)}`
      )
    : [nothing]),
]

/** Without the rule that asked for the order: its limits would look like counts. */
export const orderLines = (orders: readonly (OrderChoice | MonthOrderChoice)[]): string[] =>
  orders.map(({ n, id, counts }) => {
    const { title, what } = { ...WORK_ORDERS, ...MONTH_ORDERS }[id]
    return `${n}. ${title}. ${what}${counts ? ` ${counts}` : ''}`
  })

function productAt(place: Place): SalesProduct | null {
  if (place === 'year_top') return 'year'
  return place === 'post_goal' || place === 'post_example' ? null : PRODUCT_OF_PLACE[place]
}

function placeLines({ report, state, yearOnSale, now }: FactsInput): string[] {
  const today = socialDayKey(now)
  return PLACES.flatMap((place) => {
    const served = servedValue(place, state.cards[place], today, yearOnSale)
    const since = state.changes.find((change) => change.place === place)
    const at = since && (since.undoneAt ?? since.at)
    const present =
      `지금: ${CARD_NAME[served]}` +
      (at ? ` (${day(at)}에 바꿨고 ${daysSince(at, now)}일 지났어요)` : '')
    const product = productAt(place)
    // Nobody knows who saw a post; the ways in above say who came.
    if (!product) return [`- ${PLACE_NAME[place]}. ${present}`]
    const { got, came } = report.products[product].last28
    return [
      `- ${PLACE_NAME[place]}. 지난 28일에 ${STEP_NAME.came} ${cell(came)}, ${STEP_NAME.got} ${cell(got)}. ${present}`,
      ...(VALUES_AT[place] as readonly CountedId[])
        // Where nothing stands, nothing can be seen or pressed.
        .filter((id) => id !== 'year_none' && (id === served || report.cards[id].shown !== 0))
        .map((id) => {
          const { shown, pressed } = report.cards[id]
          return `  · ${CARD_NAME[id]}: 본 사람 ${cell(shown)}, 누른 사람 ${cell(pressed)}, 누른 비율 ${shareText(pressed, shown)}`
        }),
    ]
  })
}

/** In words only: the numbers of a verdict are of another time than the tables. */
function verdictText({ verdict, undoneAt }: Pick<CardChange, 'verdict' | 'undoneAt'>): string {
  if (!verdict) return undoneAt ? '' : ' 판정은 아직이에요.'
  const why = verdict.is === 'cannot_tell' ? ` ${VERDICT_WHY[verdict.because]}` : ''
  return ` 판정: ${VERDICT_NAME[verdict.is]}.${why}`
}

export function changeLines(changes: readonly Omit<CardChange, 'id' | 'why'>[]): string[] {
  if (changes.length === 0) return ['아직 바꾼 적이 없어요.']
  return changes
    .slice(0, 10)
    .map(
      (change) =>
        `- ${day(change.at)} ${PLACE_NAME[change.place]}: ${CARD_NAME[change.from]} → ${CARD_NAME[change.to]}.` +
        (change.start ? ' 시작할 때 우리가 정했어요.' : '') +
        (change.undoneAt ? ` ${day(change.undoneAt)}에 되돌렸어요.` : '') +
        verdictText(change)
    )
}

/** What else changed, so that no value gets the credit for it. */
export const fixedLines = (fixed: readonly Omit<FixedChange, 'id'>[]): string[] =>
  fixed.length === 0
    ? ['없어요.']
    : fixed
        .slice(0, 10)
        .map(
          ({ at, what, undoneAt }) =>
            `- ${day(at)} ${FIXED_NAME[what]}${undoneAt ? ` ${day(undoneAt)}에 되돌렸어요.` : ''}`
        )

/** 1 and 99 are the ends of what is worked out (leak.ts). */
function chanceText(percent: number): string {
  if (percent <= 1) return '1%도 안 돼요'
  return percent >= 99 ? '거의 늘 그래요' : `${percent}%`
}

function dryLine({ daysWithoutSale: dry }: SalesReport): string {
  if (dry === 'never') return '아직 한 번도 팔린 적이 없어요.'
  if (dry === 'unread') return '판매 없이 지난 날: 못 읽음'
  return `판매 없이 지난 날: ${dry}일`
}

/** Said in words: our own limit would look like a count. */
function proofLine({ site }: SalesReport): string[] {
  const { visitors } = site.last7
  return typeof visitors === 'number' && visitors < PROOF_VISITORS
    ? ['온 사람이 적은 주예요. 바꿀 것은 증거가 아니라 까닭으로 골라요.']
    : []
}

export const todayText = (now: Date): string => {
  const today = socialDayKey(now)
  return `오늘: ${today} ${WEEKDAY[new Date(`${today}T00:00:00Z`).getUTCDay()]}요일 (미국 동부 날짜).`
}

export interface FactsInput {
  report: SalesReport
  state: SalesState
  allowed: readonly Allowed[]
  /** Never empty. */
  orders: readonly OrderChoice[]
  yearOnSale: boolean
  reason: PlanReason
  now: Date
}

/** The whole user message. */
export function salesFacts(input: FactsInput): string {
  const { report, state, allowed, orders, reason, now } = input
  return [
    `${todayText(now)} ${REASON[reason]}이에요.`,
    `목표: 지난 7일에 1건.`,
    dryLine(report),
    typeof report.noSaleChance === 'number'
      ? `지난 7일만큼 사람이 와도 하나도 안 팔릴 가능성: ${chanceText(report.noSaleChance)}. 우리가 어림한 숫자예요.`
      : '하나도 안 팔릴 가능성: 못 읽음',
    ...proofLine(report),
    '',
    '## 기간',
    ...windowLines(report),
    '',
    '## 사이트 전체',
    ...siteLines(report),
    '',
    '## 상품마다, 지난 28일',
    ...productLines((product) => report.products[product].last28),
    '',
    '## 상품마다, 지난 7일',
    ...productLines((product) => report.products[product].last7),
    '',
    '## 상품마다, 그 전 7일',
    ...productLines((product) => report.products[product].prev7),
    '',
    '## 막힌 곳 (지난 28일, 코드가 계산)',
    ...leakLines(report),
    '',
    '## 들어온 길마다, 지난 28일',
    ...wayLines(report.labels),
    '',
    '## 앱 안과 보통 브라우저, 지난 28일',
    ...browserLines(report),
    '',
    '## 결제와 답, 지난 28일',
    ...payLines(report),
    '',
    '## 바꿀 수 있는 여섯 자리 (지난 28일과 오늘)',
    ...placeLines(input),
    '',
    '## 지난 변경',
    ...changeLines(state.changes),
    '',
    '## 그 밖에 바뀐 것',
    ...fixedLines(state.fixed),
    '',
    '## 고를 수 있는 번호 (pick)',
    ...choiceLines(
      allowed,
      '오늘은 0만 고를 수 있어요. 지금 것을 본 사람이 아직 적거나, 얼마 전에 바꿨거나, 더 큰 일이 먼저예요.'
    ),
    '',
    '## 클로드가 고칠 일 (order)',
    ...orderLines(orders),
  ].join('\n')
}

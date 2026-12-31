/**
 * 가림(redactPersonalData)이 함께 삼킨 때 가운데 남겨도 되는 것(순수) — 오늘보다 뒤의 날. 아직 아무도 그날 태어나지
 * 않았으니 남의 생년월일일 수 없다. '여권 2027-03-15 만료'처럼 묻는 까닭이 되는 날이 번호로 읽혀 사라지는 것만 막는다.
 * 해를 적지 않은 달과 날(3.15 4.20 …)은 생일이나 번호일 수도 있어서, 글에 태어난 이야기, 사람들, 번호나 지난 해가 있으면
 * 남기지 않는다.
 * 때와 번호가 한 덩어리면 통째로 가린다.
 */
const BORN =
  /생일|생년|년\s*생|(?<!\d)\d\d\s*년|생신|태어|출생|탄생|돌잔치|\bborn\b|birth|\bb-?days?\b|\bDOB\b/i
const PEOPLE =
  /친구|가족|식구|(?<![가-힣])(?:애|아이|딸|아들)(?:들|이|랑|가|는|은|\s|$)|쌍둥이|남편|아내|부모|동생|언니|오빠|누나|누구|사주|궁합|\b(?:kids?|child(?:ren)?|twins?|friends?|family|sons?|daughters?|husband|wife|mom|dad|sisters?|brothers?|whose|who)\b/i
const NUMBERED = /번호|카드|계좌|\b(?:card|number|phone|account|pass(?:word|code)|pin|code)\b/i
const EN_MONTH = String.raw`(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\b\.?`

const isDay = (y: number, m: number, d: number): boolean =>
  m >= 1 && d >= 1 && new Date(Date.UTC(y, m - 1, d)).getUTCMonth() === m - 1
/** 해가 적힌 날이 오늘보다 뒤인가 — 달과 날의 차례를 모르면(3/4/2027) 어느 쪽으로 읽어도 그래야 한다. */
function isAhead(year: number, a: number, b: number, now: Date, either = false): boolean {
  const orders = [[a, b], ...(either ? [[b, a]] : [])].filter(([m, d]) => isDay(year, m, d))
  return orders.length > 0 && orders.every(([m, d]) => Date.UTC(year, m - 1, d) > now.getTime())
}

/** 남겨도 되는 날을 고르는 데 드는 것 — 지금, 그리고 해 없는 날이 누구의 생일이나 번호일 수 있는 글인가. */
export interface Ahead {
  now: Date
  maybePersonal: boolean
}
export const aheadOf = (text: string, now: Date): Ahead => ({
  now,
  maybePersonal:
    [BORN, PEOPLE, NUMBERED].some((re) => re.test(text)) ||
    (text.match(/(?<!\d)(?:19|20)\d\d(?!\d)/g) ?? []).some((y) => Number(y) < now.getUTCFullYear()),
})
const isKept = (year: number, m: number, d: number, { now, maybePersonal }: Ahead): boolean =>
  year ? isAhead(year, m, d, now) : isDay(2028, m, d) && !maybePersonal

const YMD = /^(20\d\d)([.\-/])(\d{1,2})\2(\d{1,2})$/
const XXY = /^(\d{1,2})([.\-/])(\d{1,2})\2(20\d\d)$/
const COMPACT = /^(20\d\d)(\d\d)(\d\d)$/
const MONTH_DAY = /^(\d{1,2})([.-])(\d{1,2})$/

/** 숫자 덩어리가 앞으로의 날들로만 되어 있는가 — '2027.3.15 4.20', '20270315-20270420', '3.15 4.20 5.30'. */
export function isUpcomingDays(run: string, on: Ahead): boolean {
  let year = 0
  return run.split(/\s+|(?<=^\d{8})-(?=\d{8}$)/).every((part, at, parts) => {
    const [ymd, xxy] = [YMD.exec(part) ?? (parts.length > 1 && COMPACT.exec(part)), XXY.exec(part)]
    if (ymd) {
      const [m, d] = ymd.slice(-2).map(Number)
      return isKept((year = Number(ymd[1])), m, d, on)
    }
    if (xxy) return isAhead(Number(xxy[4]), Number(xxy[1]), Number(xxy[3]), on.now, true)
    if (at === 0 && /^20\d\d$/.test(part)) return (year = Number(part)) >= on.now.getUTCFullYear()
    const md = MONTH_DAY.exec(part)
    return !!md && isKept(year, Number(md[1]), Number(md[3]), on)
  })
}

const KO_DAY = /(?:(\d{2,4})\s*년\s*)?(?<!\d)(\d{1,2})\s*월\s*(\d{1,2})\s*일/
const EN_DAY = new RegExp(
  String.raw`(?<!\d\s)\b(${EN_MONTH})\s+(\d{1,2})(?:st|nd|rd|th)?\b(?:,?\s+(\d{4})\b|(?!,?\s+(?:\[|\d{4})))`
)
const DAY_EN = new RegExp(String.raw`\b(\d{1,2})(?:st|nd|rd|th)?\s+(${EN_MONTH}),?\s+(\d{4})\b`)
const NUMERIC = /(?<![\d.\-/])\d{1,4}(?<sep>[.\-/])\d{1,2}\k<sep>\d{1,4}(?![\d]|[.\-/]\d)/
const ANY_DAY = new RegExp([KO_DAY, DAY_EN, EN_DAY, NUMERIC].map((r) => r.source).join('|'), 'g')
const monthOf = (name: string) =>
  'jan feb mar apr may jun jul aug sep oct nov dec'
    .split(' ')
    .indexOf(name.slice(0, 3).toLowerCase()) + 1

/** 주소 줄에서 앞으로의 날만 — 적힌 그대로. */
export function upcomingDaysIn(line: string, on: Ahead): string[] {
  return (line.match(ANY_DAY) ?? []).filter((day) => {
    const ko = KO_DAY.exec(day)
    if (ko) return isKept(Number(ko[1] ?? 0), Number(ko[2]), Number(ko[3]), on)
    const dayFirst = DAY_EN.exec(day)
    if (dayFirst) return isKept(Number(dayFirst[3]), monthOf(dayFirst[2]), Number(dayFirst[1]), on)
    const en = EN_DAY.exec(day)
    if (en) return isKept(Number(en[3] ?? 0), monthOf(en[1]), Number(en[2]), on)
    return isUpcomingDays(day, on)
  })
}

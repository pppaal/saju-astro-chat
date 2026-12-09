/**
 * 오늘이 아닌 날의 문장 — '오늘/내일/오늘밤' 을 날짜 중립 어휘로 바꾼다.
 *
 * 일 화면의 한 줄·분야별 카드·행동 처방은 오늘 기준 문장(“…money leaks today”,
 * “Today, Moon is…”)으로 쓰여 있어, 지난 날·앞날을 열어도 “오늘” 이라고 말했다
 * (캘린더 감사 ai-text-07). 풀마다 날짜 중립 변형을 따로 두는 대신 표시 직전에
 * 한 번 바꾼다 — 문장 풀·시드 회전은 그대로라 같은 날 → 같은 문장(결정적).
 *
 * 순수 함수. 오늘이면 호출하지 않는다(호출부가 isToday 로 거른다).
 */

const EN_RULES: ReadonlyArray<[RegExp, string]> = [
  [/\bToday,\s*/g, 'On this day, '],
  [/\bToday(['’])s\b/g, 'This day$1s'],
  [/\btoday(['’])s\b/g, 'the day$1s'],
  [/\bTomorrow morning\b/g, 'The next morning'],
  [/\btomorrow morning\b/g, 'the next morning'],
  [/\btomorrow-you\b/g, 'future you'],
  [/\bTomorrow(['’])s\b/g, 'The next day$1s'],
  [/\btomorrow(['’])s\b/g, 'the next day$1s'],
  [/\bTomorrow\b/g, 'The next day'],
  [/\btomorrow\b/g, 'the next day'],
  [/\bTonight\b/g, 'That night'],
  [/\btonight\b/g, 'that night'],
  [/\bToday\b/g, 'This day'],
  [/\btoday\b/g, 'that day'],
]

const KO_RULES: ReadonlyArray<[RegExp, string]> = [
  [/오늘\s?밤/g, '그날 밤'],
  [/내일\s?아침/g, '다음 날 아침'],
  [/내일/g, '다음 날'],
  [/오늘/g, '이날'],
]

export function undateText(text: string, ko: boolean): string
export function undateText(text: string | undefined, ko: boolean): string | undefined
export function undateText(text: string | undefined, ko: boolean): string | undefined {
  if (!text) return text
  let out = text
  for (const [re, rep] of ko ? KO_RULES : EN_RULES) out = out.replace(re, rep)
  return out
}

/**
 * 파생 카피 객체(한 줄·분야 카드·행동 처방 등)의 모든 문자열에 undateText 를 건다.
 * KO/EN 규칙은 서로의 어휘를 건드리지 않으므로 키(…En/…Ko)와 무관하게 둘 다 적용.
 */
export function undateDeep<T>(v: T): T {
  if (typeof v === 'string') return undateText(undateText(v, true), false) as unknown as T
  if (Array.isArray(v)) return v.map((x) => undateDeep(x)) as unknown as T
  if (v && typeof v === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, val] of Object.entries(v)) out[k] = undateDeep(val)
    return out as unknown as T
  }
  return v
}

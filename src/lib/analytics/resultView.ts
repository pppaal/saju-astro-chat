/**
 * 출생 쿼리 결과 화면 — 방문 비콘이 "폼/랜딩"과 "내 결과"를 따로 세게 하는 가상 경로(성장 계획 #3).
 *
 * /calendar?date=… 와 /2027?date=… 는 같은 pathname 이라 예전 비콘은 폼(랜딩)과 결과를 한 줄로 셌다
 * (폼에서 보내면 router.replace 로 쿼리만 바뀌어 비콘이 다시 뜨지도 않았다). 결과 화면이면 경로 끝에
 * '/result' 를 단 가상 경로를 한 번 더 보낸다. 보내는 것은 이 고정 경로뿐 — 출생 값(쿼리)은 절대
 * 보내지 않는다(서버 sanitizePath 도 쿼리를 버린다).
 *
 * /2027 은 ?vtz(보는 사람 기기 tz)가 붙어야 미리보기가 그려진다 — vtz 없는 주소는 ViewerTzBridge
 * ('Loading…')가 기기 tz 를 붙여 router.replace 로 다시 연다. 그 다리 화면은 결과가 아니다(예전엔
 * 다리 + 미리보기로 한 번의 미리보기에 '/2027/result' 가 두 번 나갔다).
 *
 * /integrated-report 와 /destiny 도 같은 방식이다(생일을 넣으면 ?date=… 로 결과가 열린다). 회원이
 * 저장한 생일로 연 /destiny 는 주소에 date 가 없어 여기서는 결과로 세지 못한다.
 */

interface ResultRule {
  /** 따로 세는 가상 경로. */
  virtual: string
  /** 이 쿼리 이름이 (값이 비어도) 있어야 결과 화면 — 없으면 아직 다리 화면이다. */
  needs?: readonly string[]
}

const RESULT_RULES: Readonly<Record<string, ResultRule>> = {
  '/calendar': { virtual: '/calendar/result' },
  '/2027': { virtual: '/2027/result', needs: ['vtz'] },
  '/integrated-report': { virtual: '/integrated-report/result' },
  '/destiny': { virtual: '/destiny/result' },
}

/** 결과 화면을 따로 세는 경로 → 가상 경로. */
export const RESULT_VIEW_PATHS: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(RESULT_RULES).map(([path, r]) => [path, r.virtual])
)

/** 어드민 무료 퍼널이 도구 경로에 묶지 않고 따로 보여 주는 경로(가상 결과 경로). */
export const RESULT_VIEW_VIRTUAL_PATHS: readonly string[] = Object.values(RESULT_VIEW_PATHS)

/**
 * 새로 뽑은 오늘의 타로 카드 — 주소로는 결과인지 알 수 없어 서버가 이벤트로 남긴다(countDailyCard).
 * 공개 비콘(/api/track/funnel) 목록에는 없어 밖에서 보낼 수 없다.
 */
export const DAILY_CARD_EVENT = 'tarot.daily.drawn'

/**
 * "같은 결과"를 가르는 쿼리 — 계산에 쓰이는 출생 필드만(buildReportBirthQuery). lang · name ·
 * place · vtz · utm 은 바뀌어도 같은 결과다(다리의 vtz 붙이기로 또 세지 않는다).
 */
const BIRTH_KEY_FIELDS = ['date', 'time', 'tu', 'lat', 'lng', 'tz', 'gender'] as const

function parse(search: string): URLSearchParams | null {
  try {
    return new URLSearchParams(search)
  } catch {
    return null
  }
}

function ruleFor(pathname: string, params: URLSearchParams): ResultRule | null {
  const rule = RESULT_RULES[pathname]
  if (!rule) return null
  const date = params.get('date')
  if (!date || !date.trim()) return null
  if (rule.needs?.some((n) => !params.has(n))) return null
  return rule
}

/**
 * 지금 화면이 출생 쿼리 결과면 가상 경로, 아니면 null. 'date' 가 비어 있지 않고(BirthGate · /2027
 * 폼이 만드는 쿼리 — buildReportBirthQuery) 그 경로가 요구하는 쿼리(/2027 의 vtz)가 있을 때만.
 */
export function resultViewPath(pathname: string | null | undefined, search: string): string | null {
  if (!pathname) return null
  const params = parse(search)
  if (!params) return null
  return ruleFor(pathname, params)?.virtual ?? null
}

/**
 * 같은 결과를 한 번만 세는 비교 키 — 경로 + 출생 필드만(결과 화면이 아니면 null). 브라우저 메모리
 * 에서만 비교하고 보내지 않는다.
 */
export function resultViewKey(pathname: string | null | undefined, search: string): string | null {
  if (!pathname) return null
  const params = parse(search)
  if (!params || !ruleFor(pathname, params)) return null
  return `${pathname}?${BIRTH_KEY_FIELDS.map((f) => `${f}=${params.get(f) ?? ''}`).join('&')}`
}

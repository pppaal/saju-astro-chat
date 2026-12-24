/**
 * 운명상담사 요청의 교차 관심사(언어·시간대)를 한 곳에서 확정하는 단일 출처.
 *
 * 배경: 예전엔 realtime 라우트 · warm 라우트 · ensureCounselorContext 가 각자
 * 손으로 lang/userTz 를 도출했다. 그래서 서로 어긋났다 —
 *   · warm 은 쿠키 폴백 없이 body.lang 만 봐서, 쿠키-EN 사용자가 ko 로 워밍 →
 *     realtime(en)과 캐시 키가 달라 워밍이 통째로 빗나감.
 *   · lang 이 캐시 키에 빠져 ko/en 컨텍스트가 섞여 서빙됨.
 * "모르면 각자 알아서 기본값을 찍는" 패턴이 드리프트의 뿌리였다. 도출을 이
 * 모듈 하나로 모으면 호출부가 늘어도 같은 규칙을 공유해 어긋날 수가 없다.
 */
import type { NextRequest } from 'next/server'
import { ADULT_AGE } from '@/lib/compatibility/minors'
import { counselorForm } from '@/lib/config/counselorForm'
import { resolveViewerTimezone } from '@/lib/datetime/resolveTimezone'
import { addDaysYmd, dayInWords } from '@/lib/destiny/fullDate'
import { lunarToSolar } from '@/lib/saju/lunarDate'
import { enabledLocale } from '@/i18n/localeSwitch'

export type CounselorLang = 'ko' | 'en'

/**
 * 사이트 로케일 기준 답변 언어. 우선순위: body.lang(명시) → locale 쿠키 폴백 → ko.
 * 결과는 로케일 스위치(enabledLocale)를 거친다 — 영어 전용(KO_ENABLED=false) 중엔 클라이언트가
 * lang 을 'ko' 로 보내도 'en'(EN 프롬프트 · EN 캐시 키).
 * realtime 은 이 값을 chatReplyLang(마지막 메시지, 이 값)의 기본값으로 쓴다 — 한글 질문이면 'ko'.
 * warm 은 메시지가 없어 이 값으로 워밍한다. 캐시 키에 lang 이 들어가므로(counselorContextCache)
 * 둘이 다르면 워밍이 빗나갈 뿐 컨텍스트가 섞이지는 않는다.
 */
export function resolveCounselorLang(
  body: { lang?: unknown } | null | undefined,
  req: Pick<NextRequest, 'cookies'>
): CounselorLang {
  const bodyLang = body?.lang
  if (bodyLang === 'en' || bodyLang === 'ko') return enabledLocale(bodyLang)
  return enabledLocale(req.cookies.get('locale')?.value === 'en' ? 'en' : 'ko')
}

/**
 * "오늘"/일진 기준이 되는 보는 사람 시간대 — resolveViewerTimezone 단일 규칙.
 * 우선순위: userTimezone(기기) → 출생 tz(명시 timezone → 출생 좌표의 tz) →
 * CALCULATION_STANDARDS.saju.baseTimezone. 유효한 tz 를 실은 요청은 그대로다.
 * 출생지 미상이면 좌표는 폴백이라 tz 조회에 쓰지 않는다.
 */
export function resolveUserTz(body: {
  userTimezone?: string
  timezone?: string
  latitude?: number
  longitude?: number
  birthCityUnknown?: boolean
}): string {
  return resolveViewerTimezone(
    {
      viewerTimezone: body.userTimezone,
      birth: {
        timezone: body.timezone,
        latitude: body.birthCityUnknown ? undefined : body.latitude,
        longitude: body.birthCityUnknown ? undefined : body.longitude,
      },
    },
    { context: 'counselor' }
  )
}

/**
 * 운명상담사가 이번 답변에 사용할 데이터 소스 — 사용자가 체크박스로
 * 사주만/점성만/둘 다를 고를 수 있다. 선택 안 된 시스템은 컨텍스트 빌드에서
 * 통째로 빠지고(토큰·연산 절약), 시스템 프롬프트도 "그 시스템은 언급·창작
 * 금지"로 바뀐다. realtime · warm 이 *반드시* 이 함수를 거쳐야 캐시 키가 일치한다.
 */
export interface DestinySources {
  saju: boolean
  astro: boolean
}

/**
 * 요청 body 의 sources 를 정규화. 누락/구버전 클라 → 둘 다(기존 동작). 명시적
 * false 만 해당 소스를 끈다. 둘 다 false 면 빈 컨텍스트가 되므로 둘 다로 폴백.
 */
export function resolveCounselorSources(
  body: { sources?: unknown } | null | undefined
): DestinySources {
  const raw = (body?.sources ?? null) as { saju?: unknown; astro?: unknown } | null
  if (raw && typeof raw === 'object') {
    const saju = raw.saju !== false
    const astro = raw.astro !== false
    if (!saju && !astro) return { saju: true, astro: true }
    return { saju, astro }
  }
  return { saju: true, astro: true }
}

/**
 * 현재 턴 맨앞에 박는 "이번 답변 범위" 한 줄 — 범위를 말하는 곳은 여기뿐이다(시스템 프롬프트에는
 * 없다). priorTurns 로 *직전 답변이 그대로 재생*되면 모델이 그걸 이어가기 쉬워(도중 토글 전환 시),
 * 가장 가중치 높은 현재 user 턴에서 말한다.
 *
 * ★ 둘 다(both) 도 반드시 한 줄을 박는다. 예전엔 single-source 만 scopeLine 을
 * 가졌고 both 는 빈 값('')이라, "점성만 답한 직후 → 둘 다 전환" 시 현재 턴에 아무
 * 지시가 없어 직전 점성 답변의 recency 로 점성만 이어가는 버그가 있었다(ko/en 공통).
 * 둘 다 줄은 "한 이야기로" 엮으라고만 한다 — 예전의 "각각 최소 하나씩" 할당은 가장 가까운
 * 자리에서 매 턴 되풀이돼 답을 '사주 단락 + 점성 단락'으로 갈랐다.
 * 한쪽만 줄엔 용어 목록(일간·오행·십성·행성·하우스…)을 싣지 않는다 — 매 턴 가장 가까운 자리에서
 * 용어를 늘어놓으면 답이 그 낱말을 그대로 옮겼다(감사 Phase 0 #5).
 */
export function buildScopeLine(sources: DestinySources, lang: CounselorLang): string {
  const both = sources.saju && sources.astro
  if (both) {
    return lang === 'en'
      ? `[Scope for THIS answer] Use both saju and astrology, told as one story, even if an earlier turn used only one of them.\n\n`
      : `[이번 답변 범위] 사주·점성 둘 다, 한 이야기로. 이전 턴에서 한쪽만 썼더라도 지금은 둘을 함께 엮어.\n\n`
  }
  if (sources.astro) {
    return lang === 'en'
      ? `[Scope for THIS answer] Astrology only. Even if saju came up earlier in this chat, don't continue it; answer from the astrology data alone.\n\n`
      : `[이번 답변 범위] 점성만 사용. 이전 대화에 사주가 나왔더라도 이어 가지 말고, 점성 자료만으로 답해.\n\n`
  }
  return lang === 'en'
    ? `[Scope for THIS answer] Saju only. Even if astrology came up earlier in this chat, don't continue it; answer from the saju data alone.\n\n`
    : `[이번 답변 범위] 사주만 사용. 이전 대화에 점성이 나왔더라도 이어 가지 말고, 사주 자료만으로 답해.\n\n`
}

/** 명절 이야기를 미리 꺼내는 거리 — 설을 두 달 앞두고 묻는 사람까지. */
const FEAST_DAYS_AHEAD = 75

/** 다가오는 설날이나 추석 — 답이 "설에는"이라고만 하고 날짜를 못 대서 코드가 적는다. 없으면 ''. */
function nextFeast(today: string): string {
  const year = Number(today.slice(0, 4))
  const last = addDaysYmd(today, FEAST_DAYS_AHEAD)
  for (const [name, y, month, day] of [
    ['설날', year, 1, 1],
    ['추석', year, 8, 15],
    ['설날', year + 1, 1, 1],
  ] as const) {
    const r = lunarToSolar(y, month, day)
    if (!r.ok) continue
    const { solar } = r
    const ymd = `${solar.year}-${String(solar.month).padStart(2, '0')}-${String(solar.day).padStart(2, '0')}`
    if (ymd >= today && ymd <= last)
      return `. 다가오는 ${name}은 ${dayInWords(ymd, 'ko', solar.year !== year)}`
  }
  return ''
}

/**
 * 다가올 7일 — 오늘과 그 뒤 이레를 답에 그대로 옮길 말로('내일 12월 27일 일요일' / 'Tuesday, December 29').
 * 요일을 모델이 셈하면 토요일에 '이번 주 화요일'이라고 지난 날을 말했다. 그래서 다음 주가 시작되는 날에는 '다음 주'를
 * 붙인다(한국어는 월요일부터, 영어는 일요일을 지난 월요일부터 — 일요일이 이번 주인지 다음 주인지는 사람마다 다르다).
 * 해가 바뀌는 이레에는 '내년'이 지금은 몇 년이고 1월부터는 몇 년인지도 적는다 — 1월 2일에 하라고 적어 준 말의 '내년
 * 안에'가 한 해 뒤를 뜻했다. 한국어로는 가까운 명절도 적는다. today 는 보는 사람의 현지 날짜.
 */
export function buildNextDaysLine(today: string, lang: CounselorLang): string {
  const ko = lang === 'ko'
  const names = ko ? ['오늘 ', '내일 '] : ['today ', 'tomorrow ']
  const days = Array.from({ length: 8 }, (_, i) => {
    const ymd = addDaysYmd(today, i)
    const monday = i > 0 && new Date(`${ymd}T00:00:00Z`).getUTCDay() === 1
    // 일요일에 영어로 '다음 주'는 내일이기도 하고 여드레 뒤이기도 하다.
    const week = !monday || (!ko && i === 1) ? '' : ko ? '다음 주: ' : 'next week: '
    return `${week}${names[i] ?? ''}${dayInWords(ymd, lang, ymd.slice(0, 4) !== today.slice(0, 4))}`
  })
  const year = Number(addDaysYmd(today, 7).slice(0, 4))
  const turn =
    year === Number(today.slice(0, 4))
      ? ''
      : ko
        ? `. '내년'은 올해 안에 말하면 ${year}년, 1월 1일부터 말하면 ${year + 1}년`
        : `. "Next year" is ${year} if they say it before January 1, and ${year + 1} from then on`
  // 사실지에는 쉬는 날의 줄이 있다.
  const feast = ko && counselorForm() === 'rules' ? nextFeast(today) : ''
  return `[${ko ? '다가올 7일' : 'The next seven days'}] ${days.join(' · ')}${turn}${feast}\n\n`
}

/**
 * 이번 턴에 못 만든 데이터 소스를 알리는 한 줄(라이브 핫픽스 H6). 점성 절이나 사주 절이 빌드에
 * 실패하면 컨텍스트에서 그 블록이 조용히 빠지는데, 범위 줄·시스템 프롬프트는 여전히 "두 시스템을
 * 엮어라"라고 해 모델이 없는 데이터를 지어낼 수 있었다. 요청한 소스 중 빠진 것이 없으면 ''.
 * 운명·궁합 상담사가 같은 문구를 쓴다(ko/en 짝).
 */
export function buildDataNote(
  sources: DestinySources,
  unavailable: ReadonlyArray<'saju' | 'astro'> | undefined,
  lang: CounselorLang
): string {
  const missing = new Set((unavailable ?? []).filter((s) => sources[s]))
  if (!missing.size) return ''
  const sajuLeft = sources.saju && !missing.has('saju')
  const astroLeft = sources.astro && !missing.has('astro')
  if (sajuLeft && missing.has('astro')) {
    return lang === 'en'
      ? `[Data note] Astrology data is unavailable this turn — answer from saju only and say so briefly; do not invent astrology.\n\n`
      : `[데이터 안내] 이번 턴엔 점성 데이터를 불러오지 못했다 — 사주만으로 답하고 그 점을 짧게 밝힐 것; 점성 내용을 지어내지 말 것.\n\n`
  }
  if (astroLeft && missing.has('saju')) {
    return lang === 'en'
      ? `[Data note] Saju data is unavailable this turn — answer from astrology only and say so briefly; do not invent saju.\n\n`
      : `[데이터 안내] 이번 턴엔 사주 데이터를 불러오지 못했다 — 점성만으로 답하고 그 점을 짧게 밝힐 것; 사주 내용을 지어내지 말 것.\n\n`
  }
  return lang === 'en'
    ? `[Data note] Chart data is unavailable this turn — say so briefly and suggest asking again in a moment; do not invent saju or astrology.\n\n`
    : `[데이터 안내] 이번 턴엔 차트 데이터를 불러오지 못했다 — 그 점을 짧게 밝히고 잠시 뒤 다시 물어 달라고 안내할 것; 사주·점성 내용을 지어내지 말 것.\n\n`
}

/**
 * 만나이 앵커 줄(ko/en 짝) — 매 턴 userPrompt 앞에 붙는다. 대운 단서("대운 시작 나이와 혼동 금지")는
 * 사주가 켜져 있을 때만 — 점성만 답변에 사주 낱말(대운)을 싣지 않는다. 라우트와 정확도 하네스가
 * 같은 문구를 쓰도록 여기 한 곳에 둔다.
 * 만 18세 미만이면 그 사실을 한 마디 덧붙인다 — 시스템 프롬프트의 '만 18세 미만' 줄이 읽는 말이다.
 * 세는나이는 적지 않는다: 생일 전과 후에 셈이 다르고, 답은 만 나이로 말한다.
 */
export function buildAgeLine(
  age: number,
  sources: DestinySources,
  lang: CounselorLang,
  under18 = age < ADULT_AGE
): string {
  // 사실지는 대운이라는 낱말을 쓰지 않는다.
  const daeun = sources.saju && counselorForm() === 'rules'
  return lang === 'en'
    ? `[Age today] ${age} (use as the 'current age' anchor${daeun ? '; do not confuse with daeun start ages' : ''}).${under18 ? ' They are under 18 today.' : ''}`
    : `[오늘 기준 만나이] ${age}세 — 현재 나이 앵커로 사용${daeun ? ', 대운 시작 나이와 혼동 금지' : ''}.${under18 ? ' 오늘 만 18세 미만이다.' : ''}`
}

/**
 * 한 턴에 기록된 소스 태그(클라가 매 턴 싣는다). 태그 없는 옛 턴은 '둘 다'로 본다(보수적).
 * {saju:false, astro:false} 는 "차트 데이터를 안 쓴 턴" — 인라인 타로 결과 요약처럼 사주·점성 어느
 * 쪽도 쓰지 않은 답이라 어떤 범위에서도 그대로 재생된다(클라 태그: chat-types 의 NO_CHART_SOURCES).
 */
export type TurnSources = { saju?: boolean; astro?: boolean } | undefined

/** 이 과거 턴이 *지금 꺼진* 소스를 썼는가 — 태그 없으면 둘 다 썼다고 본다. */
export function turnUsedOffSource(turn: TurnSources, sources: DestinySources): boolean {
  const usedSaju = turn ? turn.saju !== false : true
  const usedAstro = turn ? turn.astro !== false : true
  return (usedSaju && !sources.saju) || (usedAstro && !sources.astro)
}

/** 앞의 답 가운데 지금과 다른 쪽을 보고 쓴 것이 있는가 — 사실지에서는 이때만 범위 줄을 싣는다. */
export const switchedSources = (
  prior: ReadonlyArray<{ role: string; content: unknown; sources?: TurnSources }>,
  sources: DestinySources
): boolean =>
  prior.some((m) => {
    if (m.role !== 'assistant' || typeof m.content !== 'string' || !m.content.trim()) return false
    const [saju, astro] = [m.sources?.saju !== false, m.sources?.astro !== false]
    // 차트를 보지 않은 답(타로 결과 요약)은 세지 않는다.
    return (saju || astro) && (saju !== sources.saju || astro !== sources.astro)
  })

/**
 * 꺼진 소스를 썼을 수 있는 과거 *답변* 자리에 넣는 한 줄(ko/en 짝). 그 답변 본문엔 지금 꺼진 시스템의
 * 말이 섞여 있어, 그대로 재생하면 모델이 이어 간다(프롬프트로 "무시해"는 새어 나왔다). 예전엔 전환
 * 지점 이전 턴을 질문까지 통째로 버려, 둘 다→점성만 전환이나 세션 재개(저장본에 태그가 없던
 * 시절) 뒤 모델이 대화를 전혀 못 보고 차갑게 답했다. 이제 질문은 그대로 두고 답변 본문만 가린다.
 *
 * 문구는 어느 시스템도 이름 대지 않는다 — 태그 없는 옛 답(무엇을 썼는지 모름)에도 거짓이 되지 않고,
 * 점성만 대화 기록에 '사주' 낱말이 새지 않는다(반대도 같다).
 */
export function offScopeReplyStub(lang: CounselorLang): string {
  if (lang === 'en') {
    return `[Earlier answer not shown: it may draw on data that is switched off for this answer. The user's questions above still show what we talked about.]`
  }
  return `[이전 답변 생략: 이번 답변에선 꺼 둔 자료를 썼을 수 있어 여기엔 싣지 않는다. 위의 사용자 질문으로 대화는 이어 간다.]`
}

/**
 * 과거 턴을 이번 답변 범위에 맞춘다 — 사용자 질문은 늘 그대로, 지금 꺼진 소스를 쓴 assistant 답변만
 * offScopeReplyStub 로 바꾼다. 둘 다 켜져 있으면 바뀌는 턴이 없다(바이트 동일). 턴 수·순서·역할은
 * 그대로라 user/assistant 교대가 깨지지 않고, 자리표시 문구가 결정적이라 프롬프트 캐시도 유지된다.
 *  - 차트 데이터를 안 쓴 턴({saju:false, astro:false} — 인라인 타로 결과 요약)은 그대로 둔다.
 *  - 내용이 빈 답(첫 토큰 전에 실패한 턴의 빈 말풍선)은 자리표시로 채우지 않는다 — 그대로 두어야
 *    normalizePriorTurns 가 버린다(채우면 앞 답에 자리표시가 붙어 합쳐진다).
 */
export function scopePriorTurns<T extends { role: string; content: string; sources?: TurnSources }>(
  prior: readonly T[],
  sources: DestinySources,
  lang: CounselorLang
): T[] {
  return prior.map((m) =>
    m.role === 'assistant' &&
    typeof m.content === 'string' &&
    m.content.trim() !== '' &&
    turnUsedOffSource(m.sources, sources)
      ? { ...m, content: offScopeReplyStub(lang) }
      : m
  )
}

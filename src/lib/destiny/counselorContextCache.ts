/**
 * 운명상담사 컨텍스트 캐시 — saju+astro 본명(stable) + 타이밍/일진(daily) 컨텍스트를
 * 빌드해 Redis 에 캐시한다. realtime 답변 경로와 진입 워밍(/api/counselor/warm) 이
 * *같은 키·같은 빌드* 를 쓰도록 단일 소스로 추출(키 드리프트 방지).
 *
 * stable = 본명(평생 불변) → 30일 TTL. daily = 일진/트랜짓(매일 변동) → 1일 TTL.
 * daily 가 매일 만료되므로, 워밍 없이는 "그날 첫 답변"마다 무거운 천체력 빌드가
 * critical path 에서 돈다 → 진입 시 미리 워밍해 첫 답변을 빠르게.
 */
import { buildDestinyContext, counselorDayAnchor, DAILY_WINDOW_DAYS } from './counselorContext'
import { addDaysYmd, ymdInTz } from './fullDate'
import { collectAstroFacts } from './astroFacts'
import {
  buildFarYears,
  buildYearDetail,
  sajuFactsOf,
  yearCoveredByMonthsAhead,
  type LifeMapPerson,
} from './lifeMap'
import {
  askedYearView,
  pickDetailMonths,
  pickDetailYears,
  pickStretchYears,
  type TimeText,
} from './lifeYearQuery'
import { buildMonthDays, monthLeftBy } from './monthDays'
import { periodNatalOf } from './periodFacts'
import { formatPickedDays, type MarkedDay } from './pickedTimes'
import { slowExactsIn, slowHardRunsIn } from './skyScan'
import { calendarGlanceMonths, formatYearGlance, glanceMonths } from './yearGlance'
import { sexUnknownLine } from './sexUnknown'
import { needsSingleDays } from './turnNeeds'
import type { MissingTable } from './counselorSheet'
import { ensureSheetContext } from './sheetContext'
import { counselorForm } from '@/lib/config/counselorForm'
import { koStructuralLabels } from '@/lib/llm/koStructuralLabels'
import { resolveUserTz, type DestinySources } from './counselorRequest'
import { getNowInTimezone } from '@/lib/datetime'
import { normalizeGender } from '@/lib/utils/gender'
import { resolveBirthTimeAnchor, TIME_UNKNOWN_ANCHOR } from '@/lib/saju/birthTimeAnchor'
import { cacheGet, cacheSet, CACHE_TTL } from '@/lib/cache/redis-cache'
import { ENGINE_VERSION_TAG } from '@/lib/cache/engineVersions'
import { logger } from '@/lib/logger'
import {
  defaultLatitudeFor,
  defaultLongitudeFor,
  meanSolarMinuteOfDay,
  sajuDayOfInstant,
  SAJU_DAY_BOUNDARY_LMT_MIN,
} from '@/lib/saju/timezone'
import { resolveBirthTimezone } from '@/lib/datetime/resolveTimezone'
import { resolveBirthInstantFromDate } from '@/lib/datetime/resolveBirthInstant'
import { parseHourMinute } from '@/lib/saju/timeParse'
import { computeDayPillarIndices } from '@/lib/saju/dayPillar'
import { STEMS, BRANCHES } from '@/lib/saju/constants'
import {
  formatDaeunStartAlt,
  formatPillarAlt,
  natalPillarStability,
  type NatalStability,
  type PillarAlt,
} from './natalStability'

export interface CounselorBirthInput {
  birthDate?: string
  birthTime?: string
  birthTimeUnknown?: boolean
  gender?: string
  latitude?: number
  longitude?: number
  timezone?: string
  userTimezone?: string
  birthCityUnknown?: boolean
}

/**
 * 상담사 컨텍스트 *포맷* 버전 — 캐시 키의 vN. 조립 규칙이 바뀌면 올린다(CACHE_VERSIONING.md).
 * v18 은 건너뛴다: 미병합 브랜치 claude/counselor-quality-3 가 다른 행 포맷으로 'v18' 을 쓴다.
 * 두 쪽이 같은 값을 쓰면 이 줄이 충돌 없이 합쳐져 Redis 가 다른 포맷의 컨텍스트를 돌려준다
 * (stable 30일·daily 1일). 값이 다르면 병합 때 이 줄이 반드시 충돌한다 — 그때는 두 값보다 큰
 * 새 값을 쓰고 CACHE_VERSIONING.md 에 두 변경을 함께 적은 한 줄을 남긴다.
 * v20 도 건너뛴다: 위 병합 해소값으로 CACHE_VERSIONING.md 가 v20 을 적어 두었다 — 다른 포맷이 같은
 * 값을 쓰면 조용히 섞이므로 v21 로 간다(v21: 시간 미상 플래그 줄이 소스별 — 점성만이면 ASC·MC·
 * 하우스만, 사주만이면 시주·시주 관계만).
 * v22: 엔진 판정 꼬리([supportive/mixed/pressing/steady: 이유] — 세운·월운·다음 세운·향후 월운 줄),
 * '사주 해는 입춘 <날짜>에 바뀜(설날 아님)' 줄, 대운 전환 정밀 날짜, 점성 '오늘 하늘' 줄, 12월 하순
 * '올해' 꼬리, 범례의 예시 대운 삭제. 같은 미출시 v22 에(한 출시 한 번 올림): ## AT A GLANCE / ## 한눈에
 * (달마다 판정 구간 · 영역별 마찰/섞임/온기 달 · 배우자 별), 일진 줄의 엔진 판정 꼬리. 3차 블라인드
 * 뒤(같은 v22): 한눈에의 'A~B' 구간·해마다·힘든 구간·대운 배우자 별, '현재 대운' 줄의 대운 판정, 일간
 * 줄의 태어난 계절, '오늘 하늘' 줄의 정확 날짜 전부·오브 이탈, 무거운 구간(heavy runs) 블록, KO 영역 말.
 * 4차 블라인드 뒤(같은 v22): 해마다 항목의 이유, 영역·배우자 별의 '버거운 달/해' 꼬리, '도움 없음' 구간,
 * 영역별 하늘(둘 다만), 앞으로 14일 줄, 무거운 구간의 점별 첫 정확 날짜, 상승점·중천점 맞은편의 쉬운
 * 이름, '오늘 하늘'의 무거운 구간 끝, 시간 미상 일주 바뀜의 쉬운 말 줄. 스타일 C 뒤(같은 v22): 영역별
 * 하늘 항목의 점별 정점 날짜와 범례의 그 뜻(그 영역의 시작~끝, 점 뒤 날짜는 정점). 스타일 C 두 번째
 * 사실 점검 뒤(같은 v22): 무거운 구간·하늘 접촉마다 관계어('[긴장] 금성', '짝의 자리 위'), 지금 달을
 * 품은 영역 항목의 '지금', 연애·일·집 줄의 '움직일 때'(온기·버거운 달 아님·해의 마찰 없음, 겹치는
 * 하늘), 더 긴 힘든 구간 안 달 구간의 그 구간 꼬리, 앞으로 14일 머리의 그 날들이 든 달.
 * v23: stable 에 평생 지도(## LIFE MAP — 대운 열 칸의 나이·날짜·간지·십성·판정·영역·연애 신호와 그
 * 안의 생애 마디, ## YEAR TABLE — 10년 전~30년 뒤 해마다 간지·나이·판정·연애 신호·목성/토성 하우스),
 * stable 키에 출생 tz 의 해(:y2026).
 * v24: 시기 줄(대운·세운·월운·일진·평생 지도·해마다·YEAR DETAIL)에서 엔진 판정을 빼고 계산된 사실만 —
 * 오는 기운과 이 차트에서의 역할(용신·희신·기신·구신·한신) · 원국 관계 · 연애 신호(periodFacts). 용신 줄의
 * 이름(balancing/helper/burdening/rival), 영역별 색인으로 바뀐 '한눈에', '느린 구간', 연애의 해 순위
 * (## LOVE YEARS), 범례의 사실 설명.
 * v25: '오늘 하늘'의 삭·상현·망·하현은 정확한 순간이 있는 보는 사람의 날짜 하루만(시각과 함께),
 * 다른 날은 초승·차오름·기움·그믐 — 달력의 ● ○ 와 같은 날. 출생시각 미상이고 그날 사인을 넘은
 * 행성은 정오 사인 대신 두 사인과 넘은 시각('Sun~ Aries or Taurus (entered Taurus about 02:28 …)').
 * 포인트 줄의 카이런·릴리스·남교점도 같다.
 * v26: v24(사실만)와 v25(계산 수정)는 서로 다른 브랜치의 포맷이었다 — 둘이 함께 든 첫 포맷이라 둘보다
 * 큰 새 값. 생애 마디에 네 번째 목성 회귀(만 47세), 점성만 KO 해마다 표의 하우스 앞에 목성·토성.
 * v27: 생애 마디는 날짜와 이름만(누구에게나 같던 한 줄 뜻을 뺐다), 해마다의 목성·토성 하우스는 지나는
 * 순서대로(역행이면 4→3), ## MONTHS AHEAD 의 달 줄은 첫날~끝날.
 * v28: 이름표만 보통 말로 — '평생 표', '들어오는 오행', '행성'/'planets'(하늘/sky 였다), 용신은 '가장
 * 필요한 오행', '배우자 십성'(배우자 별이었다), 'own element in the branches'(rooted 였다). 값·날짜·순서는
 * v27 과 같다.
 * v29: 이름표만 — '그 시기의 오행'('들어오는 오행'이었다), 공망의 뜻(새로 시작하기보다 준비와 마무리),
 * 합과 충이 어떤 일인지('서로 묶임'이라고만 적었더니 답이 '묶이는 상대'라고 옮겼다),
 * 일지 = 연인 사이를 보는 글자('배우자 자리'였다), 연애의 해 나이는 '만 N세가 되는 해'/'turns N'. 값·날짜·
 * 순서는 v28 과 같다.
 * v30: 시기 줄마다 원국 관계 뒤에 삶의 영역별 한마디('work: joined x2, close ties: opposed' — 범례의 뜻을
 * 코드가 옮긴 것)와 그 범례. '해마다' 줄은 관계 글자를 빼고 이 한마디만 적는다. 값·날짜·순서는 v29 와
 * 같다.
 * v31: daily 의 맨 끝에 '## 계산이 고른 때'(pickedTimes — 좋은 때와 힘든 때를 코드가 고른 줄). 앞의 표는 모두
 * v30 과 바이트까지 같다.
 * v32: 느린 구간에 한 행성의 접촉이 둘 이상이면 접촉마다 제 기간을 적고(영역별 하늘도 접촉마다 한 항목),
 * '오늘 하늘'은 그 구간 끝까지 이어지는 접촉만 부른다. '계산이 고른 때'의 이름표(가장 힘든 10년 → 조심해서
 * 갈 10년, 보통 → 어느 쪽으로도 치우치지 않음). 고른 때와 값은 v31 과 같다.
 * 해마다 표는 만 90세에서 끝난다(앞으로 12년은 나이와 상관없이).
 * v33: 하루치 자료를 셋으로 나눈다 — 늘 가는 것(오늘 · 타이밍 · 달마다 · 연애의 해 · 고른 때), 하루하루의 표
 * (오늘의 행성 · 해·달·수성·금성·화성의 트랜짓 · 빠른 정확각 · 일진 14일), 행성만의 자세한 줄(식 · 회귀 · 진행 ·
 * ZR, 둘 다 볼 때만). 뒤의 둘은 질문이 부를 때만 간다. 해마다 표는 15년 뒤까지. 줄과 값은 v32 와 같다.
 * v34: '계산이 고른 때'의 사랑 목록에서 조심할 달의 이름만 — '사랑에서 조심할 때'/'time to go easy in love'
 * (돈을 묻는 답이 이 달을 돈에도 조심할 때로 읽었다). 고른 때와 값은 v33 과 같다.
 */
export const COUNSELOR_CTX_FORMAT_VERSION = 'v34'

export type CounselorDataSource = 'saju' | 'astro'

export interface CounselorContextResult {
  stableContext: string
  /** 하루에 한 번 바뀌는 자료 — 본명 자료 바로 뒤에 이어 캐시한다. */
  dailyContext: string
  /** 하루하루의 표(오늘의 행성 · 일진 14일) — 하루를 묻는 턴에만 질문 옆에 싣는다(없으면 필드 없음). */
  dayTables?: string
  /** 행성만의 자세한 줄 — 행성을 묻는 턴에만 질문 옆에 싣는다(없으면 필드 없음). */
  skyDetail?: string
  /**
   * 요청했지만 이번 빌드에서 못 만든 소스(점성 throw → ['astro'], 빌드 전체 실패 → 요청한 전부).
   * 라우트가 현재 턴에 [Data note] 한 줄로 알린다(라이브 핫픽스 H6). 정상 빌드면 필드 자체가 없다.
   */
  unavailable?: CounselorDataSource[]
  /** 이번에 만들지 못한 표(계산 원본 표에서만) — 라우트가 같은 자리에서 이름을 말한다(missingNote). */
  missing?: MissingTable[]
}

/** 하루치 자료의 세 부분 — Redis 에는 한 값으로 넣는다. */
interface DailyParts {
  daily: string
  dayTables: string
  skyDetail: string
}

/**
 * 부분 실패 빌드는 60s 네거티브 TTL 로만 캐시된다. 그 1분 사이의 캐시 hit 도 무엇이 빠졌는지 알아야
 * [Data note] 를 붙일 수 있어, *실패한 값에만* daily 캐시 값 앞에 이 표지 줄을 붙인다. 정상 값은
 * 바이트 그대로(컨텍스트 출력 불변)이고, 표지는 반환 전에 떼어 낸다.
 */
const UNAVAILABLE_MARK = '#!unavailable:'
/** daily 뒤에 이어 붙인 두 부분의 경계 줄 — 있을 때만. */
const DAY_TABLES_MARK = '\n#!days\n'
const SKY_DETAIL_MARK = '\n#!planets\n'

function packDaily(p: DailyParts, unavailable: CounselorDataSource[]): string {
  const text = [
    p.daily,
    p.dayTables && `${DAY_TABLES_MARK}${p.dayTables}`,
    p.skyDetail && `${SKY_DETAIL_MARK}${p.skyDetail}`,
  ].join('')
  return unavailable.length ? `${UNAVAILABLE_MARK}${unavailable.join(',')}\n${text}` : text
}

function unpackDaily(cached: string): DailyParts & { unavailable: CounselorDataSource[] } {
  let text = cached
  let unavailable: CounselorDataSource[] = []
  if (cached.startsWith(UNAVAILABLE_MARK)) {
    const nl = cached.indexOf('\n')
    const head = cached.slice(UNAVAILABLE_MARK.length, nl < 0 ? undefined : nl)
    unavailable = head
      .split(',')
      .filter((s): s is CounselorDataSource => s === 'saju' || s === 'astro')
    text = nl < 0 ? '' : cached.slice(nl + 1)
  }
  const [withDays, skyDetail = ''] = text.split(SKY_DETAIL_MARK)
  const [daily, dayTables = ''] = withDays.split(DAY_TABLES_MARK)
  return { daily, dayTables, skyDetail, unavailable }
}

function contextResult(
  stableContext: string,
  { daily, dayTables, skyDetail }: DailyParts,
  unavailable: CounselorDataSource[]
): CounselorContextResult {
  return {
    stableContext,
    dailyContext: daily,
    ...(dayTables ? { dayTables } : {}),
    ...(skyDetail ? { skyDetail } : {}),
    ...(unavailable.length ? { unavailable } : {}),
  }
}

export interface CounselorMetaInput {
  birthDate: string
  /** 정규화된 'HH:MM'(시간 미상이면 앵커 — 출력엔 'unknown'). */
  birthTime: string
  birthTimeUnknown: boolean
  birthCityUnknown: boolean
  gender: 'male' | 'female'
  /** 성별을 받지 못해 gender 가 기본값인 사람. */
  genderUnknown?: boolean
  /** 출생지 좌표(미상이면 undefined — location 태그는 'unknown'). */
  latitude?: number
  longitude?: number
  /**
   * 사주 기둥 계산에 실제로 들어간 경도(평균태양시 보정) — 일 경계 노트가 기둥과 같은 경도를 쓴다.
   * buildAndCacheContext 가 buildDestinyContext 에 넘기는 값(좌표 없으면 존 기준 경도)과 같다.
   */
  pillarLongitude: number
  timezone: string
  lang: 'ko' | 'en'
  sources: DestinySources
}

/**
 * 사주 일자 ≠ 민용 날짜 노트(R3) — 일주는 평균태양시로 날을 센다(23:00 子初換日, CONVENTIONS
 * §1·§4)라 출생 민용 날짜와 다른 날일 수 있다. 두 경우 모두 적는다(판정 없음):
 *  - 평균태양시 23:00–24:00(자시) → 사주 일자는 다음 날(1990-12-31 23:59 서울 → 1991-01-01).
 *  - 서머타임·존 서쪽 경도로 벽시계만 자정을 넘음 → 평균태양시는 아직 전날이라 사주 일자도 전날
 *    (1987-07-20 00:15 서울 KDT → 평균태양시 07-19 22:43 → 07-19).
 * 사주 일자가 민용 날짜와 같으면(예: 2000-01-01 00:10 서울 — 평균태양시 1999-12-31 23:38 이지만
 * 자시라 다시 2000-01-01) 노트 없음. 시간 미상·사주 미선택이면 ''. 본명-순수 — 시계를 읽지 않는다.
 * 경도는 기둥과 같은 값(pillarLongitude — 출생지 미상이면 존 기준 경도로 풀린다). 진태양시
 * (균시차 포함)가 아니라 평균태양시다(docs/SOLAR_TIME_CONVENTION.md).
 */
export function dayTurnMetaNote(m: CounselorMetaInput): string {
  if (m.birthTimeUnknown || !m.sources.saju) return ''
  try {
    const { h, m: mi } = parseHourMinute(m.birthTime)
    const instant = resolveBirthInstantFromDate(m.birthDate, h, mi, m.timezone).utc
    const sd = sajuDayOfInstant(instant, m.pillarLongitude, m.timezone)
    const pad = (n: number) => String(n).padStart(2, '0')
    const sajuDay = `${sd.y}-${pad(sd.m)}-${pad(sd.d)}`
    if (sajuDay === m.birthDate) return ''
    const solarMin = meanSolarMinuteOfDay(instant, m.pillarLongitude, m.timezone)
    const isZi = solarMin >= SAJU_DAY_BOUNDARY_LMT_MIN
    // 평균태양시의 날짜 — 자시면 사주 일자의 전날, 아니면 사주 일자 그대로.
    const solarDate = isZi
      ? new Date(Date.UTC(sd.y, sd.m - 1, sd.d - 1)).toISOString().slice(0, 10)
      : sajuDay
    const { stemIndex, branchIndex } = computeDayPillarIndices(sd.y, sd.m, sd.d)
    const dayPillar = `${STEMS[stemIndex].name}${BRANCHES[branchIndex].name}`
    const hm = `${pad(Math.floor(solarMin / 60))}:${pad(Math.floor(solarMin % 60))}`
    const ko = `일 경계: 평균태양시 ${solarDate} ${hm}${isZi ? '(자시)' : ''} → 사주 일자 ${sajuDay}(일주 ${dayPillar})`
    const en = `day turn: mean solar ${solarDate} ${hm}${isZi ? ' (zi hour)' : ''} → saju day ${sajuDay} (day pillar ${dayPillar})`
    const astroKo = m.sources.astro ? `; 점성은 민용일 ${m.birthDate}` : ''
    const astroEn = m.sources.astro ? `; astro uses civil ${m.birthDate}` : ''
    return m.lang === 'en' ? `${en}${astroEn}` : `${ko}${astroKo}`
  } catch {
    return ''
  }
}

/**
 * <birth_data> 머리의 [Meta] 줄과 플래그 줄 — 순수 함수(캐시·시계·빌드 없음). 캐시 레이어와
 * 덤프·테스트 하네스가 같은 문자열을 쓰도록 내보낸다. 이 줄들은 buildDestinyContext 밖에서
 * 붙어 koStructuralLabels 가 안 닿으므로 lang 분기를 여기서 직접 한다(EN 에 한글 0).
 */
export function buildCounselorMetaLines(m: CounselorMetaInput): string[] {
  const L = (ko: string, en: string) => (m.lang === 'en' ? en : ko)
  const unknownTag = L('미상', 'unknown')
  const locTag = m.birthCityUnknown
    ? unknownTag
    : `${m.latitude?.toFixed(4) ?? '?'},${m.longitude?.toFixed(4) ?? '?'}`
  const timeTag = m.birthTimeUnknown ? unknownTag : m.birthTime || unknownTag
  // 차트와 같은 정규화 값(normalizeGender) — 예전엔 Meta 만 raw exact-match 라 'F' 입력이 M 으로 샜다.
  // 받지 못한 성별은 계산의 기본값을 적지 않는다 — 아래 줄이 무엇이 짐작인지 말한다.
  const genderTag = m.genderUnknown ? unknownTag : m.gender === 'female' ? 'F' : 'M'
  const dayTurn = dayTurnMetaNote(m)
  const parts: string[] = [
    `[Meta] birthDate: ${m.birthDate} | birthTime: ${timeTag} | gender: ${genderTag} | location: ${locTag} | timezone: ${m.timezone} | birthTimeUnknown: ${m.birthTimeUnknown ? 'true' : 'false'} | birthCityUnknown: ${m.birthCityUnknown ? 'true' : 'false'}${dayTurn ? ` | ${dayTurn}` : ''}`,
  ]
  // 시간 미상 — 시주·시주 관계·앵글·하우스만 가려진다. 일진은 날짜만으로 정해지므로 일진과
  // 년/월/일주의 관계는 유효하다(CONVENTIONS §5 삼주 읽기, B4). 단 년·월·일주가 출생일 24시간
  // 안에서 바뀌면(critic gap 1 — 서울 1988-08-08: 00:32 전 출생이면 일주 甲午) 그 기둥은
  // '사용 가능'에서 빼고, 다른 값·바뀌는 시각·행이 쓰는 정오 값을 적는다.
  if (m.birthTimeUnknown) {
    parts.push(timeUnknownFlagLine(m))
    const plain = plainDayTurnLine(m)
    if (plain) parts.push(plain)
  }
  if (m.birthCityUnknown)
    parts.push(
      L(
        '# 출생지 미상 — 위치 의존 결론 금지.',
        '# Birth city unknown — avoid location-dependent conclusions.'
      )
    )
  if (m.genderUnknown && m.sources.saju) parts.push(sexUnknownLine(m.lang))
  return parts
}

function stabilityOf(m: CounselorMetaInput): NatalStability | null {
  if (!m.sources.saju) return null
  try {
    return natalPillarStability({
      birthDate: m.birthDate,
      gender: m.gender,
      timeZone: m.timezone,
      longitude: m.pillarLongitude,
    })
  } catch {
    return null
  }
}

/**
 * 시간 미상 플래그 줄 — 기둥이 출생일 안에서 안정적이면 예전 문구 그대로.
 * 소스별: 점성만이면 사주 낱말(시주·일진) 없이 가려지는 점성 항목만, 사주만이면 점성 낱말
 * (ASC·MC·하우스) 없이 사주 항목만 적는다. 둘 다면 예전 문구 그대로(바이트 동일).
 */
function timeUnknownFlagLine(m: CounselorMetaInput): string {
  const en = m.lang === 'en'
  if (!m.sources.saju) {
    return en
      ? '# Birth time unknown — ASC, MC and houses are masked; points marked ~ move over the birth day.'
      : '# 시간 미상 — ASC·MC·하우스는 가려짐; ~ 표시 점은 출생일 하루 동안 움직임.'
  }
  const st = stabilityOf(m)
  const moving = new Set(st?.pillars.map((a) => a.pillar) ?? [])
  const stableKeys = (['year', 'month', 'day'] as const).filter((k) => !moving.has(k))
  const KO_P = { year: '연', month: '월', day: '일' } as const
  const fine = en
    ? `iljin and its relations to ${stableKeys.join('/')} are fine`
    : `일진과 ${stableKeys.map((k) => KO_P[k]).join('/')}주 관계는 사용 가능`
  const head = m.sources.astro
    ? en
      ? '# Birth time unknown — hour pillar, hour-based relations, ASC, MC and houses are masked'
      : '# 시간 미상 — 시주·시주 관련 관계·ASC·MC·하우스는 가려짐'
    : en
      ? '# Birth time unknown — hour pillar and hour-based relations are masked'
      : '# 시간 미상 — 시주·시주 관련 관계는 가려짐'
  const alts = (st?.pillars ?? []).map((a) =>
    en
      ? `${a.pillar} pillar ${a.noon} (${formatPillarAlt(a, 'en')}); rows use ${a.noon}`
      : `${KO_P[a.pillar]}주 ${a.noon}(${formatPillarAlt(a, 'ko')}) — 모든 행은 ${a.noon} 기준`
  )
  const d = st?.daeunStartAge
  if (d)
    alts.push(
      en
        ? `daeun start age ${d.noon} (${formatDaeunStartAlt(d, 'en')})`
        : `대운 시작 ${d.noon}세(${formatDaeunStartAlt(d, 'ko')})`
    )
  if (!stableKeys.length) return `${head}${alts.length ? `; ${alts.join('; ')}` : ''}.`
  return `${head}; ${fine}${alts.length ? `; ${alts.join('; ')}` : ''}.`
}

const ELEMENT_PLAIN: Record<string, { en: string; ko: string }> = {
  목: { en: 'Wood', ko: '나무' },
  화: { en: 'Fire', ko: '불' },
  토: { en: 'Earth', ko: '흙' },
  금: { en: 'Metal', ko: '쇠' },
  수: { en: 'Water', ko: '물' },
}

/** 'HH:MM' → '10:56 p.m.' / '오후 10시 56분'. */
function twelveHour(hm: string, en: boolean): string {
  const [h, mm] = hm.split(':').map(Number)
  const pm = h >= 12
  const h12 = h % 12 === 0 ? 12 : h % 12
  if (en) return `${h12}:${String(mm).padStart(2, '0')} ${pm ? 'p.m.' : 'a.m.'}`
  return `${pm ? '오후' : '오전'} ${pm ? h12 : h}시${mm ? ` ${mm}분` : ''}`
}

/**
 * 시간 미상 + 일주가 출생일 안에서 바뀔 때의 쉬운 말 한 줄 — 4차 블라인드(chat10 r5): 답이 'day pillar'
 * 라는 낱말을 그대로 옮겼다. 금지어를 늘리는 대신 모델이 베낄 쉬운 문장을 데이터에 둔다: 바뀌는 시각
 * (12시간제), 사주가 그 출생을 다음 날(또는 전날)로 보는 것, 나를 나타내는 오행이 어떻게 바뀌는지
 * (원소가 다르면 원소, 같으면 부드러운 쪽↔강한 쪽), 풀이 전체가 달라질 수 있음. 일주가 안정적이거나
 * 사주를 안 쓰면 ''.
 */
function plainDayTurnLine(m: CounselorMetaInput): string {
  const a: PillarAlt | undefined = stabilityOf(m)?.pillars.find((x) => x.pillar === 'day')
  if (!a) return ''
  const en = m.lang === 'en'
  const from = STEMS.find((s) => s.name === a.noon[0])
  const to = STEMS.find((s) => s.name === a.alt[0])
  if (!from || !to) return ''
  const fi = STEMS.indexOf(from)
  const next = (STEMS.indexOf(to) - fi + 10) % 10 === 1
  const time = twelveHour(a.switchHm, en)
  const when = en
    ? a.altBefore
      ? `if born before ${time}`
      : `if born at ${time} or later`
    : a.altBefore
      ? `${time} 전에 태어났다면`
      : `${time} 이후에 태어났다면`
  const day = en ? (next ? 'the next day' : 'the day before') : next ? '다음 날' : '전날'
  const fe = ELEMENT_PLAIN[from.element]
  const te = ELEMENT_PLAIN[to.element]
  if (!fe || !te) return ''
  const toStrong = to.yin_yang === '양'
  const change =
    from.element !== to.element
      ? en
        ? `the element that stands for you turns from ${fe.en} to ${te.en}`
        : `나를 나타내는 오행이 ${fe.ko}에서 ${te.ko}${te.ko === '흙' ? '으로' : '로'} 바뀌고`
      : en
        ? `the element that stands for you stays ${fe.en} but turns from its ${toStrong ? 'softer' : 'stronger'} kind to its ${toStrong ? 'stronger' : 'softer'} kind`
        : `나를 나타내는 오행은 그대로 ${fe.ko}${['불', '흙', '물'].includes(fe.ko) ? '이' : ''}지만 ${toStrong ? '부드러운' : '강한'} 쪽에서 ${toStrong ? '강한' : '부드러운'} 쪽으로 바뀌고`
  return en
    ? `# In plain words: ${when}, saju counts the birth as ${day}, so ${change}, and the whole reading, timing included, could shift.`
    : `# 쉬운 말: ${when} 사주는 ${day} 태어난 것으로 봐서, ${change} 시기까지 풀이 전체가 달라질 수 있음.`
}

function birthFingerprint(b: CounselorBirthInput): string {
  const gender = normalizeGender(b.gender)
  return [
    b.birthDate ?? '',
    // 앵커 정규화 뒤의 값 — 시간 미상('00:00'/미입력/플래그)은 전부 정오로
    // 수렴하므로 같은 사람의 미상 표기가 달라도 키가 갈리지 않는다.
    b.birthTime ?? TIME_UNKNOWN_ANCHOR,
    // 차트/Meta 와 같은 정규화 값으로 — 'F'/'female'/'FEMALE' 이 서로 다른 캐시
    // 키로 갈려 같은 사람이 중복 빌드되던 fragmentation 방지.
    // 성별을 받지 못한 사람은 계산은 기본값과 같아도 '계산이 고른 때'의 줄이 달라 따로 구분한다.
    gender === 'male' || gender === 'female' ? gender : 'male?',
    // ensureCounselorContext 가 출생 타임존 resolver 로 이미 채운 값.
    b.timezone ?? '',
    b.latitude ?? '',
    b.longitude ?? '',
  ].join('|')
}

// 동시 중복 빌드 단일화(single-flight) — 첫 방문(콜드)엔 진입 워밍(/warm)과
// 첫 질문(/realtime)이 수백 ms 간격으로 같은 키를 miss 해, 무거운 천체력 빌드가
// *두 번 동시에* 돌며 같은 인스턴스 CPU 를 서로 뺏었다(워밍의 head start 무의미).
// 진행 중 빌드 promise 를 키별로 공유해 두 번째 요청이 첫 빌드에 합류하게 한다.
// 인스턴스-로컬 map 이라 별도 인스턴스로 갈린 요청엔 안 닿지만(그 경우 기존과
// 동일), 같은 인스턴스에선 빌드가 정확히 1회다. settle 시 제거 — 실패는 공유
// 순간까지만이고 다음 호출은 새로 빌드한다(실패 캐싱 없음).
const inFlightBuilds = new Map<string, Promise<CounselorContextResult>>()

/**
 * 캐시 hit 이면 즉시 반환, miss 면 빌드 후 캐시하고 반환.
 * realtime 답변 경로와 워밍 경로가 공유 — 워밍이 먼저 돌면 답변은 캐시 hit.
 */
export async function ensureCounselorContext(
  body: CounselorBirthInput,
  userId: string,
  lang: 'ko' | 'en',
  // 이번 답변 데이터 소스(사주만/점성만/둘 다). 캐시 키에 포함해야 소스를
  // 바꾼 요청이 옛 소스로 빌드된 컨텍스트를 잘못 hit 하지 않는다.
  sources: DestinySources = { saju: true, astro: true },
  // '오늘'(출생 tz 의 민용 날짜 — 보는 사람 날짜가 다르면 그것도 함께 적는다)을 정하는 순간.
  // 테스트·덤프·라우트가 한 번 읽은 시계를 그대로 넘길 수 있게 주입한다.
  now: Date = new Date()
): Promise<CounselorContextResult> {
  if (counselorForm() === 'sheet') return ensureSheetContext(body, userId, lang, sources, now)

  // 시간 모름 → 정오 앵커(SSOT: birthTimeAnchor). 예전 '00:00' 앵커는 진태양시
  // 보정(-32분)으로 일주가 전날로 밀려, 상담사 LLM 이 통합리포트와 다른 사주를
  // 읽었다. '00:00' 입력도 미상으로 취급(프로필 저장 규약) — hourUnknown 판정과
  // 계산 앵커가 같은 헬퍼에서 나와 갈리지 않는다.
  const anchor = resolveBirthTimeAnchor(body.birthTime, body.birthTimeUnknown)
  // 출생 타임존도 여기서 한 번 확정한다(resolveBirthTimezone — 명시 tz → 출생 좌표의 tz →
  // 사주 기준 존). 키·Meta·차트·'오늘'이 모두 같은 존을 본다. 예전엔 tz 가 없으면
  // 좌표가 뉴욕이어도 'Asia/Seoul' 로 계산하고 서울 날짜를 '오늘'로 잡았다.
  const birthTz = resolveBirthTimezone(
    {
      timezone: body.timezone,
      latitude: body.birthCityUnknown ? undefined : body.latitude,
      longitude: body.birthCityUnknown ? undefined : body.longitude,
    },
    { context: 'counselorContextCache' }
  )
  body = {
    ...body,
    birthTime: anchor.time,
    birthTimeUnknown: anchor.timeUnknown,
    timezone: birthTz,
  }
  const hourUnknown = anchor.timeUnknown
  // 좌표가 없으면 도시 미상으로 본다 — timezone 이 있든 없든. 예전엔 timezone 이
  // 있으면(&& !body.timezone) cityUnknown=false 라, 좌표 없이 timezone 만 온
  // 요청이 서울 폴백 좌표(37.5665,126.978)로 ASC/MC/하우스를 계산하고 그걸
  // placeUnreliable=false 로 "신뢰"라 표기해 내보냈다(예: New York timezone 인데
  // 서울 앵글). 좌표 부재 자체를 미상으로 처리해 날조된 앵글이 신뢰로 새는 걸 막는다.
  const cityUnknown =
    !!body.birthCityUnknown || (body.latitude === undefined && body.longitude === undefined)
  const userTz = resolveUserTz(body)
  // 시계는 하나(출생 tz). '오늘'·세운/월운·일진·트랜짓 스냅샷·정확각 창이 모두 같은 출생 tz 의
  // 민용 날짜를 본다 — 예전엔 보는 사람 날짜를 '(dates: 출생 tz)' 로 표기해, 서울 출생·LA 시청이면
  // 서울이 이미 12-07 인데 '오늘 12-06(서울)' 로 적고 하루 전 하늘·지난 월운을 실었다(LEAN+ 리뷰).
  // 보는 사람의 날짜가 다르면 머리줄에 따로 적고 DAILY 가 그 날도 포함한다.
  const localNow = getNowInTimezone(birthTz, now)
  const viewerNow = getNowInTimezone(userTz, now)
  const viewerDiffers =
    viewerNow.year !== localNow.year ||
    viewerNow.month !== localNow.month ||
    viewerNow.day !== localNow.day
  const localDateKey = `${localNow.year}-${localNow.month}-${localNow.day}${viewerDiffers ? `~v${viewerNow.year}-${viewerNow.month}-${viewerNow.day}` : ''}`
  // lang 을 키에 포함 — 빌드된 컨텍스트는 언어별로 다르다(한/영 라벨). 예전엔
  // 키에 lang 이 없어, ko 로 워밍/빌드한 캐시가 en 요청(쿠키/토글 전환)에 그대로
  // 서빙돼 "영문 시스템 프롬프트 + 한글 데이터" 혼용이 났다. v12→v13 으로 무효화.
  // sources(사주만/점성만/둘 다)도 키에 포함 — 소스 토글마다 컨텍스트 바이트가
  // 달라, 안 넣으면 "사주만"으로 빌드된 캐시가 "둘 다" 요청에 잘못 hit 한다.
  const srcTag = `s${sources.saju ? 1 : 0}${sources.astro ? 1 : 0}`
  // v13→v14: 2026-11 엔진 정합(절입 순간·관계·신살·강약/용신·프로펙션·교차)으로
  // 컨텍스트 내용이 바뀌어 무효화. stable 은 TTL 30일이라 안 올리면 옛 판정이 남는다.
  // 그 뒤로는 엔진 버전 묶음(ENGINE_VERSION_TAG — 사주·캘린더·본명·트랜짓·hellenistic)을
  // 키에 접는다(엔진 감사 E14): 엔진이 올라가면 키가 저절로 바뀐다. vN 은 이제
  // *컨텍스트 포맷*(이 파일·counselorContext 의 조립 규칙) 버전만 뜻한다.
  // v14→v15: 날짜 달린 원자료 타이밍(대운·세운·월운 날짜 창, 일진 행 관계, 운 × 본명 관계
  // 전부, 공망 쌍), year/month/day/hour 기둥 이름, 시간 미상 플래그 문구, 자시 노트 등
  // 포맷이 바뀌었다(CACHE_VERSIONING.md 표).
  // v15→v16: LEAN+ — 모든 날짜 YYYY-MM-DD, 기간은 'from · next … from', 느린 행성 오브 행 캡 해제,
  // 빠른/느린 정확각·정지 목록, ## MONTHS AHEAD, 다음 세운 관계, 프로펙션·ZR 다음 기간,
  // 시간 미상 기둥 안정성(일주 대안) 줄.
  // v16→v17: '오늘' = 출생 tz 의 민용 날짜(보는 사람 날짜가 다르면 머리줄에 병기, DAILY 는 둘 중
  // 이른 날부터), DAILY 14일, 다음 세운과 같은 월운 줄은 세운 줄을 가리킴, 시간 미상 ~달 범위
  // 트랜짓 창 줄 + 달 범위의 다수 사인 비율.
  // v17→v19(v18 은 claude/counselor-quality-3 몫이라 건너뜀): 일진 행의 (오늘)/(내일), 기간 줄의
  // (오늘 시작), 트랜짓 달 줄의 (오늘) 표지가 보는 사람 날짜를 따른다(달 줄은 그때 잰 날짜를 단다,
  // '보는 사람 오늘' 표지 없음 — 보는 사람 날짜가 출생 tz 날짜와 같으면 바이트 동일, 라이브 핫픽스 H4).
  // v19→v21(v20 은 위 병합 해소값이라 건너뜀): 시간 미상 플래그 줄이 소스별 — 점성만이면 사주 낱말
  // 없이 'ASC·MC·하우스 가려짐; ~ 점은 하루 동안 움직임', 사주만이면 점성 낱말 없이 시주 항목만.
  // v22→v23: stable 에 평생 지도(## LIFE MAP 대운 열 칸 + 생애 마디, ## YEAR TABLE 10년 전~30년 뒤).
  // 해마다 표의 창이 올해(출생 tz)를 기준으로 하므로 stable 키에 그 해를 접는다(:y2026) — 해가 바뀌면
  // 새로 빌드한다.
  // v23→v24: 시기 줄이 판정 대신 계산된 사실만 싣는다(위 COUNSELOR_CTX_FORMAT_VERSION 주석).
  // v24→v26(v25 는 계산 수정 브랜치의 값): 사실만 싣는 줄과 계산 수정이 함께 든 첫 포맷(위 주석).
  // v26→v27: 생애 마디의 뜻풀이 삭제, 하우스 지나는 순서, 달 줄의 끝날(위 주석).
  // v27→v28→v29: 이름표만, v29→v30: 삶의 영역별 한마디(위 주석).
  const stableCtxKey = `counselor:ctx:stable:${COUNSELOR_CTX_FORMAT_VERSION}:${ENGINE_VERSION_TAG}:${lang}:${srcTag}:${userId}:${birthFingerprint(body)}:${hourUnknown ? 'tU' : 'tK'}:${cityUnknown ? 'cU' : 'cK'}:${userTz}:y${localNow.year}`
  const dailyCtxKey = `counselor:ctx:daily:${COUNSELOR_CTX_FORMAT_VERSION}:${ENGINE_VERSION_TAG}:${lang}:${srcTag}:${userId}:${birthFingerprint(body)}:${hourUnknown ? 'tU' : 'tK'}:${cityUnknown ? 'cU' : 'cK'}:${userTz}:${localDateKey}`

  // 두 키는 독립 — Redis 왕복을 병렬로 (직렬 대비 ~5ms, 매 상담 메시지 hot path).
  const [cachedStable, cachedDaily] = await Promise.all([
    cacheGet<string>(stableCtxKey),
    cacheGet<string>(dailyCtxKey),
  ])
  if (cachedStable && cachedDaily) {
    // 실패 값(60s)이면 표지를 떼고 무엇이 빠졌는지 함께 돌려준다(H6). 본문이 빈 실패 값은 예전처럼
    // miss 로 보고 다시 빌드한다.
    const { unavailable, ...parts } = unpackDaily(cachedDaily)
    if (parts.daily) return contextResult(cachedStable, parts, unavailable)
  }

  // miss — 같은 키의 빌드가 이미 돌고 있으면 합류(single-flight).
  // dailyCtxKey 가 가장 구체적(=stable 키를 포함하는 조합 + 날짜)이라 이걸 키로 쓴다.
  const running = inFlightBuilds.get(dailyCtxKey)
  if (running) return running

  const buildP = buildAndCacheContext(body, lang, {
    stableCtxKey,
    dailyCtxKey,
    localNow,
    viewer: viewerDiffers ? { tz: userTz, day: viewerNow } : undefined,
    hourUnknown,
    cityUnknown,
    userTz,
    sources,
  })
  inFlightBuilds.set(dailyCtxKey, buildP)
  try {
    return await buildP
  } finally {
    inFlightBuilds.delete(dailyCtxKey)
  }
}

/** miss 경로의 실제 빌드+캐시 — single-flight 로 공유되는 본체. */
async function buildAndCacheContext(
  body: CounselorBirthInput,
  lang: 'ko' | 'en',
  opts: {
    stableCtxKey: string
    dailyCtxKey: string
    localNow: { year: number; month: number; day: number }
    /** 보는 사람 tz 의 날짜가 출생 tz 의 오늘과 다를 때만 — 머리줄 병기·DAILY 시작일. */
    viewer?: { tz: string; day: { year: number; month: number; day: number } }
    hourUnknown: boolean
    cityUnknown: boolean
    userTz: string
    sources: DestinySources
  }
): Promise<CounselorContextResult> {
  const { stableCtxKey, dailyCtxKey, localNow, viewer, hourUnknown, cityUnknown, userTz, sources } =
    opts
  // 출생 tz 의 '오늘'(민용 날짜)을 실어 나르는 Date — buildDestinyContext 는 이 값의
  // *UTC 필드(연·월·일)만* 읽는다(서버 TZ 무관). 순간으로 쓰지 않는다: 대운·세운·월운·
  // 트랜짓은 그 안에서 그 날짜로 다시 정한다 — 세운·월운은 캘린더와 같은 pillarsForLocalDate,
  // 순간이 필요한 계산은 출생 tz 의 그날 정오(counselorDayAnchor). 예전엔 이 UTC 정오를
  // 그대로 순간으로 써서 UTC+12..+14 에선 다음 현지 날을 읽었다(재감사 TP-5 · CNS-1).
  const queryDate = new Date(Date.UTC(localNow.year, localNow.month - 1, localNow.day, 12, 0, 0))
  // ensureCounselorContext 가 출생 타임존 resolver 로 채운 값 — 이 폴백은 방어용.
  const tz = body.timezone ?? resolveBirthTimezone({}, { context: 'counselorContextCache' })
  const birthDate = body.birthDate ?? ''
  // body 는 ensureCounselorContext 에서 앵커 정규화 완료 — 이 폴백은 방어용.
  const birthTime = body.birthTime ?? TIME_UNKNOWN_ANCHOR
  const gender: 'male' | 'female' = normalizeGender(body.gender) === 'female' ? 'female' : 'male'
  const genderUnknown = normalizeGender(body.gender) !== gender
  const latitude = body.latitude ?? defaultLatitudeFor(tz)
  const longitude = body.longitude ?? defaultLongitudeFor(tz)
  const birthTimeUnknown = hourUnknown
  const birthCityUnknown = cityUnknown

  // 이 Meta 블록은 buildDestinyContext 밖(캐시 레이어)에서 붙으므로 EN-safety
  // 패스(koStructuralLabels)가 안 닿는다 → buildCounselorMetaLines 가 lang 분기를 직접 해
  // EN 세션에 한국어('미상', '# 시간 미상…')가 새지 않는다.
  // 차트는 normalizeGender(body.gender)('F'/'Female'/'FEMALE' 등 관대 처리)로
  // 계산하는데, 예전엔 Meta 태그만 raw exact-match(body.gender === 'female')라
  // 'F'/'Female' 입력 시 차트는 여성인데 프롬프트엔 gender: M 으로 새 상담사가
  // 성별을 반대로 읽었다(대운 방향은 성별 의존). 차트와 같은 정규화 값을 쓴다.
  const parts = buildCounselorMetaLines({
    birthDate: body.birthDate ?? '',
    birthTime,
    birthTimeUnknown,
    birthCityUnknown,
    gender,
    genderUnknown,
    latitude: body.latitude,
    longitude: body.longitude,
    pillarLongitude: longitude,
    timezone: tz,
    lang,
    sources,
  })

  let stableCtxBody = ''
  let dayParts: DailyParts = { daily: '', dayTables: '', skyDetail: '' }
  let buildFailed = false
  // 요청했지만 못 만든 소스 — 라우트의 [Data note] 용(H6).
  let unavailable: CounselorDataSource[] = []
  try {
    const split = await buildDestinyContext(
      {
        birthDate,
        birthTime,
        gender,
        timezone: tz,
        latitude,
        longitude,
        birthTimeUnknown: hourUnknown,
        birthCityUnknown: cityUnknown,
        genderUnknown,
      },
      queryDate,
      lang,
      userTz,
      sources,
      viewer
    )
    stableCtxBody = split.stable
    dayParts = {
      daily: split.daily,
      dayTables: split.dayTables ?? '',
      skyDetail: split.skyDetail ?? '',
    }
    // 요청한 소스 중 하나가 조용히 실패(예: astro throw → 사주만 남음)했으면
    // 부분 결과다 — 30일 정본으로 굳히지 않고 아래 네거티브 TTL 로만 저장한다.
    if (split.degraded) {
      buildFailed = true
      // buildDestinyContext 의 degraded 는 점성 절 throw 뿐이다(사주 throw 는 아래 catch).
      unavailable = ['astro']
    }
  } catch (err) {
    buildFailed = true
    // 빌드 전체 실패 → [Meta] 만 남는다: 요청한 소스 전부가 빠졌다.
    unavailable = (['saju', 'astro'] as const).filter((s) => sources[s])
    logger.warn('[counselorContextCache] destiny context build failed', {
      err: err instanceof Error ? err.message : String(err),
    })
  }

  const stableContext = `<birth_data>\n${parts.join('\n')}${stableCtxBody ? `\n\n${stableCtxBody}` : ''}\n</birth_data>`

  // 빌드 실패 시엔 차트 없는 [Meta]-only 컨텍스트가 나오는데, 예전엔 이걸 30일
  // 정본 캐시에 그대로 박아 이후 최대 30일간 차트 0 인 답변을 매 턴 과금하며
  // 내보냈다(자가복구 불가). 실패 시엔 짧은 네거티브 TTL(60s)로만 캐시해 —
  // 이번 요청은 degraded 컨텍스트로 답하되(신규 500 없음) 1분 뒤 다음 요청이
  // 정상 빌드를 재시도하게 한다.
  const NEGATIVE_TTL_SEC = 60
  const stableTtl = buildFailed ? NEGATIVE_TTL_SEC : CACHE_TTL.NATAL_CHART // 실패 60s / 정상 30d
  const dailyTtl = buildFailed ? NEGATIVE_TTL_SEC : CACHE_TTL.CALENDAR_DATA // 실패 60s / 정상 1d

  await Promise.all([
    cacheSet(stableCtxKey, stableContext, stableTtl),
    cacheSet(dailyCtxKey, packDaily(dayParts, unavailable), dailyTtl),
  ])
  return contextResult(stableContext, dayParts, unavailable)
}

/**
 * 턴마다 붙이는 표(그해 달마다 · 그 달의 날마다)의 한 사람 — 출생 정규화(정오 앵커·출생 tz·좌표 폴백·
 * 성별)는 ensureCounselorContext 와 같은 resolver 를 거친다. 생일이 없으면 null.
 */
function turnTablePerson(body: CounselorBirthInput, now: Date) {
  const birthYear = Number((body.birthDate ?? '').slice(0, 4))
  if (!birthYear) return null
  const anchor = resolveBirthTimeAnchor(body.birthTime, body.birthTimeUnknown)
  const timeZone = resolveBirthTimezone(
    {
      timezone: body.timezone,
      latitude: body.birthCityUnknown ? undefined : body.latitude,
      longitude: body.birthCityUnknown ? undefined : body.longitude,
    },
    { context: 'counselorTurnTables' }
  )
  const person: LifeMapPerson = {
    birthDate: body.birthDate ?? '',
    birthTime: anchor.time,
    gender: normalizeGender(body.gender) === 'female' ? 'female' : 'male',
    timeZone,
    latitude: body.latitude ?? defaultLatitudeFor(timeZone),
    longitude: body.longitude ?? defaultLongitudeFor(timeZone),
    birthTimeUnknown: anchor.timeUnknown,
    birthCityUnknown:
      !!body.birthCityUnknown || (body.latitude === undefined && body.longitude === undefined),
  }
  const at = counselorDayAnchor(getNowInTimezone(timeZone, now), timeZone)
  return { person, birthYear, at, today: ymdInTz(now, timeZone) }
}

/**
 * 이번 턴의 '그해 달마다'(## YEAR DETAIL) — 질문(없으면 앞 대화)이 12개월 창(## MONTHS AHEAD) 밖의
 * 해·나이·나이대를 짚으면 그해의 달 12줄(향후 월운과 같은 칸)을 낸다. 많아야 2개 해. 사주가
 * 꺼졌거나 짚은 해가 없으면 ''. 캐시하지 않는다(질문마다 다르고 계산이 가볍다).
 */
export function buildCounselorYearDetail(
  body: CounselorBirthInput,
  lang: 'ko' | 'en',
  sources: DestinySources,
  // 이번 질문과 앞 대화(timeTexts).
  texts: readonly TimeText[],
  now: Date = new Date()
): string {
  const who = sources.saju ? turnTablePerson(body, now) : null
  if (!who) return ''
  const { person, birthYear, at, today } = who
  const years = pickDetailYears(texts, {
    birthYear,
    currentYear: Number(today.slice(0, 4)),
    isCovered: (y) => yearCoveredByMonthsAhead(y, today, person.timeZone),
    // 십 년을 통째로 물으면 해마다 표와 buildCounselorFarYears 가 그 해들을 한 줄씩 낸다.
    hasYearRow: () => true,
  })
  const text = years
    .map((y) => buildYearDetail(person, y, lang, at))
    .filter(Boolean)
    .join('\n\n')
  return lang === 'ko' ? koStructuralLabels(text) : text
}

/**
 * 이번 턴의 '물은 해들' — 나이대를 통째로 묻는 질문('my sixties', '20대는 왜')의 해 가운데 해마다 표가 적지
 * 않은 해의 줄. 표 안의 십 년이면 ''. 캐시하지 않는다.
 */
export async function buildCounselorFarYears(
  body: CounselorBirthInput,
  lang: 'ko' | 'en',
  sources: DestinySources,
  texts: readonly TimeText[],
  now: Date = new Date()
): Promise<string> {
  const who = sources.saju || sources.astro ? turnTablePerson(body, now) : null
  if (!who) return ''
  const { person, birthYear, at, today } = who
  const years = pickStretchYears(texts, { birthYear, currentYear: Number(today.slice(0, 4)) })
  if (!years.length) return ''
  const text = await buildFarYears(person, years, lang, { now: at, sources })
  return lang === 'ko' ? koStructuralLabels(text) : text
}

/**
 * 이번 턴에 하루하루의 표(dayTables)를 싣나 — 하루를 말하는 질문(needsSingleDays)이거나, 짚은 달의 남은 날이
 * 그 14일 안에 다 드는 질문('12월은 어때요?'를 12월 26일에). 뒤의 것은 ## MONTH DAYS 가 내지 않는 달이다.
 */
export function counselorNeedsDays(
  body: CounselorBirthInput,
  texts: readonly TimeText[],
  now: Date = new Date()
): boolean {
  if (needsSingleDays(texts)) return true
  const who = turnTablePerson(body, now)
  if (!who) return false
  const today = ymdInTz(now, resolveUserTz(body))
  const dailyThrough = addDaysYmd(who.today, DAILY_WINDOW_DAYS - 1)
  return pickDetailMonths(texts, { birthYear: who.birthYear, today }).some((m) =>
    monthLeftBy(m, today, dailyThrough)
  )
}

/**
 * 이번 턴의 '그 달의 날마다'(## MONTH DAYS) — 질문이 달을 짚으면('2031년 5월', 'March 2027', '다음 달')
 * 그 달의 날마다를 낸다. 많아야 2개 달. 남은 날이 모두 ## DAILY 14일에 드는 이번 달은 내지 않는다
 * (그런 질문에는 counselorNeedsDays 가 14일 표를 싣는다).
 * '이번 달'·'다음 달'과 (오늘)·(지난 날) 표시는 보는 사람의 날짜 기준. 캐시하지 않는다.
 */
export async function buildCounselorMonthDays(
  body: CounselorBirthInput,
  lang: 'ko' | 'en',
  sources: DestinySources,
  texts: readonly TimeText[],
  now: Date = new Date()
): Promise<string> {
  const who = sources.saju || sources.astro ? turnTablePerson(body, now) : null
  if (!who) return ''
  const today = ymdInTz(now, resolveUserTz(body))
  const dailyThrough = addDaysYmd(who.today, DAILY_WINDOW_DAYS - 1)
  const months = pickDetailMonths(texts, {
    birthYear: who.birthYear,
    today,
    isCovered: (m) => monthLeftBy(m, today, dailyThrough),
  })
  if (!months.length) return ''
  const text = await buildMonthDays(who.person, months, lang, { now: who.at, today, sources })
  return lang === 'ko' ? koStructuralLabels(text) : text
}

/**
 * 이번 턴의 '한 해 한눈에' — 한 해나 달들을 통째로 묻는 질문에 달마다 한 줄씩, 좋은 달과 조심할 달을 표시해서.
 * '이번 질문'만 본다(앞 질문이 짚은 해는 달을 이어 물을 때만 끌어온다). 캐시하지 않는다.
 */
export async function buildCounselorYearGlance(
  body: CounselorBirthInput,
  lang: 'ko' | 'en',
  sources: DestinySources,
  texts: readonly TimeText[],
  now: Date = new Date()
): Promise<string> {
  const who = sources.saju || sources.astro ? turnTablePerson(body, now) : null
  if (!who) return ''
  const { person, birthYear, at } = who
  const today = ymdInTz(now, resolveUserTz(body))
  const view = askedYearView(texts, { birthYear, today, whenToo: !sources.saju })
  if (view === null) return ''
  const genderKnown = normalizeGender(body.gender) === person.gender
  const natal = sources.saju
    ? periodNatalOf(sajuFactsOf(person, at), genderKnown ? person.gender : '')
    : null
  const months = natal
    ? glanceMonths(view, today, person.timeZone)
    : calendarGlanceMonths(view, today)
  const astro = sources.astro
    ? await collectAstroFacts({ ...person, timezone: person.timeZone }, at)
    : null
  const side = astro && {
    chart: astro._chart,
    placeUnreliable: astro.natal.placeUnreliable === true,
    timeUnknown: person.birthTimeUnknown === true,
  }
  const { timeZone, birthDate } = person
  const hits = side && slowExactsIn(side, months, timeZone)
  const runs = side && !natal ? slowHardRunsIn(side, months, timeZone) : undefined
  const text = formatYearGlance({ view, today, timeZone, birthDate, natal, hits, runs }, lang)
  return lang === 'ko' ? koStructuralLabels(text) : text
}

/**
 * 이번 턴의 '계산이 고른 날' — ## MONTH DAYS 와 같은 규칙으로 질문이 짚은 달에서, 달력 페이지의 표시로 좋은
 * 날 셋과 힘든 날 둘. 달력은 사주와 점성을 함께 세므로 둘 다 켠 상담에만 싣는다. loadMonth 는 이미 만들어 둔
 * 달만 돌려준다(없으면 null — 줄을 뺀다).
 */
export async function buildCounselorPickedDays(
  body: CounselorBirthInput,
  lang: 'ko' | 'en',
  sources: DestinySources,
  texts: readonly TimeText[],
  now: Date,
  loadMonth: (
    person: LifeMapPerson,
    ym: string
  ) => Promise<{ ym: string; days: readonly MarkedDay[] } | null>
): Promise<string> {
  const who = sources.saju && sources.astro ? turnTablePerson(body, now) : null
  if (!who) return ''
  const today = ymdInTz(now, resolveUserTz(body))
  const named = pickDetailMonths(texts, { birthYear: who.birthYear, today })
  const months = await Promise.all(
    named.map((m) => loadMonth(who.person, `${m.year}-${String(m.month).padStart(2, '0')}`))
  )
  return months
    .map((m) => (m ? formatPickedDays(m, today, lang) : ''))
    .filter(Boolean)
    .join('\n\n')
}

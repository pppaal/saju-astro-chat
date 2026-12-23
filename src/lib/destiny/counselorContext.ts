/**
 * Destiny counselor context layer — builds the LLM-facing context DIRECTLY
 * from the raw saju/astro engine (not by post-processing rendered text).
 * Raw engine calc is untouched; this only reads from it. KO/EN via locale.
 *
 * Increment ①: SAJU section.
 */
import { ELEMENT_KO_TO_EN, STEMS } from '@/lib/saju/constants'
import { STEM_HANJA_TO_HANGUL } from '@/lib/saju/graphIds'
import { collectSajuFacts } from '@/lib/destiny/sajuFacts'
import {
  computeCurrentUnse,
  detectLuckRelationsAll,
  type CivilDay,
  type CurrentUnse,
  type LuckRelation,
  type NatalStemBranchPillars,
} from '@/lib/saju/currentUnse'
import {
  addDays as addDateDays,
  daeunWindows,
  monthWindows,
  pillarsForLocalDate,
  yearWindows,
  type PeriodWindow,
} from '@/lib/calendar-engine/periodPillars'
import { halfHarmonyOf } from '@/lib/saju/relationTables'
import {
  formatMoonPoint,
  moonDayMajority,
  moonRangeOverBirthDay,
  variesOverBirthDay,
} from '@/lib/destiny/natalMoonRange'
import { oppositeSignChange, type NatalSignChange } from '@/lib/destiny/natalSignChange'
import { DAEUN_SPAN_YEARS, DAEUN_TROPICAL_YEAR_DAYS } from '@/lib/saju/daeunAge'
import { lunarToSolar } from '@/lib/saju/lunarDate'
import {
  formatAtAGlance,
  type GlanceArea,
  type GlanceSky,
  type GlanceDay,
  formatLuckJudgment,
  isPartnerSign,
  judgeLuckRelations,
  type GlanceRow,
} from '@/lib/destiny/monthJudgment'
import { resolveBirthInstant } from '@/lib/datetime/resolveBirthInstant'
import { collectAstroFacts } from '@/lib/destiny/astroFacts'
import { getShinsalHits, getTwelveStagesForPillars, toSajuPillarsLike } from '@/lib/saju/shinsal'
import { formatAstroSelf } from '@/lib/destiny/astroSelfFormatter'
import { slimAstroSelf } from '@/lib/destiny/astroSlim'
import { buildCounselorAstroTiming } from '@/lib/destiny/counselorTiming'
import {
  formatRelationTokens,
  missingBranchTag,
  noRelationLabel,
  PILLAR_WORD_EN,
  PILLAR_WORD_KO,
  sibsinOf,
  tenGodsPair,
} from '@/lib/destiny/relationTokens'
import { monthRelations, monthTimelineWindows } from '@/lib/destiny/monthTimeline'
import { formatPillarAlt, natalPillarStability } from '@/lib/destiny/natalStability'
import { lastAndNextCivilBirthday, ymdInTz } from '@/lib/destiny/fullDate'
import { calculateProfection } from '@/lib/astrology/foundation/profections'
import { toChart } from '@/lib/astrology/foundation/astrologyService'
import { extendChartWithExtraPoints } from '@/lib/astrology/foundation/extraPoints'
import { isPlaceDependentPoint } from '@/lib/astrology/foundation/placeMask'
import { formatLongitude } from '@/lib/astrology/foundation/utils'
import type { ExtraPoint, PlanetBase } from '@/lib/astrology/foundation/types'
import { getIljinCalendar } from '@/lib/saju/unse'
import { parseHourMinute } from '@/lib/saju/timeParse'
import { astroAnchorTime } from '@/lib/saju/birthTimeAnchor'
import { logger } from '@/lib/logger'
import type { DayMaster } from '@/lib/saju/types'
import { BRANCH_MAIN_QI } from '@/lib/saju/core/sibsin'
import { SIBSIN_EN as SIBSIN_EN_BASE } from '@/lib/saju/sibsinLabels'
import { PLANET_KO as PLANET_KO_BASE } from '@/lib/calendar-engine/data/planetNames'
import { koStructuralLabels } from '@/lib/llm/koStructuralLabels'
import { SIGN_KO } from '@/lib/astrology/signLabels'
import type { DestinySources } from '@/lib/destiny/counselorRequest'
import { defaultLatitudeFor, defaultLongitudeFor } from '@/lib/saju/timezone'
import { resolveBirthTimezone } from '@/lib/datetime/resolveTimezone'
import { GEOKGUK_NAME_EN } from '@/lib/saju/geokgukNameEn'
import { shinsalNameEn } from '@/lib/calendar-engine/derivers/signalI18n'

const ALL_SOURCES: DestinySources = { saju: true, astro: true }

const HOUSE_THEME_KO: Record<number, string> = {
  1: '자아·몸',
  2: '재물·소유',
  3: '소통·이동',
  4: '가정·뿌리',
  5: '연애·창작',
  6: '일·건강',
  7: '관계·파트너',
  8: '위기·변형',
  9: '해외·학문·확장',
  10: '직업·명예',
  11: '인맥·소망',
  12: '내면·고독',
}
const HOUSE_THEME_EN: Record<number, string> = {
  1: 'self·body',
  2: 'wealth·assets',
  3: 'communication·travel',
  4: 'home·roots',
  5: 'romance·creativity',
  6: 'work·health',
  7: 'partnership',
  8: 'crisis·transformation',
  9: 'travel·study·expansion',
  10: 'career·status',
  11: 'network·hopes',
  12: 'inner·solitude',
}

export type Locale = 'ko' | 'en'

// 10행성 + 앵글(ASC/MC) 은 캘린더 엔진 공용 정본(PLANET_KO) 재사용. 교점(Node/
// True Node/North Node=북교점) 은 이 소비처 고유 키라 spread 후 추가.
const PLANET_KO_A: Record<string, string> = {
  ...PLANET_KO_BASE,
  Node: '북교점',
  'True Node': '북교점',
  'North Node': '북교점',
}
// 본명 추가점 표시명 [ko, en] — KO 는 캘린더 KO 칩(evidenceLadder)과 같은 이름(B1).
const POINT_NAME: Record<string, [string, string]> = {
  Chiron: ['카이런', 'Chiron'],
  Lilith: ['릴리스', 'Lilith'],
  PartOfFortune: ['포르투나', 'Fortune'],
  Vertex: ['버텍스', 'Vertex'],
}
// 별자리 KO(long form) — 정본(astrology/signLabels) 재사용. 소비처가 '자리'
// 접미사를 벗겨 짧게 쓰지만 정본 long form 을 인덱싱 후 가공.
const SIGN_KO_A = SIGN_KO
// essential dignity — ko 라벨. EN locale 은 raw enum(domicile/detriment) 유지.
// 판정어(강함/약함)가 아니라 점성 위계 용어 그대로 — 레전드의 '본질적 위계' 와 같고,
// domicile→본궁·detriment→손상 은 koStructuralLabels 의 같은 단어 매핑과 맞춘다.
const DIGNITY_KO: Record<string, string> = {
  domicile: '본궁',
  exaltation: '고양',
  detriment: '손상',
  fall: '추락',
}
// English saju term maps (EN locale renders the saju side in English too).
// 10개 십신은 SSOT(sibsinLabels) 에서, 일간=Self 는 이 소비처 고유 키라 spread 후 추가.
const SIBSIN_EN: Record<string, string> = {
  ...SIBSIN_EN_BASE,
  일간: 'Self',
}
// 오행 KO→EN — 공용 SSOT(constants.ELEMENT_KO_TO_EN)에서 파생(복붙 금지).
const ELEM_EN = ELEMENT_KO_TO_EN
// facts.strength 는 3분류(신강·중화·신약) — sajuFacts 가 5단계 SSOT 에서 접는다.
const STRENGTH_EN: Record<string, string> = {
  신강: 'strong',
  중화: 'balanced',
  신약: 'weak',
}
// facts.strengthLevel5 — 강약 점수 SSOT(strengthBandOf)의 5단계 라벨 그대로(점수 숫자는 싣지 않는다).
const STRENGTH5_EN: Record<string, string> = {
  극신강: 'very strong',
  신강: 'strong',
  중화: 'balanced',
  신약: 'weak',
  극신약: 'very weak',
}
// 격국 확신도 — determineGeokguk 의 판정 경로 라벨(high/medium/low). 점수가 아니다.
const GEOK_CONF_KO: Record<string, string> = { high: '상', medium: '중', low: '하' }
const YTYPE_EN: Record<string, string> = {
  조후용신: 'Climatic',
  병약용신: 'Remedial',
  억부용신: 'Balancing',
  통관용신: 'Mediating',
  전왕용신: 'Dominant',
}
const PERIOD_EN: Record<string, string> = {
  대운: 'Decade',
  세운: 'Annual',
  월운: 'Monthly',
  일진: 'Daily',
}
// 12운성(十二運星) 단계 — EN 로케일에서 한국어가 새지 않도록 영어 라벨 맵.
// getTwelveStagesForPillars(SSOT)는 표준 라벨 임관/왕지를 반환한다 — 별칭
// 건록/제왕 만 키로 두면 임관·왕지가 영어 컨텍스트에 한글로 샜다(둘 다 키로 둠).
const STAGE_EN: Record<string, string> = {
  장생: 'birth',
  목욕: 'bath',
  관대: 'coming-of-age',
  임관: 'prosperity',
  건록: 'prosperity', // 별칭(=임관)
  왕지: 'peak',
  제왕: 'peak', // 별칭(=왕지)
  쇠: 'decline',
  병: 'illness',
  사: 'death',
  묘: 'tomb',
  절: 'void',
  태: 'conception',
  양: 'nurture',
}
// 격국(格局) 영어 라벨 — 캘린더 화면과 같은 단일 표(saju/geokgukNameEn, 27종 + 미정).
// 예전 이 파일엔 특수격 전용 영어 표가 따로 있어 건록격이 화면('Geonrok (Officer stipend)')과
// 다른 이름으로 LLM 에 갔다(G13).

const WEEKDAY_KO = ['일', '월', '화', '수', '목', '금', '토']
const WEEKDAY_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

/**
 * 상담사 컨텍스트 신살 화이트리스트(KO 라벨) — 키는 엔진이 실제로 내는 신살 이름
 * (shinsal.ts ShinsalHit['kind']) 그대로여야 한다. 예전 '문창귀인'·'과숙' 키는 엔진이
 * 내지 않는 이름이라 문창이 상담사에서만 조용히 빠졌다(SDR-06). 테스트가 키 ⊆ 엔진 이름을 잠근다.
 */
export const COUNSELOR_SHINSAL_LABEL: Readonly<Record<string, string>> = {
  도화: '매력·이성',
  홍염살: '색기·끌림',
  백호: '격정·강렬',
  괴강: '카리스마·강고',
  양인: '날카로움·과격',
  귀문관: '집착·예민',
  // 현침 — 사주 화면·리포트·캘린더와 같은 엔진 hit(글자 모양 규칙, 오너 결정 18).
  // 예전엔 화이트리스트에 없어 상담사만 이 신살을 몰랐다(오너 결정 21 · A15). 라벨은
  // interpretations.json 현침 effect('예리하고 분석적이지만 말이 날카로워…')의 압축.
  현침: '예리함·날선 말',
  원진: '미묘한 반감',
  고신: '고독 기질',
  금여성: '배우자 복·기품',
  천덕귀인: '보호·덕',
  월덕귀인: '보호·덕',
  천을귀인: '귀인 보호',
  태극귀인: '숨은 길성',
  암록: '숨은 부조',
  문창: '학문·창작',
  학당귀인: '학문',
  문곡: '글재능',
  천주귀인: '의식주 안정',
  건록: '자기 기반',
  제왕: '정점·고집',
  화개: '예술·종교·고독',
  역마: '이동·변동',
  장성: '권력·리더',
  지살: '이동',
  망신: '관재·구설',
  천라지망: '걸림·답답',
  // 공망은 [합충] 에 이미 출력 → 여기선 skip
}
// EN locale: 한국어 신살명은 영어 사용자에게 의미가 없으니 이름은 칩·캘린더·Life 와 같은
// 정본 EN 이름(SHINSAL_NAME_EN — G14, 예전엔 'Dohwa'·'Munchang' 같은 음역을 따로 썼다),
// 라벨은 영어 뜻으로 — 한국어가 영어 응답에 새지 않게.
const COUNSELOR_SHINSAL_MEAN_EN: Readonly<Record<string, string>> = {
  도화: 'charm, allure',
  홍염살: 'sensual magnetism',
  백호: 'intense, fierce',
  괴강: 'charisma, force',
  양인: 'sharp, aggressive',
  귀문관: 'obsessive, sensitive',
  현침: 'keen, sharp-tongued',
  원진: 'subtle aversion',
  고신: 'solitary streak',
  금여성: 'spouse fortune, grace',
  천덕귀인: 'protection, virtue',
  월덕귀인: 'protection, virtue',
  천을귀인: 'noble protection',
  태극귀인: 'hidden fortune',
  암록: 'hidden support',
  문창: 'study, creativity',
  학당귀인: 'scholarship',
  문곡: 'writing talent',
  천주귀인: 'material stability',
  건록: 'self-foundation',
  제왕: 'peak, stubborn',
  화개: 'art, spirituality, solitude',
  역마: 'movement, change',
  장성: 'authority, leadership',
  지살: 'relocation',
  망신: 'legal/gossip trouble',
  천라지망: 'entanglement, stuck',
}
export const COUNSELOR_SHINSAL_EN: Readonly<Record<string, { name: string; mean: string }>> =
  Object.fromEntries(
    Object.entries(COUNSELOR_SHINSAL_MEAN_EN).map(([kind, mean]) => [
      kind,
      { name: shinsalNameEn(kind) ?? kind, mean },
    ])
  )

/** DAILY 창 길이 — 오늘 포함 14일(빠른 행성 정확각 창 `FAST_EXACT_DAYS` 와 같은 지평). */
export const DAILY_WINDOW_DAYS = 14

/**
 * 오늘(출생 tz 의 민용 날짜) 포함 DAILY_WINDOW_DAYS 일치 일진 간지 + 본명 년/월/일(/시)과의
 * 관계(S31). queryDate 의 서버(UTC) 날짜가 아니라 호출자가 넘긴 today({year,month,day}) 기준이라
 * 한국 새벽에도 안 어긋남. 보는 사람의 날짜가 오늘보다 앞서면(서울 출생·LA 시청) 그 날부터
 * 시작하고 '(보는 사람 오늘)' 표지를 단다 — 끝은 늘 오늘+13일. 일진은 날짜 산술(getIljinCalendar)
 * — 출생시각과 무관하므로 시간 미상이어도 싣고, 그때는 시주와의 관계만 뺀다(includeHour=false).
 * 관계는 detectLuckRelationsAll(표 조회) — 캘린더 saju-hyeongchung 추출기와 같은 표·같은 형
 * 교리. 판정어는 없다.
 */
function buildIljinWindowBlock(
  dayMaster: DayMaster,
  localToday: { year: number; month: number; day: number },
  locale: Locale,
  natal: { pillars: NatalStemBranchPillars; includeHour: boolean; voidBranches: string[] },
  viewerDay?: { year: number; month: number; day: number }
): { text: string; days: GlanceDay[] } {
  const L = (ko: string, en: string) => (locale === 'ko' ? ko : en)
  const sib = (s?: string) => (locale === 'en' ? sibEN(s) : s || '-')
  const pad = (n: number) => String(n).padStart(2, '0')
  const wdNames = locale === 'en' ? WEEKDAY_EN : WEEKDAY_KO
  const lines: string[] = []
  // 보는 사람의 오늘부터의 판정 — '한눈에'의 14일 줄(순한 날·버거운 날)이 같은 값을 다시 묶는다.
  const days: GlanceDay[] = []
  const DAY_MS = 86400000
  const todayMs = Date.UTC(localToday.year, localToday.month - 1, localToday.day)
  const viewerMs = viewerDay
    ? Date.UTC(viewerDay.year, viewerDay.month - 1, viewerDay.day)
    : todayMs
  const startMs = Math.min(todayMs, viewerMs)
  const endMs = todayMs + (DAILY_WINDOW_DAYS - 1) * DAY_MS
  // getIljinCalendar 는 해당 '월 전체'(28~31일)를 매 호출 새로 빌드한다. 윈도우가
  // 한 달 안에 있으면 같은 월을 여러 번 중복 빌드하므로 (연-월) 키로 메모이즈한다
  // (순수 함수 — 출력 불변).
  const iljinByMonth = new Map<string, ReturnType<typeof getIljinCalendar>>()
  for (let ms = startMs; ms <= endMs; ms += DAY_MS) {
    const dt = new Date(ms)
    const wy = dt.getUTCFullYear()
    const wm = dt.getUTCMonth() + 1
    const wd = dt.getUTCDate()
    const mKey = `${wy}-${wm}`
    let cal = iljinByMonth.get(mKey)
    if (!cal) {
      cal = getIljinCalendar(wy, wm, dayMaster)
      iljinByMonth.set(mKey, cal)
    }
    const found = cal.find((c) => c.day === wd)
    if (!found) continue
    const wday = wdNames[dt.getUTCDay()]
    // '오늘'·'내일' 표지는 사용자(보는 사람)의 날짜에 단다 — 행 날짜는 출생 tz 민용 날짜(한 시계)
    // 그대로지만, 사용자가 묻는 '오늘'은 자기 현지 날짜다. 예전엔 출생 tz 날짜에 '오늘'을 달고
    // 보는 사람 날짜엔 따로 표지를 달아, LA 에서 보는 서울 출생자의 '오늘'이 하루 앞 행을
    // 가리켰다(H4). 보는 사람 날짜가 출생 tz 날짜와 같으면(viewerMs = todayMs) 예전과 동일.
    const tags: string[] = []
    if (ms === viewerMs) tags.push(L('오늘', 'today'))
    else if (ms === viewerMs + DAY_MS) tags.push(L('내일', 'tomorrow'))
    const tag = tags.length ? ` (${tags.join('; ')})` : ''
    // 날짜는 늘 YYYY-MM-DD(연도 없는 MM-DD 는 모델이 해를 잘못 읽는다).
    const dateLabel = `${wy}-${pad(wm)}-${pad(wd)}`
    const rels = detectLuckRelationsAll(natal.pillars, found.heavenlyStem, found.earthlyBranch, {
      includeHour: natal.includeHour,
      voidBranches: natal.voidBranches,
    })
    const tail = formatRelationTokens(rels, locale, natal.includeHour)
    // 그날의 엔진 판정(달 줄과 같은 monthJudgment) — '가장 좋은 날'을 모델이 관계를 저울질해 고르지
    // 않게(chat10: 일주에 해가 두 개 걸린 날을 '가장 좋은 날'로 골랐다). 이유는 오늘·내일 줄에만
    // ('오늘 어때?'의 구체적인 두세 가지) — 나머지 날은 판정과 공망 꼬리만(이유는 뒤 관계에 그대로).
    const judged = judgeLuckRelations(rels, locale)
    if (ms >= viewerMs) days.push({ ymd: dateLabel, tone: judged.tone, weak: judged.voidHit })
    const verdict = formatLuckJudgment(tags.length ? judged : { ...judged, reasons: [] }, locale)
    lines.push(
      `${dateLabel} ${wday}${tag} ${found.heavenlyStem}${found.earthlyBranch} (${sib(found.sibsin?.cheon)}/${sib(found.sibsin?.ji)}) ${verdict}${tail.length ? ` · ${tail.join(' · ')}` : ''}`
    )
  }
  if (!lines.length) return { text: '', days: [] }
  // 헤더에 십성 anchor 명시 — 각 줄의 (상관/정재) 가 *본인 일간 기준* 임을
  // 분명히. 없으면 LLM 이 "그 날의 stem 의 자체 십성" 으로 오인 가능.
  // DayMaster 는 StemBranchInfo (객체) 이므로 .name 으로 한자 추출.
  const dmName = dayMaster?.name || '?'
  const pillarsKo = natal.includeHour ? '년/월/일/시' : '년/월/일'
  const pillarsEn = natal.includeHour ? 'year/month/day/hour' : 'year/month/day'
  const header = L(
    `## 일진 ${lines.length}일 (일주(십신: 본인 일간 ${dmName} 기준) [엔진 판정] · 원국 ${pillarsKo} 관계)`,
    `## DAILY (${lines.length} days · day pillar (ten-gods rel. to day master ${dmName}) [engine verdict] · relations to natal ${pillarsEn})`
  )
  return { text: `${header}\n${lines.join('\n')}`, days }
}
// branch romanization (pinyin) for English 刑/punishment labels
const BRANCH_PY: Record<string, string> = {
  子: 'Zi',
  丑: 'Chou',
  寅: 'Yin',
  卯: 'Mao',
  辰: 'Chen',
  巳: 'Si',
  午: 'Wu',
  未: 'Wei',
  申: 'Shen',
  酉: 'You',
  戌: 'Xu',
  亥: 'Hai',
}
const RELKIND_EN: Record<string, string> = {
  천간합: 'Stem combine',
  천간충: 'Stem clash',
  지지육합: 'Branch union',
  지지삼합: 'Branch trine',
  지지방합: 'Branch dir.combine',
  지지충: 'Branch clash',
  지지형: 'Branch punishment',
  지지파: 'Branch break',
  지지해: 'Branch harm',
  원진: 'Resentment',
  반합: 'Branch half-trine',
  공망: 'Void',
}
const sibEN = (s?: string | null) => (s ? (SIBSIN_EN[s] ?? s) : '-')
const pkA = (n: string, l: Locale) => (l === 'ko' ? (PLANET_KO_A[n] ?? n) : n)

// facts.pillars 의 평탄 형태(stem/branch + element) → toSajuPillarsLike 의 raw
// 형식으로 변환. SajuFacts SSOT 라 element 도 facts 가 제공.
function factPillarToShinsalInput(p: {
  stem: string
  stemElement: string
  branch: string
  branchElement: string
}) {
  return {
    heavenlyStem: { name: p.stem, element: p.stemElement as never },
    earthlyBranch: { name: p.branch, element: p.branchElement as never },
  }
}

const ELEM: Record<string, string> = { 목: '木', 화: '火', 토: '土', 금: '金', 수: '水' }
// 오행 생극表(GEN/CTRL)·지지 정기表(BRANCH_MAINQI)·인라인 sibsinOf 는 모두
// SSOT(core/sibsin.getSibseong + constants.FIVE_ELEMENT_RELATIONS + BRANCH_MAIN_QI)
// 로 위임. STEM_INFO 의 {el, yang} 만 getSibseong 의 {element, yin_yang} 형태로 어댑트.
// astro aspect — 기호 대신 한국어 뜻 직접 노출 (깨진 □ 박스 + LLM 디코드
// 오역 방지; 궁합 포매터와 동일 정책).
const ASP_SYM: Record<string, string> = {
  conjunction: '[결합]',
  sextile: '[협력]',
  square: '[긴장]',
  trine: '[조화]',
  opposition: '[대립]',
}
// EN locale 은 영어 관계어로 — 한국어 라벨이 영어 응답에 새지 않게.
const ASP_EN: Record<string, string> = {
  conjunction: '[conjunction]',
  sextile: '[sextile]',
  square: '[square]',
  trine: '[trine]',
  opposition: '[opposition]',
}
// 형(刑) 판정은 @/lib/saju/hyeong 의 isHyeong 단일 소스를 쓴다 — 본명 합충
// 블록(엔진 relations 가 isHyeong 으로 판정)과 타이밍 교차 블록이 같은 교리를 공유한다.
// (이전엔 이 파일에 HYEONG_PAIR_TRIO/SELF_HYEONG/hyeongPair 가 복붙돼 있어
//  compat sajuSynastryFormatter 의 동일 복사본과 드리프트할 위험이 있었음.)
// 천간합 → 合 element (hangul)
const STEM_HAP_EL: Record<string, string> = {}
for (const [a, b, el] of [
  ['甲', '己', '토'],
  ['乙', '庚', '금'],
  ['丙', '辛', '수'],
  ['丁', '壬', '목'],
  ['戊', '癸', '화'],
])
  STEM_HAP_EL[[a, b].sort().join('')] = el
export interface DestinyBirth {
  birthDate: string
  birthTime: string
  gender: 'male' | 'female'
  timezone?: string
  latitude?: number
  longitude?: number
  birthTimeUnknown?: boolean
  birthCityUnknown?: boolean
}

/**
 * 상담사 본명 계산의 출생 타임존 — 사주·점성 섹션이 같은 resolver 를 거쳐 같은 존을 쓴다.
 * 출생지 미상이면 좌표는 출생지가 아니라 폴백이라 tz 조회에 쓰지 않는다.
 */
function birthTimezoneOf(birth: DestinyBirth): string {
  return resolveBirthTimezone(
    {
      timezone: birth.timezone,
      latitude: birth.birthCityUnknown ? undefined : birth.latitude,
      longitude: birth.birthCityUnknown ? undefined : birth.longitude,
    },
    { context: 'counselorContext' }
  )
}

/**
 * 상담사 '오늘'의 기준 순간 — 그 현지 날짜의 정오를 출생 타임존 벽시계로 읽은 순간
 * (재감사 G3 · TP-5 · CNS-1). 캘린더 셀이 트랜짓을 재는 순간(isoToJD(`${날짜}T12:00:00`,
 * 출생 tz) — 같은 resolver)과 같고, 출생 tz 로 읽으면 그 날짜다. 그래서 대운(만 나이 —
 * 출생 tz 민용 생일)·프로펙션·솔라 리턴 연도·트랜짓이 모두 캘린더의 그 날짜 셀과 같은 날을
 * 본다. 예전엔 'UTC 정오'를 썼는데, UTC+12..+14 에선 그게 이미 다음 현지 날(오클랜드 00–01시,
 * 키리티마티 02시)이라 대운이 생일 하루 전에 바뀌고 트랜짓은 내일 하늘이었다.
 */
export function counselorDayAnchor(day: CivilDay, timeZone: string): Date {
  return resolveBirthInstant(
    { year: day.year, month: day.month, day: day.day, hour: 12, minute: 0 },
    timeZone
  ).utc
}

function buildInstructions(
  locale: Locale,
  sources: DestinySources,
  dayMasterName?: string,
  // 출생시각 미상이면 본명 달 줄·달 각에 '~'(그날 중 변동) 표지가 붙는다(R2) — 그때만 범례에 싣는다.
  moonVaries = false
): string {
  // 데이터 옆에 둬야 의미가 있는 *legend / anchor* 만 둠. 행동 규칙
  // (jargon ban, tone, fuse rule, safety) 은 SYSTEM_PROMPT 에서 이미 다루므로
  // 여기 중복 X — cached prefix 크기/모순 줄이기.
  // 선택 안 된 시스템의 범례 줄은 빼서 cached prefix 에 죽은(참조 대상 없는)
  // 라벨이 남지 않게 한다.
  if (locale === 'en') {
    const lines = ['## LEGEND']
    if (sources.astro) {
      // 데이터에 실제로 찍히는 표지만 — 관계는 [square] 같은 단어로 나가고 글리프(☌⚹□△☍)는
      // 어디에도 안 나온다. 위계는 판정어(강/약) 없이 용어 이름만(LEG).
      lines.push(
        `- astro symbols: R retrograde / (t) current transit / P-Sun, P-Moon = secondary progression / [domicile]/[exaltation]/[detriment]/[fall] = essential dignity${moonVaries ? ' / ~ = varies over the birth day (time unknown; its orbs and exact dates use the noon value)' : ''}`,
        '- transits: "exact D" / "station D" / "leaves orb D" = the day it happens (orb 3°); fast/slow exacts = every other exact transit-to-natal aspect in the window.',
        "- heavy runs: a slow planet's weight starts where its run starts and lifts where it ends, not where one contact peaks or leaves orb; each contact reads like a transit row ([square] Venus = pressing on their Venus; on the partnership point = on it, not across from it), and the date after it is when it is first exact (its peak)."
      )
    }
    // 날짜 규칙 — 기간은 포함 끝 없이 'from' · 'next … from'.
    lines.push(
      '- dates: all YYYY-MM-DD; a period runs from its "from" date until the "next … from" date.'
    )

    // 나이·십성·판정 범례 — 데이터의 실제 라벨(## TIMING 의 daeun: 줄)을 가리킨다. 예전의 예시 대운
    // ('31~40 甲戌' 같은)은 실제 차트와 부딪혀 지웠다(대운 줄을 직접 읽는다).
    lines.push(
      sources.saju
        ? "- age: [Age today] is the current age; the start~end ages on the daeun: line are each ten-year cycle's range, not the current age. All ages are international age."
        : '- age: [Age today] is the current age; profection age is international age.'
    )
    if (sources.saju) {
      // 영역 줄의 꼬리(버거운 달·도움 없음·하늘) — 4차(r5): 버거운 달의 약한 온기를 '따뜻한 창'으로,
      // 사주 달만 보고 '두 체계가 같다'고 읽었다.
      const sky = sources.astro
        ? "; sky = the slow planets' heavy runs on it (that part's own from~through, each contact's peak after it), to set beside the saju; an act month's sky tail names the ones over it"
        : ''
      lines.push(
        `- ten gods: each (X/Y) after a pillar in ## TIMING, ## MONTHS AHEAD and the daily rows is the stem/branch ten god relative to the day master ${dayMasterName ?? '?'}. They say what a period is about; its verdict says how it goes.`,
        `- [supportive/mixed/pressing/steady: reasons] = the engine's verdict on that ten-year cycle, year, month or day from its relations to the birth chart (a clash or break on the day pillar makes it pressing); use it instead of re-weighing the raw relations after it. ## AT A GLANCE regroups the same verdicts: years, runs of months, hard stretches (one stretch from its first date to its last, through the easier month inside it; a hard time eases where its stretch ends, not where one month or signal lets up), each part of life (now = the current month; warmth in a pressing month is still a pressing month; no help = no month helps it; act = the months to do something about it: warmth, not a pressing month, no friction from the year${sky}), partner signs (someone comes into view; not a time to act by itself), the next 14 days (with the month they fall in).`
      )
    }
    return lines.join('\n')
  }
  const lines = ['## 데이터 범례']
  if (sources.astro) {
    lines.push(
      `- 점성 기호: 관계어는 [결합]/[협력]/[긴장]/[조화]/[대립] 그대로 / R 역행 / (t) 현재 트랜짓 / 진행 태양·진행 달 = 2차 진행 / [본궁]/[고양]/[손상]/[추락] = 본질적 위계${moonVaries ? ' / ~ = 출생일 중 변동(시간 미상; 그 점의 오브·정확 날짜는 정오 값 기준)' : ''}`,
      '- 트랜짓: "정확 D" / "정지 D" / "D 오브 이탈" = 그 일이 일어나는 날(오브 3°); 빠른/느린 행성 정확각 = 창 안의 나머지 트랜짓-본명 정확각 전부.',
      '- 무거운 구간: 느린 행성의 무게는 그 구간이 시작할 때 오고 끝날 때 걷힌다. 접촉 하나가 정점이거나 오브를 벗어나는 날이 아니다; 접촉은 트랜짓 줄처럼 읽는다([긴장] 금성 = 금성을 누름; 짝의 자리 위 = 그 자리 위, 맞은편이 아님), 그 뒤 날짜는 그 접촉이 처음 정확해지는 날(정점).'
    )
  }
  lines.push('- 날짜: 모두 YYYY-MM-DD; 기간은 "부터" 날짜에서 "다음 … 부터" 날짜 전까지.')

  lines.push(
    sources.saju
      ? '- 나이: [오늘 기준 만나이]가 현재 나이. 대운: 줄의 시작~끝 나이는 그 10년 운의 범위지 현재 나이가 아니다. 모든 나이는 만 나이.'
      : '- 나이: [오늘 기준 만나이]가 현재 나이. 프로펙션 나이도 만 나이.'
  )
  if (sources.saju) {
    const sky = sources.astro
      ? '; 하늘 = 그 영역에 걸린 느린 행성의 무거운 구간(그 영역의 시작~끝, 접촉 뒤 날짜는 정점), 사주 옆에 나란히 본다; 움직일 때의 하늘 꼬리는 그 달 위에 걸린 행성'
      : ''
    lines.push(
      `- 십성: ## 타이밍·## 향후 월운·일진 줄에서 간지 뒤 (X/Y)는 일간 ${dayMasterName ?? '?'} 기준 천간/지지 십성. 십성은 그 시기가 무엇에 관한지, 판정은 그 시기가 어떻게 흘러가는지를 말한다.`,
      `- [순함/섞임/버거움/잔잔함: 이유] = 그 대운·해·달·날이 원국과 맺는 관계로 엔진이 내린 판정(일주에 충·파가 걸리면 버거움). 뒤의 날것 관계를 다시 저울질하지 말고 이 판정을 쓴다. ## 한눈에는 같은 판정을 해·달 구간·힘든 구간(사이에 낀 덜 버거운 달까지 첫 날짜부터 끝 날짜까지 한 구간; 힘든 때는 그 구간이 끝날 때 풀린다 — 한 달이나 신호 하나가 물러나는 날이 아니다)·삶의 영역(지금 = 지금 달; 버거운 달의 온기도 버거운 달이다; 도움 없음 = 그 영역을 돕는 달이 없음; 움직일 때 = 그 영역에 무언가 해 볼 달: 온기, 버거운 달 아님, 해의 마찰 없음${sky})·배우자 별(짝이 눈에 들어옴; 그것만으로 움직일 때는 아님)·앞으로 14일(그 날들이 든 달과 함께)로 다시 묶은 것.`
    )
  }
  return lines.join('\n')
}

/**
 * Counselor destiny context, split into two halves so the caller can route
 * each into a different Anthropic prompt block:
 *
 *   - `stable`: birth-data header + ## 사주(natal) + ## 점성(natal) +
 *     instruction rules. No "today" date, no current age, no transits,
 *     no iljin window. Bytes are identical for the same user from now
 *     until they edit their birth profile — ideal cached prefix.
 *
 *   - `daily`: ## 타이밍 (대운/세운/트랜짓/프로펙션) + ## 일진 window +
 *     "today" anchor. Rotates daily (and sub-daily for transits), so it
 *     goes into the volatile userPrompt prefix.
 *
 * Caller is responsible for placing them: stable → cachedUserContext,
 * daily → userPrompt prefix.
 */
export interface DestinyContextSplit {
  stable: string
  daily: string
  /**
   * 요청된 소스 중 하나가 실패해 결과가 degraded(예: astro 를 요청했는데 천체력
   * 계산이 throw 해 사주만 남음)임을 알린다. 캐시 레이어가 이걸 보고 30일 정본
   * 대신 짧은 네거티브 TTL 로만 저장해, 부분 실패가 한 달간 고착되지 않게 한다.
   */
  degraded?: boolean
}

export async function buildDestinyContext(
  birth: DestinyBirth,
  // '오늘'(출생 tz 의 민용 날짜 — 시계 하나)을 실은 Date — *UTC 필드(연·월·일)만* 읽고 시각은
  // 버린다. ensureCounselorContext 가 출생 tz 의 오늘로 Date.UTC(y, m-1, d, 12) 를 만들어
  // 넘긴다. 순간이 필요한 계산(대운·프로펙션·트랜짓·리턴)은 아래 dayAnchor 를 쓴다.
  todayCarrier: Date,
  locale: Locale = 'ko',
  // 보는 사람의 tz — "오늘"은 todayCarrier 에서 직접 뽑으므로(아래 localNow) '오늘 하늘' 줄의
  // 달 위상 날짜·시각(달력과 같은 보는 사람의 하루)에만 쓴다.
  displayTz?: string,
  // 이번 답변에 넣을 데이터 소스(사주만/점성만/둘 다). 선택 안 된 시스템은
  // 통째로 빠진다 — astro 는 무거운 천체력 계산까지 스킵해 토큰·지연 절약.
  sources: DestinySources = ALL_SOURCES,
  // 보는 사람의 날짜가 출생 tz 의 오늘과 다를 때만(예: 서울 출생·LA 시청) — 머리줄에 그 날짜를
  // 병기하고 DAILY 가 그 날부터 시작한다. 계산(스냅샷·월운·정확각 창)은 늘 출생 tz 의 오늘.
  viewer?: { tz: string; day: CivilDay }
): Promise<DestinyContextSplit> {
  const L = (ko: string, en: string) => (locale === 'ko' ? ko : en)
  // "오늘" = todayCarrier 의 UTC 필드 = 출생 tz 의 민용 날짜(시계 하나 — 모든 행의 날짜 기준과
  // 같다). 서버-로컬 필드(getFullYear…)는 서버 TZ 에 따라 하루 밀리므로 getUTC* 로.
  const localNow: CivilDay = {
    year: todayCarrier.getUTCFullYear(),
    month: todayCarrier.getUTCMonth() + 1,
    day: todayCarrier.getUTCDate(),
  }
  // 출생 타임존 resolver(명시 tz → 출생 좌표의 tz → 사주 기준 존) — 캘린더 셀과 같은 존
  // (loadTierData 도 같은 resolver). 예전엔 tz 가 없으면 좌표가 뉴욕이어도 서울 존이었다.
  const tz = birthTimezoneOf(birth)
  // 그 날짜의 기준 순간 = 출생 tz 의 그날 정오(캘린더 셀의 트랜짓 표본 순간과 같다).
  // 대운·만 나이·프로펙션·트랜짓·리턴이 모두 이 순간 하나를 읽는다 — 예전의 'UTC 정오'는
  // UTC+12..+14 에서 이미 다음 현지 날이었다(재감사 TP-5 · CNS-1).
  const dayAnchor = counselorDayAnchor(localNow, tz)
  // 사주 미선택이면 아예 빌드하지 않는다(원국·타이밍·일진 전부 스킵).
  const saju = sources.saju
    ? buildSajuSection(birth, locale, localNow, dayAnchor, tz, viewer?.day)
    : null

  // birth identity header 는 [Meta] 와 중복이라 제거 (route.ts 에서 [Meta]
  // 가 birthDate/birthTime/gender/location/tz/flags 단일 source 로 출력).
  // 좌표 미상 → 출생 타임존 기준점(Asia/Seoul = 서울 기본값, OD-2). 사주 쪽은 경도
  // 미상을 같은 존 기준 경도로 풀어(solarTimeCorrectionMinutes) 두 계산이 같은 위치다.
  const lat = birth.latitude ?? defaultLatitudeFor(tz)
  const lon = birth.longitude ?? defaultLongitudeFor(tz)
  const pad = (n: number) => String(n).padStart(2, '0')
  const today = `${localNow.year}-${pad(localNow.month)}-${pad(localNow.day)}`

  let astroNatal = '' // ## 점성 (static natal chart)
  // 영역별 느린 행성 무거운 구간 — 둘 다 모드에서 '한눈에' 영역 줄에 붙인다(4차 r5: 사주 달만 보고
  // '두 체계가 같다'고 했다; 같은 영역의 하늘을 같은 줄에 둔다).
  let skyAreas: Partial<Record<GlanceArea, readonly GlanceSky[]>> | undefined
  let astroTiming = '' // moves under ## 타이밍 (transits/eclipses/SR/progression/profection)
  // astro 를 요청했는데 아래 계산이 throw 하면 degraded=true — 캐시 레이어가
  // 30일 대신 짧은 TTL 로만 저장하게 신호한다.
  let astroDegraded = false
  // 점성 미선택이면 천체력 계산(무거움) 자체를 스킵.
  if (sources.astro)
    try {
      const [Y, M, D] = birth.birthDate.split('-').map(Number)
      // 본명 차트(collectAstroFacts)와 동일한 SSOT 파서 사용 — split(':') 로
      // 직접 파싱하면 '01:45 PM' 이 13:45 가 아닌 01:45 로 떨어져, 본명은 PM
      // 보정되는데 SR/LR/2차진행(natalInput 소비)만 12시간 어긋났다.
      // 시간 미상(birthTimeUnknown 또는 빈 값)은 정오 앵커(SSOT) — 남은 시각 문자열이 아니라
      // 앵커로 SR·진행 입력을 만든다(본명 차트 collectAstroFacts 와 같은 규칙, G8). 정상 경로는
      // 캐시 레이어(counselorContextCache)가 이미 앵커를 넣어 준다.
      const { h, m: mi } = parseHourMinute(astroAnchorTime(birth.birthTime, birth.birthTimeUnknown))
      // ── 재료 준비실 ──
      // 옛 코드는 raw 호출(calculateNatalChart/findNatalAspects/dignityOf/
      // calculateProfection) + 어스펙트 분류 + 포매팅을 한 try 블록에서 다 했음.
      // 2026-06-06 분리:
      //   - collectAstroFacts → 순수 데이터 객체 (planets/aspects/profection)
      //   - 아래 코드는 그 facts 를 텍스트로 포매팅
      const aFacts = await collectAstroFacts(
        {
          birthDate: birth.birthDate,
          birthTime: birth.birthTime,
          latitude: lat,
          longitude: lon,
          timezone: tz,
          birthTimeUnknown: birth.birthTimeUnknown,
          birthCityUnknown: birth.birthCityUnknown,
        },
        dayAnchor
      )
      if (!aFacts) throw new Error('astro facts unavailable')

      // chart / natal raw 는 facts 의 escape hatch 에서 받음 — 별도 raw 재호출 없음.
      // 출생 순간(meta)을 실은 차트 — 그래야 카이런·릴리스·행운점·버텍스(추가점)가 계산된다(B1).
      // collectAstroFacts 자체는 바꾸지 않는다(리포트·캘린더가 같은 facts 를 쓴다) — 여기서만.
      const chart = toChart(aFacts._natalRaw, { withMeta: true })
      const sgn = (s: string) => (locale === 'ko' ? (SIGN_KO_A[s] ?? s).replace(/자리$/, '') : s)
      const pl = (n: string) =>
        n === 'Ascendant'
          ? locale === 'ko'
            ? '상승점'
            : 'ASC'
          : n === 'MC'
            ? locale === 'ko'
              ? '중천점'
              : 'MC'
            : pkA(n, locale)

      const placeUnreliable = aFacts.natal.placeUnreliable
      // 출생시각 미상 — 달은 하루 ~13° 움직여 정오 앵커 한 값으로는 사인도 틀릴 수 있다(R2).
      // 달 줄은 그날 00:00–23:59 범위 + 정오 값으로, 달이 낀 본명 각에는 '~'(그날 중 변동)를 단다.
      const moonRange = birth.birthTimeUnknown
        ? moonRangeOverBirthDay({
            year: Y,
            month: M,
            date: D,
            latitude: lat,
            longitude: lon,
            timeZone: tz,
          })
        : null
      const posLines: string[] = []
      for (const p of aFacts.natal.planets) {
        // ko 면 dignity 도 한국어로 (모델이 영어 enum 을 못 보게). EN 은 raw 유지.
        const dgTag =
          p.dignity !== 'peregrine'
            ? ` [${locale === 'ko' ? (DIGNITY_KO[p.dignity] ?? p.dignity) : p.dignity}]`
            : ''
        const houseTag = placeUnreliable ? '' : ` H${p.house}`
        if (p.name === 'Moon' && moonRange) {
          const a = formatMoonPoint(moonRange.start, sgn(moonRange.start.sign))
          const b = formatMoonPoint(moonRange.end, sgn(moonRange.end.sign))
          const n = formatMoonPoint(moonRange.noon, sgn(moonRange.noon.sign))
          // 사인이 하루 안에 바뀌면 위계도 바뀌므로 그때는 위계 태그를 싣지 않는다.
          const dg = moonRange.start.sign === moonRange.end.sign ? dgTag : ''
          // 사인을 넘는 날은 더 오래 머문 사인과 하루 중 비율(O1).
          const maj = moonDayMajority(moonRange)
          const majKo = maj ? `; 하루의 ~${maj.pct}% ${sgn(maj.sign)}` : ''
          const majEn = maj ? `; ~${maj.pct}% of the day in ${sgn(maj.sign)}` : ''
          posLines.push(
            L(
              `  ${pl(p.name)}~ ${a}–${b} (출생일 범위, 정오 ${n}${majKo})${dg}`,
              `  ${pl(p.name)}~ ${a}–${b} over the birth day (noon ${n}${majEn})${dg}`
            )
          )
          continue
        }
        // 시간 미상이고 그날 사인을 넘은 행성 — 정오 사인·위계 대신 두 사인과 넘은 시각.
        const sc = aFacts.natal.signChanges?.[p.name]
        if (sc) {
          posLines.push(
            L(
              `  ${pl(p.name)}~ ${sgn(sc.from)} 또는 ${sgn(sc.to)} (출생일 ${sc.at}쯤 ${sgn(sc.to)}로 넘어감; 출생시각에 달림)${p.retrograde ? ' R' : ''}`,
              `  ${pl(p.name)}~ ${sgn(sc.from)} or ${sgn(sc.to)} (entered ${sgn(sc.to)} about ${sc.at} on the birth day; depends on the birth time)${p.retrograde ? ' R' : ''}`
            )
          )
          continue
        }
        posLines.push(
          `  ${pl(p.name)} ${sgn(p.sign)}${houseTag}${p.retrograde ? ' R' : ''}${dgTag}`
        )
      }
      if (!placeUnreliable && aFacts.natal.ascendant && aFacts.natal.mc) {
        posLines.push(
          `  ${pl('Ascendant')} ${sgn(aFacts.natal.ascendant.sign)}`,
          `  ${pl('MC')} ${sgn(aFacts.natal.mc.sign)}`
        )
      }

      // 본명 추가점(B1) — 카이런·릴리스·행운점·버텍스 + 남교점. 행운점·버텍스와 모든 하우스는
      // 출생 시각·장소에서 나오므로 placeUnreliable 이면 뺀다(카이런·릴리스·남교점 사인은 남김).
      // 같은 값이 트랜짓 대상(counselorTiming)으로도 들어간다.
      const extraPoints: PlanetBase[] = []
      const jdUT = chart.meta?.jdUT
      if (jdUT != null) {
        try {
          const ex = extendChartWithExtraPoints(chart, jdUT, lat, lon)
          const pairs: Array<[string, ExtraPoint | undefined]> = [
            ['Chiron', ex.chiron],
            ['Lilith', ex.lilith],
            ['PartOfFortune', ex.partOfFortune],
            ['Vertex', ex.vertex],
          ]
          for (const [name, ep] of pairs) {
            if (!ep) continue
            extraPoints.push({
              name,
              longitude: ep.longitude,
              sign: ep.sign,
              degree: ep.degree,
              minute: ep.minute,
              formatted: ep.formatted,
              house: ep.house,
              retrograde: false,
            })
          }
        } catch (err) {
          logger.warn('[buildDestinyContext] natal extra points unavailable', {
            err: err instanceof Error ? err.message : String(err),
          })
        }
      }
      // 시간 미상이고 그날 사인을 넘은 점(카이런·릴리스·교점)도 행성 줄처럼 두 사인.
      const changes = aFacts.natal.signChanges
      const pointSign = (sign: string, c?: NatalSignChange) =>
        c
          ? L(
              `${sgn(c.from)} 또는 ${sgn(c.to)} (출생일 ${c.at}쯤 넘어감)`,
              `${sgn(c.from)} or ${sgn(c.to)} (changed about ${c.at} on the birth day)`
            )
          : sgn(sign)
      const pointItems = extraPoints
        .filter((p) => !(placeUnreliable && isPlaceDependentPoint(p.name)))
        .map(
          (p) =>
            `${POINT_NAME[p.name]?.[locale === 'ko' ? 0 : 1] ?? p.name} ${pointSign(p.sign, changes?.[p.name])}${!placeUnreliable && p.house > 0 ? ` H${p.house}` : ''}`
        )
      const northNode = chart.planets.find((p) => p.name === 'True Node')
      if (northNode) {
        const c = changes?.['True Node']
        pointItems.push(
          `${L('남교점', 'South Node')} ${pointSign(formatLongitude(northNode.longitude + 180).sign, c && oppositeSignChange(c))}`
        )
      }
      if (pointItems.length) posLines.push(`  ${L('포인트', 'points')}: ${pointItems.join(' · ')}`)

      const aspMap = locale === 'en' ? ASP_EN : ASP_SYM
      // 시간 미상이면 출생일 하루 동안 크게 움직이는 점(달, 그리고 하루 ≥0.5° 인 태양·수성·금성·
      // 화성 등)이 낀 각의 orb 는 정오 기준 근사 — 그 점 이름 앞에 '~'(R2, 범례에 뜻). 트랜짓
      // 줄·일·월식 접촉과 같은 표지·같은 기준(variesOverBirthDay).
      const natalSpeed = new Map(chart.planets.map((p) => [p.name, p.speed]))
      const vary = (n: string) =>
        birth.birthTimeUnknown && variesOverBirthDay(n, natalSpeed.get(n)) ? '~' : ''
      const fmtAsp = (a: { from: string; to: string; type: string; orb: number }) =>
        `  ${vary(a.from)}${pl(a.from)} ${aspMap[a.type] ?? a.type} ${vary(a.to)}${pl(a.to)} ${a.orb.toFixed(1)}°`
      const strong = aFacts.aspects.strong.map(fmtAsp)
      const mid = aFacts.aspects.mid.map(fmtAsp)

      // current (eclipses / solar return / progression) via astroSlim v2. 트랜짓은
      // counselorTiming 이 캘린더 추출기의 오브 창·접근/분리·정지와 함께 만든다(A13) — 그래서
      // formatAstroSelf 의 트랜짓 블록은 끈다. ZR(A08)·생애주기(A21)도 거기서.
      const timingPromise = buildCounselorAstroTiming({
        birthDate: birth.birthDate,
        birthTime: birth.birthTime,
        gender: birth.gender,
        birthTimeUnknown: birth.birthTimeUnknown,
        birthCityUnknown: birth.birthCityUnknown,
        latitude: lat,
        longitude: lon,
        timeZone: tz,
        today,
        // 보는 사람 날짜(다를 때만) — 달 줄의 '(오늘)' 표지를 그 날짜 기준으로 맞춘다(H4 후속).
        viewerToday: viewer
          ? `${viewer.day.year}-${pad(viewer.day.month)}-${pad(viewer.day.day)}`
          : undefined,
        viewerTimeZone: displayTz,
        dayAnchor,
        chart,
        extraPoints,
        placeUnreliable,
        locale,
      })
      const block = await formatAstroSelf({
        chart,
        latitude: lat,
        longitude: lon,
        timeZone: tz,
        // 트랜짓·식·리턴·진행 = 그 날짜의 출생 tz 정오(캘린더 셀과 같은 하늘).
        now: dayAnchor,
        natalInput: {
          year: Y,
          month: M,
          date: D,
          hour: h,
          minute: mi,
          latitude: lat,
          longitude: lon,
          timeZone: tz,
        },
        // ASC/MC/하우스는 정확한 출생시각 *과* 출생지 둘 다 필요 → 둘 중 하나라도
        // 미상이면 각을 건너뛴다. 이전엔 birthCityUnknown 만 봤어서, 출생지는
        // 알고 시간만 모르는 경우 midnight 폴백 ASC 기반 하우스/각이 새어나갔다.
        skipAngles: placeUnreliable,
        // 시각 미상이면 SR 순간 자체가 시각 의존이라 SR 줄을 내지 않는다(도시만 미상이면 날짜만 — B3).
        birthTimeUnknown: birth.birthTimeUnknown,
        // slimAstroSelf 가 Lunar Return 블록을 버리므로 계산 자체를 끈다(헛된
        // calculateLunarReturn ephemeris 호출 제거 — 출력 동일).
        includeLunarReturn: false,
        includeTransits: false,
      })
      const cur = slimAstroSelf(block, { locale }).trim()
      const astroDated = await timingPromise
      if (sources.saju) skyAreas = astroDated.skyAreas

      // Profection — facts.profection 에서 raw 값 받아 포매팅만. whole-sign 이라 ASC 사인에서
      // 세므로 placeUnreliable 이면 astroFacts 가 활성 하우스·연주를 null 로 비운다(OD-5) —
      // 그때는 프로펙션 줄 자체를 내지 않는다(formatAstroSelf 의 skipAngles 와 같은 규칙).
      // 지금 해(만 나이)와 다음 해(D2) — 바뀌는 날은 출생 tz 민용 생일(평년 2/29 생은 3/1).
      const prof = aFacts.profection
      let profLine = ''
      if (prof && prof.activatedHouse !== null && !placeUnreliable) {
        const bdays = lastAndNextCivilBirthday(birth.birthDate, today)
        const lordAt = (lord: string) => {
          const lp = chart.planets.find((p) => p.name === lord)
          if (!lp?.sign) return ''
          return ` (${sgn(lp.sign)}${lp.house ? ` H${lp.house}` : ''})`
        }
        const yearPart = (
          r: { age: number; activatedHouse: number; activatedSign: string; lordOfYear: string },
          withTheme: boolean
        ) => {
          const h = r.activatedHouse
          const th = withTheme ? L(` (${HOUSE_THEME_KO[h]})`, ` (${HOUSE_THEME_EN[h]})`) : ''
          return L(
            `만 ${r.age}세 H${h} ${sgn(r.activatedSign)}${th}, 연주 ${pkA(r.lordOfYear, 'ko')}${lordAt(r.lordOfYear)}`,
            `age ${r.age} H${h} ${sgn(r.activatedSign)}${th}, lord ${r.lordOfYear}${lordAt(r.lordOfYear)}`
          )
        }
        const curP = calculateProfection(chart, prof.age)
        const nextP = calculateProfection(chart, prof.age + 1)
        profLine = L(
          `프로펙션: ${yearPart(curP, true)} ${bdays.last}부터 · 다음 ${yearPart(nextP, false)} ${bdays.next}부터`,
          `Profection: ${yearPart(curP, true)} from ${bdays.last} · next ${yearPart(nextP, false)} from ${bdays.next}`
        )
      }

      astroNatal = [
        L('## 점성', '## ASTRO'),
        '',
        L('행성 (사인·하우스·디그니티):', 'planets (sign·house·dignity):'),
        ...posLines,
        '',
        // orb 구간 이름만(tight/wide) — '강한/중간' 같은 판정어 없이(V1).
        ...(strong.length ? [L('본명 근접각 (0-2°):', 'natal tight (0-2°):'), ...strong] : []),
        ...(mid.length ? [L('본명 넓은각 (2-5°):', 'natal wide (2-5°):'), ...mid] : []),
      ].join('\n')
      astroTiming = [
        astroDated.today ?? '',
        ...astroDated.transits,
        ...astroDated.fastExacts,
        ...astroDated.slowExacts,
        ...astroDated.heavyRuns,
        ...astroDated.moonArc,
        astroDated.stations ?? '',
        cur,
        profLine,
        astroDated.zr ?? '',
        astroDated.lifecycle ?? '',
      ]
        .filter(Boolean)
        .join('\n')
    } catch (err) {
      // 점성 실패 시 silent fallback 이면 운영에서 사용자가 "사주만" 답변을
      // 받아도 아무도 모름. 최소한 warn 으로 남겨 모니터링 가능하게.
      // (console.* 금지 — CLAUDE.md 컨벤션에 맞춰 @/lib/logger 사용.)
      logger.warn('[buildDestinyContext] astro section build failed', {
        err: err instanceof Error ? err.message : String(err),
      })
      astroDegraded = true
    }

  // === STABLE (cached prefix) ===
  // 출생 메타 + 본명 사주 + 본명 점성 + 규칙. 사용자가 birth profile 을
  // 바꾸지 않는 한 동일한 바이트 → Anthropic prompt cache 가 평생 hit.
  const stable =
    [
      saju?.natal,
      astroNatal,
      buildInstructions(
        locale,
        sources,
        saju?.dayMasterName,
        !!sources.astro && !!astroNatal && !!birth.birthTimeUnknown
      ),
    ]
      .filter(Boolean)
      .join('\n\n')
      .trim() + '\n'

  // === DAILY (userPrompt prefix, 휘발성) ===
  // ## 타이밍(대운/세운/트랜짓/프로펙션) + ## 일진 윈도우 + today 앵커.
  // 매일(또는 트랜짓 정밀도에 따라 sub-daily) 변하므로 cached prefix 에
  // 두면 안 됨. 매 턴 새로 만들어 userPrompt 앞에 붙인다.
  const timingBody = [saju?.timing, astroTiming].filter(Boolean).join('\n')
  // 타이밍 헤더에 날짜 반복 X — 바로 위 `# 오늘: YYYY-MM-DD` 가 이미 동일
  // 날짜 anchor 제공. 두 곳에 똑같이 출력하면 dup.
  const timing = timingBody ? `${L('## 타이밍', '## TIMING')}\n\n${timingBody}` : ''
  // 오늘 + 날짜 규칙 — 모든 날짜는 YYYY-MM-DD, 순간(절입·정확·정지·식·리턴·ZR 경계)은 출생 tz 의
  // 민용 날짜(R1·R3). 보는 사람의 날짜가 다르면 그 날짜와 tz 를 병기한다(시계는 여전히 하나).
  const viewerYmd = viewer
    ? `${viewer.day.year}-${pad(viewer.day.month)}-${pad(viewer.day.day)}`
    : ''
  const viewerClause =
    viewerYmd && viewerYmd !== today
      ? L(
          ` · 보는 사람 현지 날짜: ${viewerYmd} (${viewer!.tz})`,
          ` · viewer's local date: ${viewerYmd} (${viewer!.tz})`
        )
      : ''
  // 12월 하순엔 질문의 '올해'가 대개 다가오는 해다(A/B: 12월 질문을 끝나 가는 해로 읽었다) —
  // 날짜만으로 정해지는 사실이라 엔진이 적어 둔다.
  const anchorDay = viewerYmd || today
  const lateDecember = anchorDay.slice(5, 7) === '12' && Number(anchorDay.slice(8, 10)) >= 15
  const aheadYear = Number(anchorDay.slice(0, 4)) + 1
  const yearAheadClause = lateDecember
    ? L(
        ` · 12월 하순 — 질문의 '올해'는 대개 ${aheadYear}년`,
        ` · late December: "this year" in a question usually means ${aheadYear}`
      )
    : ''
  const dailyAnchor = L(
    `# 오늘: ${today} (날짜 기준: ${tz})${viewerClause}${yearAheadClause}`,
    `# Today: ${today} (dates: ${tz})${viewerClause}${yearAheadClause}`
  )
  const daily =
    [dailyAnchor, timing, saju?.monthsAhead(skyAreas), saju?.iljinWindow]
      .filter(Boolean)
      .join('\n\n')
      .trim() + '\n'

  // KO: 남은 영어 구조 태그/전문용어(cross/[CRITICAL]/SR/Lord/orb 등)를 한글로.
  // 한국어 사용자에겐 한국어 데이터만 — EN 경로는 손대지 않아 영어 유지.
  if (locale === 'ko') {
    return {
      stable: koStructuralLabels(stable),
      daily: koStructuralLabels(daily),
      degraded: astroDegraded,
    }
  }
  return { stable, daily, degraded: astroDegraded }
}

/** 월지 → 태어난 계절(각 계절은 첫 글자에서 열린다: 巳 = 초여름). */
const BIRTH_SEASON: Readonly<Record<string, { en: string; ko: string }>> = {
  寅: { en: 'early spring', ko: '초봄' },
  卯: { en: 'mid-spring', ko: '한봄' },
  辰: { en: 'late spring', ko: '늦봄' },
  巳: { en: 'early summer', ko: '초여름' },
  午: { en: 'midsummer', ko: '한여름' },
  未: { en: 'late summer', ko: '늦여름' },
  申: { en: 'early autumn', ko: '초가을' },
  酉: { en: 'mid-autumn', ko: '한가을' },
  戌: { en: 'late autumn', ko: '늦가을' },
  亥: { en: 'early winter', ko: '초겨울' },
  子: { en: 'midwinter', ko: '한겨울' },
  丑: { en: 'late winter', ko: '늦겨울' },
}

function buildSajuSection(
  birth: DestinyBirth,
  locale: Locale,
  // 보는 사람의 '오늘'(현지 민용 날짜) — 세운·월운·일진·일진 창의 날짜.
  localNow: CivilDay,
  // 그 날짜의 기준 순간(counselorDayAnchor — 출생 tz 정오). collectSajuFacts →
  // calculateSajuData 로 끝까지 전달돼 대운(만 나이)이 그 날짜로 정해진다.
  dayAnchor: Date,
  // 출생 타임존(birthTimezoneOf) — 캘린더 셀과 같은 존.
  tz: string,
  // 보는 사람의 날짜(출생 tz 의 오늘과 다를 때만) — DAILY 가 그 날도 싣도록 시작일을 당긴다.
  viewerDay?: CivilDay
): {
  natal: string
  timing: string
  /** sky = 영역별 느린 행성 무거운 구간(둘 다 모드에서만 — counselorTiming.skyRunsByArea). */
  monthsAhead: (sky?: Partial<Record<GlanceArea, readonly GlanceSky[]>>) => string
  iljinWindow: string
  dayMasterName: string
} {
  // ── 재료 준비실 ──
  // 옛 코드는 raw 호출(calculateSajuData/Strength/Geokguk/Yongsin/Relations) +
  // 텍스트 포매팅을 한 함수에서 다 했음. 2026-06-06 분리:
  //   - collectSajuFacts → 순수 데이터 객체 (다른 서비스도 같이 받아씀)
  //   - 아래 코드는 그 facts 를 텍스트로 포매팅하는 부분만 담당
  // daeWoon / shinsal 은 아직 facts 에 없어 raw saju 한 번 더 가져옴 (LRU cache hit).
  // 출생시각 미상 → 삼주 분석(CONVENTIONS §5, OD-5): facts.pillars.time 은 null 이고
  // 강약·용신·격국·관계·신살은 세 기둥 기준. 정오 앵커는 년·월·일주 고정용.
  const facts = collectSajuFacts({
    birthDate: birth.birthDate,
    birthTime: birth.birthTime,
    birthTimeUnknown: birth.birthTimeUnknown,
    gender: birth.gender,
    timezone: tz,
    // 미상이면 엔진이 존 기준 경도(defaultLongitudeFor 와 같은 값)를 쓴다 — 점성 쪽과 일치.
    longitude: birth.longitude,
    now: dayAnchor,
  })
  // 판정·표시에 쓰는 기둥 — 시간 미상이면 시주 없이 년·월·일.
  const pillarKeys = facts.pillars.time
    ? (['year', 'month', 'day', 'time'] as const)
    : (['year', 'month', 'day'] as const)
  // 현재 운(세운/월운/일진 + 본명 대비 충/합) — fusion 우회 없이 직접 계산. 본명 기둥·일간은
  // facts._raw(상담사 본명과 같은 결과)에서 읽는다. (예전엔 route 가 fusion saju adapter 로
  // 만들어 주입했고, 그건 longitude 를 안 넘겨 본명과 다른 기준이던 불일치가 있었다.)
  // 세운·월운은 캘린더 셀과 *같은 헬퍼·같은 존*으로 그 날짜에서 고른다(재감사 G3 · TP-4 ·
  // TP-5): pillarsForLocalDate(오늘, 출생 tz) — 節/立春 이 든 그 현지 날이 새 기둥. 예전엔
  // '그 날짜의 UTC 정오' 순간을 절입 순간과 비교해, 절입일 절반가량에서 캘린더와 월운·세운이
  // 갈렸고 UTC+12..+14 에선 하루 일찍 바뀌었다.
  const period = pillarsForLocalDate(localNow.year, localNow.month, localNow.day, tz)
  const current: CurrentUnse = computeCurrentUnse(facts._raw, localNow, period)
  // 옛 코드는 calculateSajuData 를 sajuFacts 안에서 한 번 + 여기서 daeWoon/
  // pillars 위한 raw 한 번 = 두 번 호출했음 (LRU cache hit 으로 무료지만 코드
  // 스멜). Phase C(2026-06-06): facts.pillars/dayMaster/fiveElements/daeun
  // 직접 사용으로 raw 호출 1개 제거. shinsal 입력 만들 때는 facts.pillars
  // → toSajuPillarsLike 형식으로 변환.
  const day = facts.pillars.day.stem

  const strengthLabel = facts.strength
  const geok = facts.geokguk ?? ''
  const y = facts.yongsin
  const rel = facts.relations
  const gwansalHonjap = facts.gwansalHonjap

  const L = (ko: string, en: string) => (locale === 'ko' ? ko : en)
  // 기둥 이름 — EN 은 단어(year/month/day/hour; 예전 한 글자 Y/M/D/H 는 LLM 이 그대로 옮기기
  // 쉬웠다 — R1), KO 는 한 글자 년/월/일/시.
  const plab: Record<string, string> = locale === 'en' ? PILLAR_WORD_EN : PILLAR_WORD_KO
  const out: string[] = []
  out.push(L('## 사주', '## SAJU'), '')

  // day master: stem(yin/yang+element) strength rootedness(통근)
  const dm = facts.dayMaster
  const dmElDisp = dm.element
    ? locale === 'en'
      ? (ELEM_EN[dm.element] ?? dm.element)
      : dm.element
    : ''
  const yinyang = dm.yinYang === '음' ? L('음', 'yin') : L('양', 'yang')
  const strLab = locale === 'en' ? (STRENGTH_EN[strengthLabel] ?? strengthLabel) : strengthLabel
  // 통근 — facts.dayMaster.rooted 가 이미 계산 (sajuFacts.ts SSOT).
  const rootLab =
    locale === 'en' ? (dm.rooted ? 'rooted' : 'rootless') : dm.rooted ? '유근' : '무근'
  // 한자 옆에 한글 음을 *명시* — 없으면 LLM 이 음을 스스로 지어내다 庚(경)↔辛(신)
  // 처럼 같은 오행의 인접 천간을 헷갈려 "庚(신금)" 같은 오독을 낸다(실제 발생).
  // ko 만 붙인다(en 사용자는 한글 음 불필요).
  const stemKo = locale === 'en' ? '' : (STEM_HANJA_TO_HANGUL[dm.name] ?? '')
  // ko 는 붙여 쓰는 게 자연스럽고(壬임(양수)), en 은 띄어 쓴다(壬 (yang Water)) — 예전엔
  // en 도 붙여 'yangWater' 가 LLM 답에 그대로 새었다(재감사 SI-6).
  // 5단계 강약 라벨(엔진 strengthBandOf 그대로 — 점수 숫자 없음, S11). 3분류는 그 접힌 값.
  const lv5 = facts.strengthLevel5
  const lv5Tag = lv5
    ? locale === 'en'
      ? ` · 5-band: ${STRENGTH5_EN[lv5] ?? lv5}`
      : ` · 강약 5단계: ${lv5}`
    : ''
  // 태어난 계절 — 월지에서(寅卯辰 봄 … 각 계절은 첫 글자에서 열림). 모델이 표를 스스로 읽다 계절을
  // 틀렸다(프롬프트 표 → 데이터 한 마디, 3차 블라인드 뒤).
  const mb = facts.pillars.month.branch
  const season = BIRTH_SEASON[mb]
  const seasonTag = season
    ? locale === 'en'
      ? ` · born ${season.en} (month ${mb})`
      : ` · ${season.ko}생(월지 ${mb})`
    : ''
  out.push(
    locale === 'en'
      ? `day_master: ${dm.name} (${yinyang} ${dmElDisp}) ${strLab} ${rootLab}${lv5Tag}${seasonTag}`
      : `일간: ${dm.name}${stemKo}(${yinyang}${dmElDisp}) ${strLab} ${rootLab}${lv5Tag}${seasonTag}`
  )
  const fe = facts.fiveElements
  out.push(
    `${L('오행', 'elements')}: 木${fe.wood} 火${fe.fire} 土${fe.earth} 金${fe.metal} 水${fe.water}`
  )

  // 용신 (engine-honest; hanja elements KO / English EN; 仇 only when 忌 present)
  if (y?.primaryYongsin) {
    const ge = (e?: string) => (e ? (locale === 'en' ? (ELEM_EN[e] ?? e) : (ELEM[e] ?? e)) : '')
    const ytAbbr = y.yongsinType
      ? locale === 'en'
        ? (YTYPE_EN[y.yongsinType] ?? y.yongsinType)
        : y.yongsinType.replace(/용신$/, '')
      : ''
    const extras = [
      y.secondaryYongsin ? `${L('喜', 'fav')}:${ge(y.secondaryYongsin)}` : '',
      y.kibsin ? `${L('忌', 'foe')}:${ge(y.kibsin)}` : '',
      y.kibsin && y.gusin ? `${L('仇', 'rival')}:${ge(y.gusin)}` : '',
    ]
      .filter(Boolean)
      .join(' ')
    out.push(
      `${L('용신', 'yongsin')}: ${ge(y.primaryYongsin)}${ytAbbr ? `(${ytAbbr})` : ''}${extras ? ` | ${extras}` : ''}`
    )
  }
  // 조후용신 (계절 균형 보조 신호) — 격국용신 옆에 한 줄. 단 균형이 좋아
  // 조후 결핍이 적은 사주(rating 1~3)는 노이즈가 되므로 rating 4 이상 (한
  // 겨울/한여름 같은 강한 계절 결핍) 만 노출. rating 은 내부 출력 필터일 뿐 줄에는
  // 싣지 않는다(점수 = 판정, JOHU). 용신 줄과 우선순위가 헷갈리지 않게 "참고, 최종은
  // 용신 줄" 라벨로 명시.
  const johu = facts.johuYongsin
  if (johu && johu.rating >= 4) {
    const ge2 = (e?: string) => (e ? (locale === 'en' ? (ELEM_EN[e] ?? e) : (ELEM[e] ?? e)) : '')
    const climate = locale === 'en' ? johu.climate_en : johu.climate
    out.push(
      `${L('조후(보조·참고; 최종은 용신 줄)', 'climate(aux, reference; yongsin line is final)')}: ${ge2(johu.primaryYongsin)} (${climate})`
    )
  }
  if (geok) {
    // 캘린더 화면과 같은 EN 이름(GEOKGUK_NAME_EN). 표 밖 이름(없어야 정상)은 십성 strip 폴백.
    const bare = geok.replace(/격$/, '')
    const geokEn = `${GEOKGUK_NAME_EN[geok] ?? SIBSIN_EN[bare] ?? bare} structure`
    // 엔진 확신도 라벨 + (폴백이면) 판정 경로 — 점수 없이 사유 글만(S11).
    const conf = facts.geokgukConfidence
    const fb = facts.geokgukFallbackReason === 'month-main-qi-no-protrusion'
    const confTag = conf
      ? locale === 'en'
        ? ` (confidence ${conf}${fb ? ': month-branch main qi, no stem protrusion' : ''})`
        : ` (확신도 ${GEOK_CONF_KO[conf] ?? conf}${fb ? ': 월지 본기 기준, 투출 미확인' : ''})`
      : ''
    out.push(`${L('격국', 'geokguk')}: ${locale === 'en' ? geokEn : geok}${confTag}`)
  }
  if (gwansalHonjap)
    out.push(
      L(
        '참고: 官殺混雜 (정관+편관 동존)',
        'note: Officer-Killings Mix (Direct Officer + Seven Killings)'
      )
    )
  out.push('')

  // 기둥 (bare 십성, no gloss / no pipe)
  out.push(L('기둥:', 'pillars:'))
  const bareSib = (t?: string | null) =>
    !t || t === '-' ? (t ?? '-') : locale === 'en' ? (SIBSIN_EN[t] ?? t) : t
  // 출생시각 미상이면 년·월·일주가 출생일 24시간 안에서 바뀌는지(critic gap 1) — 바뀌면 다른 값과
  // 바뀌는 시각을 그 기둥 옆에 싣는다(모든 줄은 정오 앵커 값을 쓴다).
  const pillarAlts = birth.birthTimeUnknown
    ? (() => {
        try {
          return natalPillarStability({
            birthDate: birth.birthDate,
            gender: birth.gender,
            timeZone: tz,
            longitude: birth.longitude,
          }).pillars
        } catch {
          return []
        }
      })()
    : []
  for (const k of pillarKeys) {
    const p = facts.pillars[k]
    if (!p) continue
    const ss = k === 'day' ? (locale === 'en' ? 'Self' : '일간') : bareSib(p.stemSibsin)
    const alts = pillarAlts
      .filter((a) => a.pillar === k && a.noon === `${p.stem}${p.branch}`)
      .map((a) => formatPillarAlt(a, locale))
    out.push(
      `  ${plab[k]} ${p.stem}${p.branch} ${ss}/${bareSib(p.branchSibsin)}${alts.length ? ` (${alts.join('; ')})` : ''}`
    )
  }
  // 시간 미상 — 시주 칸을 비워 두고 명시한다(LLM 이 시주를 지어내지 않게).
  if (!facts.pillars.time)
    out.push(`  ${plab.time} ${L('미상 (삼주 분석)', 'unknown (three-pillar reading)')}`)
  out.push('')

  // 지장간 (stems only)
  out.push(L('지장간:', 'hidden_stems:'))
  for (const k of pillarKeys) {
    const p = facts.pillars[k]
    if (p?.jijanggan.length) out.push(`  ${p.branch}: ${p.jijanggan.join('·')}`)
  }
  out.push('')

  // 합충: 공망 → combine(삼합/육합/방합/합) → clash(충/형/해/원진)
  const BRANCH_RE = /[子丑寅卯辰巳午未申酉戌亥]/g
  const combineRels = rel.filter((r) => /삼합|육합|방합|합화/.test(r.kind))
  const combinedBranches = new Set<string>()
  for (const r of combineRels)
    for (const ch of (r.detail || '').match(BRANCH_RE) ?? []) combinedBranches.add(ch)
  const parseRel = (kind: string, detail: string) => {
    const m = (detail || '').match(
      /^(.+?)\s*(삼합|육합|방합|반합|합화|충|형|파|해|원진|합)(?:\(?([목화토금수])\)?)?/
    )
    const entities = (m ? m[1] : detail || '').replace(/·/g, '').trim()
    const word = m ? m[2] : kind.replace(/^(지지|천간)/, '')
    const el = m ? (m[3] ?? '') : ''
    return { entities, word, el }
  }
  // 본명 형은 엔진(relations.ts)이 이미 isHyeong 단일 교리로 판정하므로 여기서
  // 다시 거르지 않는다(SD-07). 타이밍 교차 블록도 같은 isHyeong 을 쓴다.
  const shown = rel.filter((r) => r.kind !== '지지파')
  // 본명 공망 두 지지(일주 기준) — 본명 기둥에 걸리지 않아도 싣는다. 운·일진이 그 지지를
  // 밟는 날(아래 타이밍·DAILY 의 void)과 같은 쌍이다(VOID).
  if (facts.gongmang.length === 2) {
    out.push(`${L('공망(일주 기준)', 'void pair (day pillar)')}: ${facts.gongmang.join('')}`)
    if (!shown.length) out.push('')
  }
  if (shown.length) {
    out.push(L('합충:', 'combos:'))
    const gong: string[] = [],
      combos: string[] = []
    const clashGroups = new Map<string, { entities: string; word: string; tags: string[] }>()
    for (const r of shown) {
      if (r.kind === '공망') {
        const vb = (r.detail || '').match(/[子丑寅卯辰巳午未申酉戌亥]/)?.[0] || ''
        const pill =
          Array.isArray(r.pillars) && r.pillars.length
            ? r.pillars.map((p) => plab[p] ?? p).join('·')
            : ''
        let note = ''
        if (vb && combinedBranches.has(vb)) {
          if (locale === 'ko') {
            const toks = combineRels
              .filter((cr) => (cr.detail || '').includes(vb))
              .map((cr) => {
                const pr = parseRel(cr.kind, cr.detail || '')
                return `${pr.entities.replace(/-/g, '')}${pr.word === '육합' ? '합' : pr.word}`
              })
            note = ` — ${toks.join('·')} 동시참여로 회복`
          } else note = ' — partly restored (joins union/trine)'
        }
        gong.push(`  ${L('공망', 'Void')} ${vb}[${pill}]${note}`)
        continue
      }
      const pr = parseRel(r.kind, r.detail || '')
      const wordDisp = locale === 'en' ? (RELKIND_EN[r.kind] ?? pr.word) : pr.word
      if (/충|형|파|해|원진/.test(pr.word)) {
        const key = `${pr.entities}|${pr.word}`
        const tag =
          Array.isArray(r.pillars) && r.pillars.length
            ? r.pillars.map((p) => plab[p] ?? p).join('↔')
            : ''
        const g = clashGroups.get(key) ?? { entities: pr.entities, word: wordDisp, tags: [] }
        if (tag) g.tags.push(tag)
        clashGroups.set(key, g)
      } else {
        // 반합(두 지지) — 국이 완성된 것처럼 'trine' 으로 읽히지 않게 half-trine + 빠진
        // 세 번째 지지를 적는다(CONVENTIONS §8.2, B5). 세 지지가 다 모인 삼합은 그대로.
        const halfChars = pr.word === '반합' ? (pr.entities.match(BRANCH_RE) ?? []) : []
        const half = halfChars.length === 2 ? halfHarmonyOf(halfChars[0], halfChars[1]) : null
        if (half) {
          const miss = missingBranchTag(half.missing, locale, !!facts.pillars.time)
          combos.push(
            locale === 'en'
              ? `  ${pr.entities} Branch half-trine (${ELEM_EN[half.element] ?? half.element}; ${miss})`
              : `  ${pr.entities} 반합(${half.element}; ${miss})`
          )
          continue
        }
        const elDisp = pr.el
          ? locale === 'en'
            ? (ELEM_EN[pr.el] ?? pr.el)
            : (ELEM[pr.el] ?? pr.el)
          : ''
        combos.push(`  ${pr.entities} ${wordDisp}${elDisp ? ` → ${elDisp}` : ''}`)
      }
    }
    out.push(...gong, ...combos)
    for (const g of clashGroups.values())
      out.push(`  ${g.entities} ${g.word}${g.tags.length ? ` [${g.tags.join(', ')}]` : ''}`)
    out.push('')
  }

  // 신살 — 엔진이 계산한 hit 전체 출력 (관계·매력·길흉·통근 답에 자주
  // 필요). 화이트리스트로 노이즈 신살 (공망은 [합충] 에 이미 있어 제외)
  // 만 빼고 짧은 의미 라벨로 압축.
  try {
    // facts.pillars 에서 toSajuPillarsLike 형식으로 변환 (element 평탄화됨).
    const pillarsLike = toSajuPillarsLike({
      yearPillar: factPillarToShinsalInput(facts.pillars.year),
      monthPillar: factPillarToShinsalInput(facts.pillars.month),
      dayPillar: factPillarToShinsalInput(facts.pillars.day),
      // 시간 미상이면 null — 신살·12운성을 삼주에서만 찾는다.
      timePillar: facts.pillars.time ? factPillarToShinsalInput(facts.pillars.time) : null,
    })
    const allHits = getShinsalHits(pillarsLike, {
      includeGeneralShinsal: true,
      includeLuckyDetails: true,
    }) as Array<{ kind?: string; pillars?: string[] }>
    const POS_EN = PILLAR_WORD_EN
    const isEn = locale === 'en'
    const SKIP = new Set(['공망', '삼재']) // 삼재 는 시기성 신살, 본명 컨텍스트 약함
    const hits: string[] = []
    for (const h of allHits) {
      const kind = h?.kind
      if (!kind || SKIP.has(kind) || !(kind in COUNSELOR_SHINSAL_LABEL)) continue
      const loc = (h.pillars ?? [])
        .map((p) =>
          isEn ? (POS_EN[p] ?? p) : ({ year: '년', month: '월', day: '일', time: '시' }[p] ?? p)
        )
        .join('·')
      if (isEn) {
        const en = COUNSELOR_SHINSAL_EN[kind]
        hits.push(en ? `${en.name}(${loc}, ${en.mean})` : `${kind}(${loc})`)
      } else {
        hits.push(`${kind}(${loc}, ${COUNSELOR_SHINSAL_LABEL[kind]})`)
      }
    }
    if (hits.length) out.push(`${L('신살', 'sinsal')}: ${hits.join(' / ')}`)
  } catch {
    /* */
  }

  // 12운성 — 일간 기준 각 기둥의 wāngshuāi 단계. "신약 무근" 의 디테일.
  try {
    // facts.pillars 에서 toSajuPillarsLike 형식으로 변환 (element 평탄화됨).
    const pillarsLike = toSajuPillarsLike({
      yearPillar: factPillarToShinsalInput(facts.pillars.year),
      monthPillar: factPillarToShinsalInput(facts.pillars.month),
      dayPillar: factPillarToShinsalInput(facts.pillars.day),
      // 시간 미상이면 null — 신살·12운성을 삼주에서만 찾는다.
      timePillar: facts.pillars.time ? factPillarToShinsalInput(facts.pillars.time) : null,
    })
    const stages = getTwelveStagesForPillars(pillarsLike, 'day')
    if (stages) {
      // EN 로케일에선 단계명도 영어로 — 이전엔 stages[k] (장생/목욕…) 와
      // 괄호 anchor '(일간 X 기준)' 가 한국어 그대로 영어 컨텍스트에 새었다.
      // ko 는 '년쇠·월사' 처럼 붙여 쓰고, en 은 기둥 이름과 단계를 띄운다('year decline ·
      // month death') — 예전엔 en 도 붙여 'Ydecline·Mdeath' 가 됐다(재감사 SI-6). 기둥 이름은
      // 위 기둥 줄('year 丁丑')과 같은 year/month/day/hour(R1).
      const stg = (s: string) => (locale === 'en' ? (STAGE_EN[s] ?? s) : s)
      const parts = pillarKeys
        .filter((k) => !!stages[k])
        .map((k) => `${plab[k]}${L('', ' ')}${stg(stages[k] as string)}`)
        .join(L('·', ' · '))
      out.push(
        L(`12운성(일간 ${day} 기준): ${parts}`, `12 stages (rel. to day master ${day}): ${parts}`)
      )
    }
  } catch {
    /* */
  }

  // 십성 분포 — 비견·식상·재성·관성·인성 합산. "내 성격" / "어떤 일에
  // 강해?" 답에 핵심. 7 칸 (3 천간 [일간 본인 제외] + 4 지지 본기) 중
  // each 카운트. 일주 천간은 *일간 자체* 라 십성 X (정통 사주 컨벤션).
  // 기둥 라인에서도 "일 辛未 일간/편인" 처럼 일간 라벨이 비견 아님.
  try {
    const tally: Record<string, number> = {}
    for (const k of pillarKeys) {
      const p = facts.pillars[k]
      if (!p) continue
      if (k !== 'day') {
        const s = sibsinOf(day, p.stem)
        if (s && s !== '-') tally[s] = (tally[s] ?? 0) + 1
      }
      const b = sibsinOf(day, BRANCH_MAIN_QI[p.branch] ?? '')
      if (b && b !== '-') tally[b] = (tally[b] ?? 0) + 1
    }
    if (Object.keys(tally).length) {
      const order = ['비견', '겁재', '식신', '상관', '편재', '정재', '편관', '정관', '편인', '정인']
      const present = order.filter((o) => tally[o])
      // EN: 영어 십신명은 띄어쓰기가 있어 ' / ' 로 구분 (KO 는 기존 압축 포맷 유지).
      const body =
        locale === 'en'
          ? present.map((o) => `${SIBSIN_EN[o] ?? o} ${tally[o]}`).join(' / ')
          : present.map((o) => `${o}${tally[o]}`).join(' ')
      out.push(`${L('십성 분포', 'ten-gods dist')}: ${body}`)
    }
  } catch {
    /* */
  }

  // ── timing (대운 흐름 + 세운 + 교차) — returned separately for the ## 타이밍 block
  const timing: string[] = []
  const cur = facts.daeun.current
  const dlist = facts.daeun.list
  const sib1 = (s?: string | null) => (locale === 'en' ? sibEN(s) : s || '-')
  // 날짜는 늘 YYYY-MM-DD, 기간은 포함 끝 없이 'from <시작>' · 'next X from <다음 시작>'.
  // 기간 창은 캘린더 셀과 같은 헬퍼(periodPillars, 출생 tz 민용 날짜)에서 온다 — 사주와 점성
  // 날짜 줄이 같은 날짜 축에 선다(LLM 이 날짜로 직접 맞춘다; 엔진은 교차 판정을 하지 않는다).
  const pad2 = (n: number) => String(n).padStart(2, '0')
  const todayIso = `${localNow.year}-${pad2(localNow.month)}-${pad2(localNow.day)}`
  const oneDay = (date: string) => ({ start: date, end: date })
  const contains = (w: { startDate: string; endDate: string }, date: string) =>
    w.startDate <= date && date <= w.endDate
  // '(오늘 시작)' 도 DAILY 의 (오늘)/(내일) 처럼 보는 사람 날짜를 따른다 — 창의 시작일은 출생 tz
  // 날짜 그대로(한 시계), 표지만 사용자의 '오늘'에 맞춘다. 보는 사람 날짜가 다르고 시작일이 그
  // 날짜가 아니면 표지 없이 'from <날짜>' 만 남는다(H4 후속 — 예전엔 LA 에서 보는 서울 출생자에게
  // 같은 12-07 이 월운 줄에선 '오늘', DAILY 에선 '내일'이었다). 날짜가 같으면 예전과 동일.
  const viewerIso = viewerDay
    ? `${viewerDay.year}-${pad2(viewerDay.month)}-${pad2(viewerDay.day)}`
    : todayIso
  const beganToday = (w: { startDate: string }) =>
    w.startDate === viewerIso ? L(' (오늘 시작)', ' (began today)') : ''
  const fromDate = (date: string) => L(` ${date}부터`, ` from ${date}`)
  const nextTag = (n: { stem: string; branch: string; startDate: string } | undefined) =>
    n
      ? L(
          ` · 다음 ${n.stem}${n.branch} ${n.startDate}부터`,
          ` · next ${n.stem}${n.branch} from ${n.startDate}`
        )
      : ''
  /** 오늘이 든 창과 바로 다음 창 — 창이 그 간지와 다르면 null. */
  const windowPair = (
    sb: { stem: string; branch: string },
    windowsOf: (range: { start: string; end: string }) => PeriodWindow[]
  ): { w: PeriodWindow; next?: PeriodWindow } | null => {
    const w = windowsOf(oneDay(todayIso)).find((x) => contains(x, todayIso))
    if (!w || w.stem !== sb.stem || w.branch !== sb.branch) return null
    const after = addDateDays(w.endDate, 1)
    return { w, next: windowsOf(oneDay(after)).find((x) => x.startDate === after) }
  }
  // 운 × 본명 관계의 본명 쪽 — 다음 세운(D4)·향후 월운(D8)·교차 블록이 같이 쓴다.
  const natalSB: NatalStemBranchPillars = {
    year: { stem: facts.pillars.year.stem, branch: facts.pillars.year.branch },
    month: { stem: facts.pillars.month.stem, branch: facts.pillars.month.branch },
    day: { stem: facts.pillars.day.stem, branch: facts.pillars.day.branch },
    // 시간 미상이면 시주 없음 — 시주 관계는 만들지 않는다(CONVENTIONS §5).
    time: facts.pillars.time
      ? { stem: facts.pillars.time.stem, branch: facts.pillars.time.branch }
      : null,
  }
  const includeHour = !!facts.pillars.time
  const voidBranches = facts.gongmang.length === 2 ? facts.gongmang : []
  /** 운 간지 × 본명 관계 토큰(R4) — 없으면 'no natal relation'. */
  const relTail = (stem: string, branch: string, none = noRelationLabel(locale)) => {
    const toks = formatRelationTokens(
      monthRelations(natalSB, { stem, branch }, { includeHour, voidBranches }),
      locale,
      includeHour
    )
    return toks.length ? toks.join(' · ') : none
  }
  /** 운 간지 × 본명 관계의 엔진 판정 — '[pressing: a jolt in love and people]'(monthJudgment). */
  const judgeTail = (stem: string, branch: string) =>
    formatLuckJudgment(
      judgeLuckRelations(
        monthRelations(natalSB, { stem, branch }, { includeHour, voidBranches }),
        locale
      ),
      locale
    )
  // 대운 창 — 출생 민용 생일 + 시작 나이(daeunAge SSOT, 캘린더 대운 셀과 같은 함수). 시계 없음.
  const [bY, bM, bD] = birth.birthDate.split('-').map(Number)
  const daeunSrc = {
    input: { year: bY, month: bM, date: bD },
    saju: {
      daeun: dlist.map((d) => ({ startAge: d.age, stem: d.heavenlyStem, branch: d.earthlyBranch })),
    },
  }
  // 대운 정밀 전환 날짜(표시 전용, F4) — 엔진의 첫 대운 정밀 순간(startAtMs) + 10년 × k 를 출생
  // tz 민용 날짜로. 정밀 순간이 없는 결과(예전 캐시)면 null → 정수 나이 날짜를 그대로 쓴다.
  const rawDw = facts._raw?.daeWoon
  const startAtMs =
    typeof rawDw?.startAtMs === 'number' && Number.isFinite(rawDw.startAtMs)
      ? rawDw.startAtMs
      : null
  const preciseDaeunDate = (age: number | undefined | null): string | null => {
    if (startAtMs === null || typeof age !== 'number' || typeof rawDw?.startAge !== 'number')
      return null
    const k = (age - rawDw.startAge) / DAEUN_SPAN_YEARS
    if (!Number.isInteger(k) || k < 0) return null
    return ymdInTz(
      new Date(startAtMs + k * DAEUN_SPAN_YEARS * DAEUN_TROPICAL_YEAR_DAYS * 86_400_000),
      tz
    )
  }
  // 대운 흐름 (full timeline, current marked with its 십성) — prevents the LLM
  // from inventing past/future 대운 ages it can't see.
  // 나이 표기는 시작~끝 범위로. 단순 `32甲戌` 이면 LLM 이 "현재 32세 갑술
  // 대운 중" 으로 오인용 (compat 의 동일 버그와 같은 클래스). 10년 cycle
  // 임을 데이터 자체로 명시.
  // 마지막(지금 흐르는) 대운도 끝을 닫는다 — 대운 칸은 [시작, 시작+10) 이라(daeunAge SSOT,
  // DAEUN_SPAN_YEARS) 다음 칸이 목록에 없어도 끝 나이가 정해져 있다. 예전엔 '101~ 庚寅' 처럼
  // 열어 둬, LLM 이 그 대운이 끝없이 이어진다고 읽을 수 있었다(G12).
  const ys = locale === 'en' ? '' : '세' // age suffix — EN 은 만나이 숫자만(한국어 '세' 누수 방지)
  if (dlist.length) {
    const tl = dlist.map((d, i) => {
      const nextAge = dlist[i + 1]?.age
      const endAge =
        typeof nextAge === 'number'
          ? nextAge - 1
          : typeof d.age === 'number'
            ? d.age + DAEUN_SPAN_YEARS - 1
            : null
      const ageLabel = typeof d.age === 'number' ? `${d.age}~${endAge}${ys}` : `?${ys}`
      const gz = `${ageLabel} ${d.heavenlyStem}${d.earthlyBranch}`
      return cur && d.age === cur.age
        ? `${gz}(${L('현재 ', 'now ')}${sib1(d.sibsin?.cheon)}/${sib1(d.sibsin?.ji)})`
        : gz
    })
    timing.push(`${L('대운', 'daeun')}: ${tl.join(' / ')}`)
    // 지금 대운의 날짜 창과 다음 대운 시작일(S25). 중간(지지 5년) 날짜는 싣지 않는다.
    if (cur) {
      const w = daeunWindows(daeunSrc, oneDay(todayIso)).find((x) => contains(x, todayIso))
      if (w && w.stem === cur.heavenlyStem && w.branch === cur.earthlyBranch) {
        const after = addDateDays(w.endDate, 1)
        const next = daeunWindows(daeunSrc, oneDay(after)).find((x) => x.startDate === after)
        // F4 — 바뀌는 날은 정밀 순간(3일 = 1년, 내림 없음)의 날짜로. 현재 대운 판정은 엔진(정수
        // 나이) 그대로라, 정밀 날짜가 그 판정과 어긋나는 틈(정수 나이로는 이미 바뀌었는데 정밀
        // 순간은 아직)에는 엔진 날짜를 두고 정밀 날짜를 덧붙인다.
        const curExact = preciseDaeunDate(cur.age)
        const nextExact = next ? preciseDaeunDate(cur.age + DAEUN_SPAN_YEARS) : null
        const curFrom =
          curExact && curExact <= todayIso
            ? L(` ${curExact}쯤부터`, ` from around ${curExact}`)
            : curExact
              ? `${fromDate(w.startDate)}${L(
                  ` (정밀 전환은 ${curExact}쯤 — 그때까지 앞 대운 기운이 남음)`,
                  ` (exact turn around ${curExact}; the previous cycle lingers until then)`
                )}`
              : fromDate(w.startDate)
        const nextPart =
          next && nextExact && nextExact > todayIso
            ? L(
                ` · 다음 ${next.stem}${next.branch} ${nextExact}쯤부터`,
                ` · next ${next.stem}${next.branch} from around ${nextExact}`
              )
            : nextTag(next)
        // 지금 대운 × 본명의 엔진 판정(다음 세운 줄과 같은 꼴) — 3차 블라인드(chat10 r3): 대운의 십성
        // 이름(정관 = 윗사람·직함)만 보고 '대운이 밀어 준다'고 했는데, 그 대운은 일지를 파하고 있었다.
        const gz = `${w.stem}${w.branch}`
        timing.push(
          `${L('현재 대운', 'daeun now')} ${gz}${curFrom}${beganToday(w)}${nextPart}${L(
            ` · ${gz} 원국 관계: ${judgeTail(w.stem, w.branch)}`,
            ` · ${gz} to natal: ${judgeTail(w.stem, w.branch)}`
          )}`
        )
      }
    }
    // 첫 대운 전(OD-12) — 현재 대운이 없다는 걸 데이터로 못박는다. 안 적으면 LLM 이
    // 목록 첫 대운을 '지금 대운'으로 읽는다(옛 엔진의 list[0] 폴백과 같은 오류).
    const pre = facts.daeun.preDaeun
    if (!cur && pre) {
      timing.push(
        locale === 'en'
          ? `before the first daeun: it starts at age ${pre.startsAtAge}; until then the month pillar governs`
          : `첫 대운 전: ${pre.startsAtAge}세부터 첫 대운 — 그 전까지는 월주가 시기를 맡음`
      )
      // 첫 대운이 여는 날짜만(S25 preDaeun).
      const first = daeunWindows(daeunSrc, {
        start: todayIso,
        end: addDateDays(todayIso, (pre.startsAtAge + 1) * 366),
      }).find((x) => x.startDate > todayIso)
      if (first) {
        const firstExact = preciseDaeunDate(pre.startsAtAge)
        const d = firstExact && firstExact > todayIso ? firstExact : first.startDate
        timing.push(L(`대운 시작 ${d}쯤`, `daeun starts around ${d}`))
      }
    }
  } else if (cur) {
    const endAge =
      typeof cur.age === 'number' ? `${cur.age}~${cur.age + DAEUN_SPAN_YEARS - 1}${ys}` : `?${ys}`
    timing.push(
      `${L('대운', 'daeun')} ${endAge}: ${cur.heavenlyStem}${cur.earthlyBranch} ${sib1(cur.sibsin?.cheon)}/${sib1(cur.sibsin?.ji)}`
    )
  }
  // 세운 / 월운 lines (세운 carries the year) + 그 기간의 날짜 창(S26·S27)
  const periodLine = (label: string, v: { stem: string; branch: string }, withYear?: number) => {
    const s = sibsinOf(day, v.stem),
      b = sibsinOf(day, BRANCH_MAIN_QI[v.branch] ?? '')
    const pair = s || b ? ` (${tenGodsPair(day, v.stem, v.branch, locale, { honjap: true })})` : ''
    return `${label}${withYear ? ` ${withYear}` : ''} ${v.stem}${v.branch}${pair}`.replace(
      /\s{2,}/g,
      ' '
    )
  }
  // 세운 라벨의 연도는 그 세운의 사주년(입춘 기준 — period.year.sajuYear)이라야 간지와
  // 맞는다. 라벨만 Gregorian year 를 쓰면 1/1~입춘 구간에서 "2026 乙巳(=2025 간지)" 처럼
  // 어긋났다. 날짜 창은 立春·節 instant 를 출생 tz 민용 날짜로 읽은 캘린더 셀과 같은 값
  // (yearWindows/monthWindows — pillarsForLocalDate 와 같은 절입 목록).
  // 다음 세운은 십성과 본명 관계까지(D4) — 다음 월운의 관계는 ## 향후 월운 첫 줄(D5).
  // 다음 세운 줄이 본명 관계를 실은 간지 — ## MONTHS AHEAD 의 같은 간지 줄은 그 줄을 가리킨다(R8).
  let nextAnnualGz = ''
  let nextAnnualStart = ''
  // ## AT A GLANCE 의 해 항목 — 지금 세운과 다음 세운(간지·사주 해).
  const glanceYears: Array<{
    year: number
    stem: string
    branch: string
    start: string
    end: string
    current: boolean
  }> = []
  if (current?.seun) {
    const wp = windowPair(current.seun, (r) => yearWindows(r, tz))
    const n = wp?.next
    if (wp)
      glanceYears.push({
        year: period.year.sajuYear,
        stem: current.seun.stem,
        branch: current.seun.branch,
        start: wp.w.startDate,
        end: wp.w.endDate,
        current: true,
      })
    if (n) {
      nextAnnualGz = `${n.stem}${n.branch}`
      nextAnnualStart = n.startDate
      glanceYears.push({
        year: n.sajuYear,
        stem: n.stem,
        branch: n.branch,
        start: n.startDate,
        end: n.endDate,
        current: false,
      })
    }
    const nextAnnual = n
      ? L(
          ` · 다음 ${n.sajuYear} ${n.stem}${n.branch} (${tenGodsPair(day, n.stem, n.branch, locale, { honjap: true })}) ${n.startDate}부터 · ${n.stem}${n.branch} 원국 관계: ${judgeTail(n.stem, n.branch)} ${relTail(n.stem, n.branch, '없음')}`,
          ` · next ${n.sajuYear} ${n.stem}${n.branch} (${tenGodsPair(day, n.stem, n.branch, locale, { honjap: true })}) from ${n.startDate} · ${n.stem}${n.branch} to natal: ${judgeTail(n.stem, n.branch)} ${relTail(n.stem, n.branch, 'none')}`
        )
      : ''
    timing.push(
      periodLine(L('세운', 'Annual'), current.seun, period.year.sajuYear) +
        (wp
          ? `${fromDate(wp.w.startDate)}${beganToday(wp.w)} ${judgeTail(current.seun.stem, current.seun.branch)}${nextAnnual}`
          : '')
    )
    // 사주 해가 바뀌는 날은 입춘(태양 황경 315°) — 설날(음력 1/1)과 다른 날이라 이름을 붙여 둔다
    // (운영 답이 2/4 를 'Lunar New Year turn'이라 불렀다). 설날은 엔진 음력 변환(한국 달력).
    if (n) {
      const lny = lunarToSolar(n.sajuYear, 1, 1)
      const lnyDate = lny.ok
        ? `${lny.solar.year}-${pad2(lny.solar.month)}-${pad2(lny.solar.day)}`
        : null
      timing.push(
        lnyDate
          ? L(
              `사주 해는 입춘 ${n.startDate}에 바뀜 (설날 ${lnyDate}이 아님)`,
              `saju year turns at Ipchun ${n.startDate} (not Lunar New Year, which is ${lnyDate} on the Korean calendar)`
            )
          : L(
              `사주 해는 입춘 ${n.startDate}에 바뀜 (설날이 아님)`,
              `saju year turns at Ipchun ${n.startDate} (not Lunar New Year)`
            )
      )
    }
  }
  if (current?.wolun) {
    const wp = windowPair(current.wolun, (r) => monthWindows(r, tz))
    const n = wp?.next
    // 다음 월주의 원국 관계는 ## MONTHS AHEAD 첫 줄(D5) — 여기선 날짜만.
    const nextMonthly = n ? nextTag(n) : ''
    timing.push(
      periodLine(L('월운', 'Monthly'), current.wolun) +
        (wp
          ? `${fromDate(wp.w.startDate)}${beganToday(wp.w)} ${judgeTail(current.wolun.stem, current.wolun.branch)}${nextMonthly}`
          : '')
    )
  }
  // 교차 — 대운·세운·월운 × 본명 기둥, 관계 전부(S32: 천간 합·충, 지지 충·육합·형·파·해·
  // 원진·반합, 국 완성 삼합) + 운 지지가 본명 공망에 드는지(S34). 표 조회만(detectLuckRelationsAll)
  // — 판정·가중치 없음. 일진 교차는 ## DAILY 의 각 행(S31)에 있어 여기선 싣지 않는다.
  {
    const sp = locale === 'en' ? ' ' : ''
    // 천간합의 合 오행(표 값)만 — 化 성립 여부(원국 오행 개수로 본 '미완 가능')는 추론이라
    // 싣지 않는다. 판정은 상담 LLM 이 elements 줄을 보고 한다(doctrine-F7).
    const hwaNote = (a: string, b: string): string => {
      const el = STEM_HAP_EL[[a, b].sort().join('')]
      if (!el) return ''
      const H = locale === 'en' ? (ELEM_EN[el] ?? el) : (ELEM[el] ?? el)
      return locale === 'en' ? ` (combine→${H})` : ` (合→${H})`
    }
    const shortK = (kind: string) =>
      locale === 'en' ? (RELKIND_EN[kind] ?? kind) : kind.replace(/^(지지|천간)/, '')
    const hyeongTag = (a: string, b: string) =>
      locale === 'en'
        ? `(${a}${b}刑 / ${BRANCH_PY[a] ?? a}-${BRANCH_PY[b] ?? b} Punishment)`
        : `(${a}${b}刑)`
    const kindText = (r: LuckRelation): string => {
      if (r.kind === '천간합') return `${shortK(r.kind)}${hwaNote(r.luckChar, r.natalChar)}`
      if (r.kind === '지지형') return `${shortK(r.kind)} ${hyeongTag(r.luckChar, r.natalChar)}`
      if (r.kind === '반합') {
        const el = r.extra?.element ?? ''
        const miss = missingBranchTag(r.extra?.missing ?? '?', locale, includeHour)
        return locale === 'en'
          ? `${shortK(r.kind)} (${ELEM_EN[el] ?? el}; ${miss})`
          : `${shortK(r.kind)}(${el}; ${miss})`
      }
      return shortK(r.kind)
    }
    const crossLines: string[] = []
    const periods: Array<[string, { stem: string; branch: string } | null | undefined]> = [
      ['대운', cur ? { stem: cur.heavenlyStem, branch: cur.earthlyBranch } : null],
      ['세운', current?.seun],
      ['월운', current?.wolun],
    ]
    for (const [k, sb] of periods) {
      if (!sb?.stem || !sb.branch) continue
      const pfx = locale === 'en' ? (PERIOD_EN[k] ?? k) : k
      const rels = detectLuckRelationsAll(natalSB, sb.stem, sb.branch, {
        includeHour,
        voidBranches,
      })
      // 같은 기둥·같은 두 글자의 관계들은 한 줄(丑午 harm · Resentment), 같은 관계 묶음이
      // 여러 기둥에 걸리면 기둥을 '·' 로 잇는다(乙 ↔ year·day 庚).
      const perPair = new Map<
        string,
        { luck: string; nat: string; pill: string; rels: LuckRelation[] }
      >()
      for (const r of rels) {
        if (r.kind === '지지삼합' || r.kind === '공망') continue
        const key = `${r.natalPillar}|${r.luckChar}|${r.natalChar}`
        const g = perPair.get(key) ?? {
          luck: r.luckChar,
          nat: r.natalChar,
          pill: plab[r.natalPillar] ?? r.natalPillar,
          rels: [],
        }
        g.rels.push(r)
        perPair.set(key, g)
      }
      const grp = new Map<string, { luck: string; nat: string; label: string; pills: string[] }>()
      for (const p of perPair.values()) {
        const label = p.rels.map(kindText).join(L('·', ' · '))
        const key = `${p.luck}|${p.nat}|${label}`
        const g = grp.get(key) ?? { luck: p.luck, nat: p.nat, label, pills: [] }
        g.pills.push(p.pill)
        grp.set(key, g)
      }
      for (const g of grp.values())
        crossLines.push(`  ${pfx}${sp}${g.luck} ↔ ${g.pills.join('·')}${sp}${g.nat} ${g.label}`)
      // 국 완성(운 지지 + 본명 두 지지 = 삼합).
      const trines = rels.filter((r) => r.kind === '지지삼합')
      if (trines.length) {
        const el = trines[0].extra?.element ?? ''
        const trio = (trines[0].extra?.trio ?? []).join('')
        const parts = trines.map(
          (t) => `${plab[t.natalPillar] ?? t.natalPillar}${sp}${t.natalChar}`
        )
        crossLines.push(
          locale === 'en'
            ? `  ${pfx} ${trines[0].luckChar} ↔ ${parts.join('·')} ${shortK('지지삼합')} → ${ELEM_EN[el] ?? el} (${trio})`
            : `  ${pfx}${trines[0].luckChar} ↔ ${parts.join('·')} 삼합(${el}, ${trio})`
        )
      }
      // 운 지지가 본명 일주 공망에 든다(S34) — 사실 한 줄, 해석 없음.
      const voidHit = rels.find((r) => r.kind === '공망')
      if (voidHit)
        crossLines.push(
          L(
            `  ${k} ${voidHit.luckChar} 일주 공망(${voidHit.natalChar}) 해당`,
            `  ${pfx} ${voidHit.luckChar} in natal void (${voidHit.natalChar})`
          )
        )
    }
    if (crossLines.length) {
      timing.push(L('교차:', 'cross:'))
      timing.push(...crossLines)
    }
  }

  // 일진 십신은 일간의 음양이 있어야 한다 — facts.dayMaster 는 {name, element, yinYang}
  // 이라 getSibseong 이 읽는 yin_yang 이 없어 같은 음양 십신(비견·식신·편재·편관·편인)을
  // 늘 반대쪽으로 냈다(TP-1). 천간 SSOT(STEMS)에서 일간 객체를 그대로 가져온다.
  const dayMasterStem = STEMS.find((st) => st.name === facts.dayMaster.name)
  const iljin = dayMasterStem
    ? buildIljinWindowBlock(
        dayMasterStem,
        localNow,
        locale,
        { pillars: natalSB, includeHour, voidBranches },
        viewerDay
      )
    : { text: '', days: [] }

  // ## 향후 월운(D8, 첫 줄 = 다음 월운 D5) — 다음 달부터 오늘+365일 안에 시작하는 월주마다 한 줄:
  // 시작일(節 순간의 출생 tz 날짜) · 십성 · 본명 관계 토큰(공망이면 void). 이번 달은 TIMING 의
  // 월운 줄과 cross 에만(R8).
  const timelineWindows = monthTimelineWindows(todayIso, tz, 365)
  const monthRows = timelineWindows
    .filter((w) => !w.isCurrent && w.startDate > todayIso)
    .map((w) => {
      const gz = `${w.stem}${w.branch}`
      const rel =
        gz === nextAnnualGz
          ? L(
              `위 다음 세운 ${gz} 원국 관계와 같음`,
              `same natal relations as next annual ${gz} above`
            )
          : relTail(w.stem, w.branch)
      // 입춘 달(寅월)은 사주 해가 바뀌는 날에 연다 — 설날과 헷갈리지 않게 그 줄에도 붙인다.
      const ipchun =
        w.startDate === nextAnnualStart
          ? L(
              ' (입춘 — 사주 해 바뀜, 설날 아님)',
              ' (Ipchun: the saju year turns; not Lunar New Year)'
            )
          : ''
      return `${w.startDate} ${gz} (${tenGodsPair(day, w.stem, w.branch, locale)})${ipchun}: ${judgeTail(w.stem, w.branch)} ${rel}`
    })
  const pillarsEn = includeHour ? 'year/month/day/hour' : 'year/month/day'
  const pillarsKo = includeHour ? '년/월/일/시' : '년/월/일'
  // ## AT A GLANCE — 위 판정을 엔진이 달 구간·영역·배우자 별로 다시 묶는다(monthJudgment). 지금 세운은
  // 다음 세운까지 90일 넘게 남았을 때만(12월에 끝나 가는 해를 '올해'로 읽지 않게).
  const relsOf = (stem: string, branch: string) =>
    monthRelations(natalSB, { stem, branch }, { includeHour, voidBranches })
  const daysUntil = (ymd: string) =>
    (Date.parse(`${ymd}T00:00:00Z`) - Date.parse(`${todayIso}T00:00:00Z`)) / 86_400_000
  const nextYearStart = glanceYears[1]?.start
  const glanceRows: GlanceRow[] = [
    ...glanceYears
      .filter((_, i) => i > 0 || !nextYearStart || daysUntil(nextYearStart) > 90)
      .map(
        (y): GlanceRow => ({
          kind: 'year',
          year: y.year,
          start: y.start,
          end: y.end,
          current: y.current,
          rels: relsOf(y.stem, y.branch),
          partner: isPartnerSign(day, y.stem, y.branch, birth.gender),
        })
      ),
    ...timelineWindows
      .filter((w) => w.isCurrent || w.startDate > todayIso)
      .map(
        (w): GlanceRow => ({
          kind: 'month',
          start: w.startDate,
          end: w.endDate,
          current: w.isCurrent,
          rels: relsOf(w.stem, w.branch),
          partner: isPartnerSign(day, w.stem, w.branch, birth.gender),
        })
      ),
  ]
  // 지금 대운이 배우자 별이면 배우자 별 줄 맨 앞에(대운은 성별 규칙을 모델이 스스로 적용하다 빠뜨렸다).
  const decadePartner =
    cur && isPartnerSign(day, cur.heavenlyStem, cur.earthlyBranch, birth.gender)
      ? `${cur.heavenlyStem}${cur.earthlyBranch}`
      : null
  const monthsAhead = (sky?: Partial<Record<GlanceArea, readonly GlanceSky[]>>) => {
    if (!monthRows.length) return ''
    const glance = formatAtAGlance(glanceRows, locale, { decadePartner, sky, days: iljin.days })
    return [
      L(
        `## 향후 월운 (절입일 월주 (십성, 일간 ${day} 기준): [엔진 판정: 가장 센 이유] 원국 ${pillarsKo} 관계)`,
        `## MONTHS AHEAD (solar-term start date, month pillar (ten-gods rel. to day master ${day}): [engine verdict: strongest reasons] relations to natal ${pillarsEn})`
      ),
      ...monthRows,
      ...(glance.length
        ? [
            '',
            L(
              '## 한눈에 (위 해·달 판정을 엔진이 다시 묶음; A~B = A부터 B까지)',
              '## AT A GLANCE (the verdicts above, regrouped by the engine; A~B = from A through B)'
            ),
            ...glance,
          ]
        : []),
    ].join('\n')
  }

  return {
    natal:
      out
        .join('\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim() + '\n',
    timing: timing
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim(),
    monthsAhead,
    iljinWindow: iljin.text,
    dayMasterName: facts.dayMaster.name,
  }
}

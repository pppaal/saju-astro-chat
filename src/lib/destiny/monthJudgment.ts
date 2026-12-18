/**
 * 운 × 본명 관계의 결정적 판정(상담 데이터용) — 다가오는 달·해 한 줄마다 '순함 / 섞임 / 버거움 /
 * 잔잔함' 과 가장 센 이유 1~2개를 쉬운 말로. 상담 모델이 한자 관계 토큰을 직접 저울질하지 않게
 * 엔진이 판정하고 모델은 말로 옮긴다(엔진이 판단, LLM 은 표현).
 *
 * 규칙(표 조회 결과만 — 새 계산 없음):
 *  - 마찰 무게: 충 3 · 파 2 · 해 2 · 형 2 · 원진 1. 끌림 무게: 천간합 2 · 육합 2 · 삼합 3 · 반합 1.
 *  - 일주(일간·일지)에 충·파가 걸리면 그 달은 '버거움' — 다른 기둥의 합이 있어도 관계·나 자신이
 *    흔들리는 달을 '풀리는 달'로 읽지 않게(A/B: 일주를 충하는 해에 '관계가 풀린다'고 답한 오류).
 *  - 그 밖엔 끌림만 → 순함, 마찰이 끌림 + 3 이상 → 버거움, 끌림이 마찰 + 3 이상 → 순함, 나머지는
 *    섞임. 관계가 하나도 없으면 잔잔함.
 *  - 이유 순서: 일주의 충·파 > 해 > 나머지(무게 순). 같은 종류는 영역을 묶어 한 이유로. 첫 이유는
 *    판정 쪽(버거움 → 마찰, 순함 → 끌림), 섞임이면 둘째 이유는 반대쪽 — 왜 섞였는지 보이게. 둘째
 *    이유가 첫 이유와 같은 영역만 말하면 빼요(같은 말 되풀이 X).
 *  - 공망(운 지지가 본명 일주 공망)은 '새로 시작하기엔 약함' 꼬리만 붙인다.
 * 영역 말: EN 은 캘린더 근거 카드와 같은 AREA_WORD(일간 = your own pace, 일지 = love and people, 월 =
 * work, 년 = home and family, 시 = ideas and creative work). KO 는 상담 답에 그대로 옮겨도 자연스러운 말
 * (나 자신 · 연애와 인간관계 · 일 · 집과 가족 · 계획과 창작) — 3차 블라인드(chat10 r3)에서 '사랑과
 * 사람 쪽'·'나와 집이 팽팽' 같은 캘린더 라벨이 한국어 답에 그대로 새어 어색했다.
 */
import type { LuckRelation, LuckRelationKind } from '@/lib/saju/currentUnse'
import { AREA_WORD } from '@/lib/calendar-engine/plain/dayCrossWords'
import type { Area } from '@/lib/destiny/yearReport/areas'
import { sibsinOf } from '@/lib/destiny/relationTokens'
import { BRANCH_MAIN_QI } from '@/lib/saju/core/sibsin'

type Locale = 'ko' | 'en'

export type LuckTone = 'supportive' | 'mixed' | 'pressing' | 'steady'

export interface LuckJudgment {
  tone: LuckTone
  /** 가장 센 이유 최대 2개(쉬운 말, locale). */
  reasons: string[]
  /** 운 지지가 본명 일주 공망 — 시작보다 이어 가기. */
  voidHit: boolean
}

const FRICTION_W: Partial<Record<LuckRelationKind, number>> = {
  천간충: 3,
  지지충: 3,
  지지파: 2,
  지지해: 2,
  지지형: 2,
  원진: 1,
}
const PULL_W: Partial<Record<LuckRelationKind, number>> = {
  천간합: 2,
  지지육합: 2,
  지지삼합: 3,
  반합: 1,
}

/** 이유 묶음 — 같은 종류의 관계는 영역만 다르게 한 이유로. */
type ReasonKind = 'jolt' | 'strain' | 'friction' | 'pressure' | 'warmth' | 'help'
const REASON_OF: Partial<Record<LuckRelationKind, ReasonKind>> = {
  천간충: 'jolt',
  지지충: 'jolt',
  지지파: 'strain',
  지지해: 'friction',
  원진: 'friction',
  지지형: 'pressure',
  천간합: 'warmth',
  지지육합: 'warmth',
  지지삼합: 'help',
  반합: 'help',
}
const REASON_WORD: Record<ReasonKind, { en: string; ko: string }> = {
  jolt: { en: 'a jolt', ko: '흔들림' },
  strain: { en: 'strain', ko: '삐걱임' },
  friction: { en: 'quiet friction', ko: '잔잔한 마찰' },
  pressure: { en: 'pressure', ko: '압박' },
  warmth: { en: 'warmth', ko: '온기' },
  help: { en: 'help', ko: '도움' },
}
export const TONE_WORD: Record<LuckTone, { en: string; ko: string }> = {
  supportive: { en: 'supportive', ko: '순함' },
  mixed: { en: 'mixed', ko: '섞임' },
  pressing: { en: 'pressing', ko: '버거움' },
  steady: { en: 'steady', ko: '잔잔함' },
}

const isStemKind = (k: LuckRelationKind) => k === '천간합' || k === '천간충'

/** 상담 데이터의 KO 영역 말(답에 옮겨도 자연스러운 말). EN 은 AREA_WORD 그대로. */
const AREA_KO: Record<Area, string> = {
  you: '나 자신',
  people: '연애와 인간관계',
  work: '일',
  home: '집과 가족',
  making: '계획과 창작',
}
const areaWord = (a: Area, locale: Locale) => (locale === 'ko' ? AREA_KO[a] : AREA_WORD[a].en)

/** 관계가 닿는 삶의 영역 — 일간(천간 관계의 일주)만 '나 자신', 일지는 연애와 인간관계. */
function areaOf(r: LuckRelation): Area {
  switch (r.natalPillar) {
    case 'day':
      return isStemKind(r.kind) ? 'you' : 'people'
    case 'month':
      return 'work'
    case 'year':
      return 'home'
    default:
      return 'making'
  }
}

const isDayJolt = (r: LuckRelation) =>
  r.natalPillar === 'day' && (r.kind === '천간충' || r.kind === '지지충' || r.kind === '지지파')

/** 이유 우선순위 — 일주의 충·파(0) > 해(1) > 나머지(2). */
const tierOf = (r: LuckRelation) => (isDayJolt(r) ? 0 : r.kind === '지지해' ? 1 : 2)

const weightOf = (r: LuckRelation) => FRICTION_W[r.kind] ?? PULL_W[r.kind] ?? 0

/**
 * 관계 목록 → 판정. 삼합(지지삼합)은 본명 두 지지와 함께 한 번만 센다. 같은 쌍의 중복(반합 +
 * 육합 등)은 각자 센다 — 표가 준 관계를 그대로.
 */
export function judgeLuckRelations(rels: readonly LuckRelation[], locale: Locale): LuckJudgment {
  const voidHit = rels.some((r) => r.kind === '공망')
  let trineCounted = false
  const scored = rels.filter((r) => {
    if (!REASON_OF[r.kind]) return false
    if (r.kind === '지지삼합') {
      if (trineCounted) return false
      trineCounted = true
    }
    return true
  })
  if (!scored.length) return { tone: 'steady', reasons: [], voidHit }

  let friction = 0
  let pull = 0
  for (const r of scored) {
    friction += FRICTION_W[r.kind] ?? 0
    pull += PULL_W[r.kind] ?? 0
  }
  const dayJolt = scored.some(isDayJolt)
  const tone: LuckTone = dayJolt
    ? 'pressing'
    : friction === 0
      ? 'supportive'
      : friction >= pull + 3
        ? 'pressing'
        : pull >= friction + 3
          ? 'supportive'
          : 'mixed'

  // 이유 — 종류별로 영역을 모아 우선순위 → 무게 순으로 줄 세운 뒤, 판정 쪽 이유 먼저.
  const groups = new Map<ReasonKind, Group>()
  for (const r of scored) {
    const kind = REASON_OF[r.kind]!
    const g = groups.get(kind) ?? {
      kind,
      pull: PULL_W[r.kind] != null,
      tier: 9,
      weight: 0,
      areas: [],
    }
    g.tier = Math.min(g.tier, tierOf(r))
    g.weight = Math.max(g.weight, weightOf(r))
    const a = areaOf(r)
    if (!g.areas.includes(a)) g.areas.push(a)
    groups.set(kind, g)
  }
  // 같은 무게면 마찰이 먼저 — 섞인 달을 '풀리는 달'로 읽지 않게.
  const ranked = [...groups.values()].sort(
    (a, b) => a.tier - b.tier || b.weight - a.weight || Number(a.pull) - Number(b.pull)
  )
  const first =
    tone === 'pressing'
      ? ranked.find((g) => !g.pull)
      : tone === 'supportive'
        ? ranked.find((g) => g.pull)
        : ranked[0]
  const picked: Group[] = first ? [first] : []
  const addsArea = (g: Group) => g.areas.some((a) => !picked.some((p) => p.areas.includes(a)))
  const second =
    first &&
    (tone === 'mixed'
      ? ranked.find((g) => g.pull !== first.pull)
      : ranked.find((g) => g !== first && addsArea(g)))
  if (second) picked.push(second)
  // 두 이유가 같은 영역이면 한 이유로 — 'pressure and warmth in work' / '일에 압박과 온기'.
  const sameAreas =
    picked.length === 2 &&
    picked[0].areas.length === picked[1].areas.length &&
    picked[0].areas.every((a) => picked[1].areas.includes(a))
  const reasons = sameAreas
    ? [
        reasonText(
          picked.map((g) => g.kind),
          picked[0].areas,
          locale
        ),
      ]
    : picked.map((g) => reasonText([g.kind], g.areas, locale))
  return { tone, reasons, voidHit }
}

type Group = { kind: ReasonKind; pull: boolean; tier: number; weight: number; areas: Area[] }

/** 받침 있으면 '과', 없으면 '와'(마지막 한글 음절 기준). */
const andKo = (word: string) => {
  const c = word.charCodeAt(word.length - 1) - 0xac00
  return c >= 0 && c < 11172 && c % 28 !== 0 ? '과' : '와'
}

function reasonText(kinds: ReasonKind[], areas: Area[], locale: Locale): string {
  const words = areas.map((a) => areaWord(a, locale))
  if (locale === 'ko') {
    const k = kinds.map((x) => REASON_WORD[x].ko)
    const what = k.length === 2 ? `${k[0]}${andKo(k[0])} ${k[1]}` : k[0]
    return `${words.join('·')}에 ${what}`
  }
  // 영역 말 자체에 'and' 가 있어('home and family') 'in A, and in B' 로 잇는다.
  const list =
    words.length <= 1
      ? (words[0] ?? '')
      : `${words.slice(0, -1).join(', in ')}, and in ${words[words.length - 1]}`
  return `${kinds.map((x) => REASON_WORD[x].en).join(' and ')} in ${list}`
}

/**
 * 한 줄 꼬리 — '[pressing: a jolt in love and people; quiet friction in work]' /
 * '[버거움: 연애와 인간관계에 흔들림; 일에 잔잔한 마찰]'. 공망이면 '; weak for new starts'.
 */
export function formatLuckJudgment(j: LuckJudgment, locale: Locale): string {
  const parts = [...j.reasons]
  if (j.voidHit) parts.push(locale === 'ko' ? '새로 시작하기엔 약함' : 'weak for new starts')
  const tone = TONE_WORD[j.tone][locale]
  return parts.length ? `[${tone}: ${parts.join('; ')}]` : `[${tone}]`
}

// ─── 한눈에 — 판정을 삶의 영역별로 다시 묶기(상담 데이터 ## AT A GLANCE) ─────────────────────
// 블라인드 판정(chat10): 모델이 달 판정을 스스로 묶다가 틀렸다 — '1~4월 내내 연애 자리를 누름'(2월은
// 일), '2~4월 일이 거칠다'(3·4월은 사랑·집), '2월 말이면 풀린다'(3·4월도 버거움), 공망 달에 '새로
// 시작하라'. 엔진이 같은 판정을 (1) 달마다 이어지는 구간 (2) 영역별 달 목록 (3) 배우자 별 달로 미리
// 묶어 두면 모델은 옮기기만 한다(엔진이 판단, LLM 은 표현). 새 계산 없음 — 위 무게·영역 그대로.

export type AreaMark = 'friction' | 'mixed' | 'warmth'
export interface AreaTouch {
  mark: AreaMark
  /** 무게 1짜리 하나(원진·반합)뿐 — '가볍게'. */
  light: boolean
}

/**
 * 관계 목록 → 영역별 표시(전부 — 판정 이유 2개 제한 없음). 영역마다 마찰·끌림 무게를 더해, 한쪽이
 * 2 이상 앞서면 그쪽, 둘 다 있고 비슷하면 섞임. 삼합은 닿는 영역마다 한 번씩(국은 세 기둥을 함께
 * 끈다). 공망·반복 관계는 무게가 없어 빠진다.
 */
export function areaTouches(rels: readonly LuckRelation[]): Partial<Record<Area, AreaTouch>> {
  const f = new Map<Area, number>()
  const p = new Map<Area, number>()
  const trineAreas = new Set<Area>()
  for (const r of rels) {
    const fw = FRICTION_W[r.kind]
    const pw = PULL_W[r.kind]
    if (fw == null && pw == null) continue
    const a = areaOf(r)
    if (r.kind === '지지삼합') {
      if (trineAreas.has(a)) continue
      trineAreas.add(a)
    }
    if (fw) f.set(a, (f.get(a) ?? 0) + fw)
    if (pw) p.set(a, (p.get(a) ?? 0) + pw)
  }
  const out: Partial<Record<Area, AreaTouch>> = {}
  for (const a of new Set([...f.keys(), ...p.keys()])) {
    const fa = f.get(a) ?? 0
    const pa = p.get(a) ?? 0
    const mark: AreaMark =
      fa >= pa + 2
        ? 'friction'
        : pa >= fa + 2
          ? 'warmth'
          : fa && pa
            ? 'mixed'
            : fa
              ? 'friction'
              : 'warmth'
    out[a] = { mark, light: mark !== 'mixed' && Math.max(fa, pa) < 2 }
  }
  return out
}

/** 배우자 별 — 여자는 관성(정관·편관), 남자는 재성(정재·편재). 천간 또는 지지 정기 십성. */
const PARTNER_GODS: Record<'male' | 'female', readonly string[]> = {
  female: ['정관', '편관'],
  male: ['정재', '편재'],
}
export function isPartnerSign(
  dayStem: string,
  stem: string,
  branch: string,
  gender: string | null | undefined
): boolean {
  const set = gender === 'male' || gender === 'female' ? PARTNER_GODS[gender] : null
  if (!set) return false
  return (
    set.includes(sibsinOf(dayStem, stem)) ||
    set.includes(sibsinOf(dayStem, BRANCH_MAIN_QI[branch] ?? ''))
  )
}

/**
 * 한눈에 블록의 한 줄 재료 — 운의 한 해 또는 한 달. 날짜는 출생 tz 민용 날짜, end 는 그 기간의
 * 마지막 날(포함).
 */
export type GlanceRow =
  | {
      kind: 'month'
      start: string
      end: string
      current: boolean
      rels: readonly LuckRelation[]
      partner: boolean
    }
  | {
      kind: 'year'
      year: number
      start: string
      end: string
      current: boolean
      rels: readonly LuckRelation[]
      partner: boolean
    }

const GLANCE_AREAS: readonly Area[] = ['people', 'work', 'home', 'you', 'making']
const MARK_WORD: Record<AreaMark, { en: string; ko: string }> = {
  friction: { en: 'friction', ko: '마찰' },
  mixed: { en: 'mixed', ko: '섞임' },
  warmth: { en: 'warmth', ko: '온기' },
}

/**
 * 'A~B'(둘 다 포함, 둘 다 YYYY-MM-DD) — 연도 없는 MM-DD 는 모델이 해를 잘못 읽어(LEAN+) 끝도 연도를
 * 붙인다.
 */
export const glanceSpan = (start: string, end: string): string => `${start}~${end}`

/** '한눈에' 영역 줄의 영역(연애와 인간관계·일·집과 가족·나 자신·계획과 창작). */
export type GlanceArea = Area

/** 다가오는 14일 중 하루의 엔진 판정(DAILY 줄과 같은 값) — '한눈에'의 14일 줄 재료. */
export interface GlanceDay {
  ymd: string
  tone: LuckTone
  /** 그날 지지가 본명 일주 공망 — 새로 시작하기엔 약함. */
  weak: boolean
}

/** '아무것도 돕지 않는 달'·'움직일 때'를 따로 적는 영역 — 질문이 가장 많이 묻는 셋(나 자신·계획은 줄이 드물다). */
const NO_HELP_AREAS: ReadonlySet<Area> = new Set(['people', 'work', 'home'])
/** 그 영역을 돕는 달이 이만큼 이어서 없을 때만 'no help' 구간으로 적는다. */
const NO_HELP_MIN_MONTHS = 3

/**
 * '한눈에' 영역 줄 끝의 하늘 항목 하나(counselorTiming.SkyAreaRun 과 같은 모양) — 줄에 적는 글과, 움직일
 * 때와 겹치는지 볼 천체 이름·시작·끝(출생 tz 민용 날짜; start null = 지금 이미 안, end null = 창 끝 넘어).
 */
export interface GlanceSky {
  text: string
  body: string
  start: string | null
  end: string | null
}

/** 14일 줄 머리의 '그 날들이 든 달' — 판정마다 달 이름(KO 는 형용사꼴). */
const MONTH_OF_TONE: Record<LuckTone, { en: string; ko: string }> = {
  supportive: { en: 'supportive month', ko: '순한 달' },
  mixed: { en: 'mixed month', ko: '섞인 달' },
  pressing: { en: 'pressing month', ko: '버거운 달' },
  steady: { en: 'steady month', ko: '잔잔한 달' },
}

/**
 * ## AT A GLANCE / ## 한눈에 — 위 해·달 판정을 엔진이 다시 묶은 줄들(순수). 날짜는 모두 'A~B'(A부터
 * B까지, 둘 다 포함) — 3차 블라인드(chat10 r3): 시작 날짜만 적으니 모델이 끝을 스스로 정했다('2~4월
 * 일이 눌림'인데 일 마찰은 2월뿐, '10월 첫 주'인데 그 주는 아직 앞 달, '2월 3일이 진짜 전환'인데 3~7월이
 * 다시 버거움). 줄 순서:
 *  0) 해마다: 이 블록에 든 해의 판정과 그 이유(지금 해엔 now; 관계가 없는 해는 '돕는 것도 거스르는 것도
 *     없음' — 4차(r5): '잔잔한 해'를 빼고 '올해 이직 돼요'라고 답했다).
 *  1) 달마다: 같은 판정이 이어지는 구간(지금 구간엔 (now)). 힘든 구간 안의 구간이 그 힘든 구간과 다르면
 *     '힘든 구간 A~B' 꼬리 — 스타일 C 사실 점검: 달마다의 버거운 구간(12/6~2/2, 3/5~7/6)을 힘든 구간으로
 *     읽어 '힘든 구간은 12월 6일부터 2월 2일까지', '3월 5일부터 7월 6일까지'라고 했다(힘든 구간은
 *     12/6~7/6, 사이의 섞인 달까지).
 *  2) 힘든 구간: 버거운 달이 이어지는 구간 — 사이에 낀 한 달(덜 버거운 달)은 이어 붙이고 그 달이 구간
 *     '안'이라고 적는다. 버거운 달이 둘 이상인 구간만. '언제 풀리나'의 답이 그 구간의 끝이다.
 *  3) 영역별(연애와 인간관계 → 일 → 집과 가족 → 나 자신 → 계획과 창작): 마찰 · 섞임 · 온기(해는 맨 앞,
 *     이어지는 달은 꼬리가 같으면 한 구간으로; 지금 달이 든 구간엔 now). 온기·섞임 칸의 공망엔 '새로
 *     시작하기엔 약함', 그 달(해) 전체가 버거우면 '버거운 달(해)' — 4차(r5): 버거운 달의 가벼운 사랑
 *     온기를 '따뜻하고 쉬운 창'이라 했다. 연애·일·집은 그 영역을 돕는 달이 석 달 이상 없으면 '도움 없음
 *     A~B'(r5: 일을 돕는 달이 없는 7~9월을 이직 창으로 권했다), 그리고 '움직일 때' — 그 영역에 온기가
 *     있고, 그 달이 버거운 달이 아니고, 그 달을 덮는 해가 그 영역에 마찰이 아닌 달(꼬리: now·약하게·공망,
 *     겹치는 하늘의 천체; 없으면 '없음'). 스타일 C 사실 점검: 끝맺는 할 일을 버거운 달·그 영역 마찰
 *     안에(1/22 전 대화 — 1/5부터 연애 마찰, 5월 첫 데이트 — 배우자 별 달이 버거운 달, 6월 첫 주 면접 —
 *     일 온기는 6/6부터, '이번 주 커피' — 지금 달이 버거움) 두었다. 할 일 날짜를 고를 칸을 엔진이 준다.
 *     sky(둘 다 모드)가 있으면 그 영역의 느린 행성 무거운 구간을 '하늘 …'로.
 *  4) 배우자 별: 지금 대운(decadePartner — 그 간지), 해, 달(이어지는 달은 한 구간, 공망·버거운 달이면
 *     같은 꼬리).
 *  5) 앞으로 14일(days 가 있으면): 순한 날과 버거운 날 — 4차(r5): '가장 까칠한 날'에서 일주 충 날을
 *     빠뜨리고 하나뿐인 순한 날을 말하지 않았다. 머리엔 그 날들이 든 달의 판정과 끝('이번 주' 할 일이
 *     버거운 달 안이라는 걸 같은 줄에서 보게).
 * 달 행이 없으면 빈 배열.
 */
export function formatAtAGlance(
  rows: readonly GlanceRow[],
  locale: Locale,
  opts: {
    decadePartner?: string | null
    sky?: Partial<Record<Area, readonly GlanceSky[]>>
    days?: readonly GlanceDay[]
  } = {}
): string[] {
  const ko = locale === 'ko'
  type Month = Extract<GlanceRow, { kind: 'month' }>
  type Year = Extract<GlanceRow, { kind: 'year' }>
  const months = rows.filter((r): r is Month => r.kind === 'month')
  if (!months.length) return []
  const years = rows.filter((r): r is Year => r.kind === 'year')
  const isVoid = (r: GlanceRow) => r.rels.some((x) => x.kind === '공망')
  const weakWord = ko ? '새로 시작하기엔 약함' : 'weak for new starts'
  const lightWord = ko ? '약하게' : 'light'
  const nowWord = ko ? '지금' : 'now'
  const hardWord = ko ? '힘든 구간' : 'hard stretch'
  const paren = (xs: string[]) => (xs.length ? ` (${xs.join('; ')})` : '')
  const yearLabel = (r: Year) => (ko ? `${r.year}년 전체` : `year ${r.year}`)
  const tone = (r: GlanceRow) => judgeLuckRelations(r.rels, locale).tone
  const pressingMonthWord = ko ? '버거운 달' : 'pressing month'
  const pressingYearWord = ko ? '버거운 해' : 'pressing year'
  const nowIn = (i: number, j: number) =>
    months.slice(i, j + 1).some((m) => m.current) ? [nowWord] : []
  const out: string[] = []

  // 0) 해마다 — 판정과 그 이유(관계가 없는 해는 그렇다고).
  if (years.length)
    out.push(
      `${ko ? '해마다' : 'year by year'}: ${years
        .map((y) => {
          const j = judgeLuckRelations(y.rels, locale)
          const why = j.reasons.length
            ? j.reasons
            : [ko ? '돕는 것도 거스르는 것도 없음' : 'nothing helps or pushes against it']
          const tail = [...(y.current ? [nowWord] : []), ...why, ...(j.voidHit ? [weakWord] : [])]
          return `${y.year} ${TONE_WORD[j.tone][locale]} ${y.start}~${y.end}${paren(tail)}`
        })
        .join(' · ')}`
    )

  // 2) 힘든 구간을 먼저 셈 — 버거운 달 구간을, 사이에 낀 한 달(덜 버거운 달)을 건너 이어 붙인다.
  const tones = months.map(tone)
  const stretches: Array<{ i: number; j: number; between: number[] }> = []
  for (let i = 0; i < months.length; i++) {
    if (tones[i] !== 'pressing') continue
    let j = i
    const between: number[] = []
    for (;;) {
      if (j + 1 < months.length && tones[j + 1] === 'pressing') j++
      else if (
        j + 2 < months.length &&
        tones[j + 1] !== 'pressing' &&
        tones[j + 2] === 'pressing'
      ) {
        between.push(j + 1)
        j += 2
      } else break
    }
    if (j + 1 - i - between.length >= 2) stretches.push({ i, j, between })
    i = j
  }
  const stretchSpan = (st: { i: number; j: number }) =>
    glanceSpan(months[st.i].start, months[st.j].end)

  // 1) 달마다 — 같은 판정이 이어지는 구간(힘든 구간 안이면 그 힘든 구간 전체를 꼬리로).
  const runs: string[] = []
  for (let i = 0; i < months.length; ) {
    let j = i
    while (j + 1 < months.length && tones[j + 1] === tones[i]) j++
    const st = stretches.find((s) => s.i <= i && j <= s.j)
    const inside = st && !(st.i === i && st.j === j) ? [`${hardWord} ${stretchSpan(st)}`] : []
    runs.push(
      `${TONE_WORD[tones[i]][locale]} ${glanceSpan(months[i].start, months[j].end)}${paren([...nowIn(i, j), ...inside])}`
    )
    i = j + 1
  }
  out.push(`${ko ? '달마다' : 'month by month'}: ${runs.join(' · ')}`)

  if (stretches.length)
    out.push(
      `${ko ? '힘든 구간 (버거운 달; 사이에 낀 한 달도 구간 안)' : 'hard stretches (pressing months; one easier month between them stays inside the stretch)'}: ${stretches
        .map((st) => {
          const tail = [
            ...nowIn(st.i, st.j),
            ...st.between.map((k) => {
              const span = `${glanceSpan(months[k].start, months[k].end)} ${TONE_WORD[tones[k]][locale]}`
              return ko ? `${span}도 그 안` : `${span} inside it`
            }),
          ]
          return `${stretchSpan(st)}${paren(tail)}`
        })
        .join(' · ')}`
    )

  // 3) 영역별 — 해(들) 먼저, 그다음 달(이어지는 달은 꼬리가 같으면 한 구간).
  const yearTouches = years.map((r) => areaTouches(r.rels))
  const monthTouches = months.map((r) => areaTouches(r.rels))
  const helps = (t: AreaTouch | undefined) => t?.mark === 'warmth' || t?.mark === 'mixed'
  for (const area of GLANCE_AREAS) {
    const parts: string[] = []
    for (const mark of ['friction', 'mixed', 'warmth'] as const) {
      // 공망·버거운 달 꼬리는 온기·섞임 칸에만 — 시작 달을 고르는 칸이다(마찰 칸엔 이미 권하지 않는다).
      const tailOf = (r: GlanceRow, t: AreaTouch) => [
        ...(t.light ? [lightWord] : []),
        ...(mark !== 'friction' && tone(r) === 'pressing'
          ? [r.kind === 'year' ? pressingYearWord : pressingMonthWord]
          : []),
        ...(mark !== 'friction' && isVoid(r) ? [weakWord] : []),
      ]
      const items: string[] = []
      years.forEach((r, i) => {
        const t = yearTouches[i][area]
        if (t?.mark === mark)
          items.push(`${yearLabel(r)}${paren([...(r.current ? [nowWord] : []), ...tailOf(r, t)])}`)
      })
      for (let i = 0; i < months.length; i++) {
        const t = monthTouches[i][area]
        if (t?.mark !== mark) continue
        const tail = paren(tailOf(months[i], t))
        let j = i
        while (j + 1 < months.length) {
          const u = monthTouches[j + 1][area]
          if (u?.mark !== mark || paren(tailOf(months[j + 1], u)) !== tail) break
          j++
        }
        items.push(
          `${glanceSpan(months[i].start, months[j].end)}${paren([...nowIn(i, j), ...tailOf(months[i], t)])}`
        )
        i = j
      }
      if (items.length) parts.push(`${MARK_WORD[mark][locale]} ${items.join(', ')}`)
    }
    const sky = opts.sky?.[area] ?? []
    if (NO_HELP_AREAS.has(area)) {
      // 그 영역을 돕는 것(온기·섞임 — 달이나 그 달을 덮는 해)이 석 달 이상 없는 구간.
      const coverYears = (m: Month) =>
        years.flatMap((y, k) => (y.start <= m.start && m.start <= y.end ? [yearTouches[k]] : []))
      const helped = months.map(
        (m, i) => helps(monthTouches[i][area]) || coverYears(m).some((t) => helps(t[area]))
      )
      const gaps: string[] = []
      for (let i = 0; i < months.length; i++) {
        if (helped[i]) continue
        let j = i
        while (j + 1 < months.length && !helped[j + 1]) j++
        if (j - i + 1 >= NO_HELP_MIN_MONTHS) gaps.push(glanceSpan(months[i].start, months[j].end))
        i = j
      }
      if (gaps.length) parts.push(`${ko ? '도움 없음' : 'no help'} ${gaps.join(', ')}`)
      // 움직일 때 — 그 영역에 온기, 버거운 달이 아니고, 덮는 해가 그 영역에 마찰이 아닌 달.
      const isAct = (k: number) =>
        tones[k] !== 'pressing' &&
        monthTouches[k][area]?.mark === 'warmth' &&
        !coverYears(months[k]).some((t) => t[area]?.mark === 'friction')
      const actTail = (k: number): string[] => {
        const m = months[k]
        const bodies = [
          ...new Set(
            sky
              .filter((s) => (s.start ?? '') <= m.end && (s.end ?? '9999-12-31') >= m.start)
              .map((s) => s.body)
          ),
        ]
        return [
          ...(monthTouches[k][area]?.light ? [lightWord] : []),
          ...(isVoid(m) ? [weakWord] : []),
          ...(bodies.length ? [`${ko ? '하늘' : 'sky'} ${bodies.join(ko ? '·' : ' and ')}`] : []),
        ]
      }
      const acts: string[] = []
      for (let i = 0; i < months.length; i++) {
        if (!isAct(i)) continue
        const tail = paren(actTail(i))
        let j = i
        while (j + 1 < months.length && isAct(j + 1) && paren(actTail(j + 1)) === tail) j++
        acts.push(
          `${glanceSpan(months[i].start, months[j].end)}${paren([...nowIn(i, j), ...actTail(i)])}`
        )
        i = j
      }
      parts.push(
        `${ko ? '움직일 때' : 'act'} ${acts.length ? acts.join(', ') : ko ? '없음' : 'none'}`
      )
    }
    if (sky.length) parts.push(`${ko ? '하늘' : 'sky'} ${sky.map((s) => s.text).join(', ')}`)
    if (parts.length) out.push(`${areaWord(area, locale)}: ${parts.join(' · ')}`)
  }

  // 4) 배우자 별 — 지금 대운, 해, 달(이어지는 달은 공망 꼬리가 같으면 한 구간).
  const partner: string[] = []
  if (opts.decadePartner)
    partner.push(
      ko
        ? `대운 ${opts.decadePartner} (${nowWord})`
        : `ten-year cycle ${opts.decadePartner} (${nowWord})`
    )
  // 버거운 달·해 꼬리 — 짝이 눈에 들어와도 그 달 전체가 버거우면 그렇다고(r5: 일주 충 5월에 연락하라).
  const partnerTail = (r: GlanceRow) => [
    ...(tone(r) === 'pressing' ? [r.kind === 'year' ? pressingYearWord : pressingMonthWord] : []),
    ...(isVoid(r) ? [weakWord] : []),
  ]
  for (const y of years) if (y.partner) partner.push(`${yearLabel(y)}${paren(partnerTail(y))}`)
  for (let i = 0; i < months.length; i++) {
    if (!months[i].partner) continue
    const tail = paren(partnerTail(months[i]))
    let j = i
    while (
      j + 1 < months.length &&
      months[j + 1].partner &&
      paren(partnerTail(months[j + 1])) === tail
    )
      j++
    partner.push(
      `${glanceSpan(months[i].start, months[j].end)}${paren([...nowIn(i, j), ...partnerTail(months[i])])}`
    )
    i = j
  }
  if (partner.length) out.push(`${ko ? '배우자 별' : 'partner signs'}: ${partner.join(', ')}`)

  // 5) 앞으로 14일 — 순한 날과 버거운 날(섞임·잔잔함은 뺀다; 각 날의 공망 꼬리). 머리엔 그 날들이 든 달.
  const days = opts.days ?? []
  if (days.length) {
    const list = (t: LuckTone) =>
      days
        .filter((d) => d.tone === t)
        .map((d) => `${d.ymd}${paren(d.weak ? [weakWord] : [])}`)
        .join(', ')
    const dayParts = (['supportive', 'pressing'] as const)
      .map((t) => (list(t) ? `${TONE_WORD[t][locale]} ${list(t)}` : ''))
      .filter(Boolean)
    const inMonths = [
      ...new Set(
        days
          .map((d) => months.findIndex((m) => m.start <= d.ymd && d.ymd <= m.end))
          .filter((k) => k >= 0)
      ),
    ]
    const monthNote = inMonths
      .map((k, n) => {
        const word = MONTH_OF_TONE[tones[k]][locale]
        if (n === inMonths.length - 1 && n > 0) return ko ? `그다음 ${word}` : `then ${word}`
        return ko ? `${months[k].end}까지 ${word}` : `${word} through ${months[k].end}`
      })
      .join(', ')
    if (dayParts.length)
      out.push(
        `${ko ? `앞으로 ${days.length}일` : `next ${days.length} days`}${monthNote ? ` (${monthNote})` : ''}: ${dayParts.join(' · ')}`
      )
  }
  return out
}

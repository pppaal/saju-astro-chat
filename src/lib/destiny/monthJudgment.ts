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
 * 영역 말은 캘린더 근거 카드와 같은 AREA_WORD(일간 = 나, 일지 = 사랑과 사람, 월 = 일, 년 = 집과
 * 가족, 시 = 생각과 만들기) — 제품 안에서 같은 신호를 같은 말로 부른다.
 */
import type { LuckRelation, LuckRelationKind } from '@/lib/saju/currentUnse'
import { AREA_WORD } from '@/lib/calendar-engine/plain/dayCrossWords'
import type { Area } from '@/lib/destiny/yearReport/areas'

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

/** 관계가 닿는 삶의 영역 — 일간(천간 관계의 일주)만 '나', 일지는 사랑과 사람. */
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
  const words = areas.map((a) => AREA_WORD[a][locale])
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
 * '[버거움: 사랑과 사람에 흔들림; 일에 잔잔한 마찰]'. 공망이면 '; weak for new starts'.
 */
export function formatLuckJudgment(j: LuckJudgment, locale: Locale): string {
  const parts = [...j.reasons]
  if (j.voidHit) parts.push(locale === 'ko' ? '새로 시작하기엔 약함' : 'weak for new starts')
  const tone = TONE_WORD[j.tone][locale]
  return parts.length ? `[${tone}: ${parts.join('; ')}]` : `[${tone}]`
}

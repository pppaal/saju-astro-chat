/**
 * Day cross v2 — 하루의 사주 × 점성 한 줄을 *그날 사실*로만 고르는 규칙(순수 함수).
 *
 * 입력은 그날의 사실(dayFacts: 일주 × 본명 관계, 그날 십성, 그 현지 날짜 안에서 정확한 빠른 천체
 * 접촉)과 엔진이 이미 낸 그날 판정(톤·점수·상위 8 기여 신호)이다. 판정을 바꾸지 않고, 판정과 같은
 * 쪽을 가리키는 사실만 보여 준다. 두 체계가 같은 영역(areas.ts 다섯 영역)에 닿으면 'both' 지만,
 * 그건 '같은 곳을 가리킨다'는 서술이지 증거가 아니다 — 무작위로 하늘을 섞어도 39% 날에 겹친다
 * (cal3 cross-v2-spec §3.6). 그래서 겹침은 점수·배지·'확인' 문구에 쓰지 않는다.
 *
 * 규칙(spec §3):
 *  - 원하는 방향: positive → '+', caution → '−', mixed → 점수 50 이상이면 '+' 쪽, 아니면 '−' 쪽.
 *  - 사주 후보: 그날 일주 × 본명 기둥 관계(마찰 −1, 협력 +1 — 단 기신 오행을 만드는 합은 −1)와
 *    그날 십성(엔진 십성 줄 부호). 점성 후보: 정확한 접촉마다 본명 점의 영역(점 행), 점에 행이 없으면
 *    (천왕성·해왕성·명왕성) 시각을 알 때만 움직이는 천체의 홀사인 하우스.
 *  - 사주 리드 = 원하는 쪽을 가리키는 가장 센 사주 후보(엔진 상위 8 → 엔진 중요도 → 기본 가중치).
 *    점성 리드도 같은 규칙.
 *  - BOTH: 사주 리드의 영역에 허용 부호의 하늘 접촉이 닿고, 그 접촉이 엔진 상위 8 안일 때만(cal4
 *    plan §3 — 점수에 안 든 접촉으로 '둘 다'라고 하지 않는다). 십성 리드는 하우스와 만나지 않는다.
 *    상위 8 밖의 접촉만 닿으면 사주 쪽 split 으로 내려가고 그 접촉을 other 로 남긴다.
 *  - SPLIT: 아니면 한쪽을 보이고 다른 쪽 영역을 '왜' 패널에 적는다. 사주가 먼저(점수의 84%가
 *    사주) — 단 사주에 원하는 쪽이 없거나, 점성 리드만 엔진 상위 8 이면 점성.
 *  - ONLY: 다른 체계에 후보가 아예 없을 때. QUIET: 둘 다 없을 때.
 *  - 결(texture): BOTH 는 두 부호의 조합, 한쪽이면 그 부호. mixed 날에 기우는 쪽과 반대면 'mix'.
 *
 * 문구는 여기서 만들지 않는다 — plain/dayCrossWords.ts 가 읽을 때 렌더한다(단어를 바꿔도 엔진 버전
 * 을 올릴 필요가 없다).
 */
import {
  AREA_TABLE,
  AREAS,
  COOPERATIVE_KINDS,
  FRICTION_KINDS,
  TEN_GOD_KEY,
  areaOfHouse,
  areaOfPalace,
  areaOfPoint,
  areaOfTenGod,
  palaceOf,
  type Area,
  type Palace,
  type TenGodKey,
} from '@/lib/destiny/yearReport/areas'
import type { LuckRelation, LuckRelationKind } from '@/lib/saju/currentUnse'
import { SIX_HARMONY } from '@/lib/saju/relationTables'
import type { FiveElement } from '@/lib/saju/types'
import type { DayFacts } from '../dayFacts'
import type { ExactContact, MajorAspect } from '../exactContacts'
import type { DayContributor } from '../derivers/layeredScore'

export type Texture = '+' | '-' | 'mix' | '0'
export type Sign = -1 | 0 | 1
export type DayTone = 'positive' | 'mixed' | 'caution'
export type DayCrossCase = 'both' | 'splitSaju' | 'splitSky' | 'sajuOnly' | 'skyOnly' | 'quiet'
type Want = '+' | '-' | 'lean+' | 'lean-'

export interface SajuSide {
  side: 'saju'
  kind: 'touch' | 'theme'
  area: Area
  sign: Sign
  /** touch — 그날 일주 × 본명 관계. */
  relation?: LuckRelation
  palace?: Palace
  /** touch(합) — 합이 만드는 오행과 그 오행의 용신 역할. */
  formedElement?: FiveElement
  elementRole?: 'useful' | 'avoid' | 'neutral'
  /** touch(삼합) — 세 지지가 이미 원국에 다 있다(그날은 '완성'이 아니라 '합류'). */
  trioInChart?: boolean
  /** theme — 그날 십성(한국어 '정인'), 키, 엔진 십성 줄 polarity, 그날 천간 오행·본명 일간 오행. */
  tenGod?: string
  tenGodKey?: TenGodKey
  tenGodPolarity?: number
  dayElement?: FiveElement
  dayMasterElement?: FiveElement
  /** 엔진 상위 8 기여 신호 중 순위(0 = 1위). 아니면 null. */
  driverRank: number | null
}

export interface SkySide {
  side: 'sky'
  /** point — 본명 점의 영역 행 · house — 점에 행이 없어 움직이는 천체의 홀사인 하우스. */
  kind: 'point' | 'house'
  area: Area
  sign: Sign
  contact: ExactContact
  driverRank: number | null
}

export interface DayCross {
  case: DayCrossCase
  /** 보여 주는 영역. quiet 이면 null. */
  area: Area | null
  texture: Texture
  /** 판정이 원한 방향(mixed 는 기우는 쪽). */
  want: Want
  saju?: SajuSide
  sky?: SkySide
  /** split 날 — 보이지 않은 쪽의 리드(그 영역을 '왜' 패널에 적는다). */
  other?: SajuSide | SkySide
  /** quiet 날 — 그날 십성(테마 문장용). */
  theme?: SajuSide
  /**
   * 하루 단위 영역 근거(dayAreaEvidence) — 그날 사실만으로 다섯 영역에 실린 부호 합.
   * 예전 삶의 영역 줄(dayDomains)은 몇 달짜리 느린 트랜짓이 지배해 '일·건강'이 매일 −였다.
   * 근거가 있는 영역만, 영역 순서대로. 건강 영역은 없다.
   */
  areas?: DayAreaEvidence[]
}

export interface DayAreaEvidence {
  area: Area
  /** 사주 쪽 부호 실린 가중치 합(그날 일주 × 본명 관계 + 그날 십성). */
  saju: number
  /** 점성 쪽 부호 실린 가중치 합(그날 정확한 빠른 천체 접촉). */
  sky: number
  /** saju + sky 의 부호. */
  net: Sign
}

export interface DayCrossNatal {
  /** 본명 일간 천간('辛'). */
  dayMasterStem: string
  dayMasterElement: FiveElement
  yongsin: { primary: FiveElement; secondary?: FiveElement; avoid: readonly FiveElement[] }
  /** 출생시각·출생지를 알아 홀사인 하우스를 쓸 수 있나. */
  housesKnown: boolean
  /** 본명 지지(연·월·일·시 — 시각 미상이면 셋). 삼합이 이미 원국에 다 있는지 볼 때만 쓴다. */
  natalBranches?: readonly string[]
}

export interface DayCrossInput {
  facts: DayFacts
  natal: DayCrossNatal
  tone: DayTone
  /** 0–100 일 점수(월 안 상대). */
  score: number
  /** 그날 엔진 상위 8 기여 신호(topDayContributors). */
  drivers: readonly DayContributor[]
}

// ── 가중치(spec §3.3–3.4) ────────────────────────────────────────────
const KIND_W: Partial<Record<LuckRelationKind, number>> = {
  지지충: 3,
  지지삼합: 3,
  지지형: 2,
  원진: 2,
  천간충: 2,
  천간합: 2,
  지지육합: 2,
  반합: 2,
  지지해: 1,
  지지파: 1,
}
const PALACE_W: Record<Palace, number> = {
  dayStem: 1.0,
  dayBranch: 1.0,
  month: 0.9,
  year: 0.5,
  hour: 0.5,
}
const ASPECT_W: Record<MajorAspect, number> = {
  conjunction: 1.0,
  opposition: 1.0,
  square: 0.9,
  trine: 0.8,
  sextile: 0.6,
}
const TARGET_W: Record<string, number> = {
  Sun: 1.0,
  Moon: 1.0,
  Ascendant: 1.0,
  MC: 1.0,
  Venus: 0.9,
  Mars: 0.9,
  Mercury: 0.9,
  Jupiter: 0.8,
  Saturn: 0.8,
}
const TARGET_W_DEFAULT = 0.7

/** 엔진 형충회합 신호 이름의 접두(saju-hyeongchung.ts makeSignal name). */
const ENGINE_PREFIX: Partial<Record<LuckRelationKind, string>> = {
  지지충: '지지충',
  천간충: '천간충',
  지지형: '지지형',
  지지파: '파',
  지지해: '해',
  원진: '원진',
  지지육합: '육합',
  천간합: '천간합',
  반합: '반합',
  지지삼합: '삼합',
}
const PILLAR_KO: Record<string, string> = { year: '년주', month: '월주', day: '일주', time: '시주' }
/** 엔진 트랜짓 신호 이름의 어스펙트 기호(astro-transit.ts aspectSymbol). */
export const ASPECT_SYMBOL: Record<MajorAspect, string> = {
  conjunction: '☌',
  opposition: '☍',
  square: '□',
  trine: '△',
  sextile: '✶',
}

const STEM_ELEMENT: Record<string, FiveElement> = {
  甲: '목',
  乙: '목',
  丙: '화',
  丁: '화',
  戊: '토',
  己: '토',
  庚: '금',
  辛: '금',
  壬: '수',
  癸: '수',
}

const sgn = (x: number): Sign => (x > 0 ? 1 : x < 0 ? -1 : 0)
const HANJA = /[一-鿿]/gu

interface Cand {
  c: SajuSide | SkySide
  w: number
  imp: number
}

/** 합이 만드는 오행 — 천간합 化·반합·삼합은 관계에, 육합은 relationTables.SIX_HARMONY(SSOT, 午未=토). */
export function formedElementOf(r: LuckRelation): FiveElement | undefined {
  if (r.kind === '지지육합') {
    const hit = SIX_HARMONY.find(
      (h) =>
        (h.pair[0] === r.luckChar && h.pair[1] === r.natalChar) ||
        (h.pair[1] === r.luckChar && h.pair[0] === r.natalChar)
    )
    return hit?.element
  }
  return r.extra?.element
}

/**
 * 엔진 형충회합 신호(이름 · id)가 그 관계에서 나왔나 — 이름으로 대응(구조화 근거는 월 셀 캐시에서
 * 빠진다). id 에 기둥이 있으면(`saju.hyeongchung.<종류>.<날짜>.<기둥>.<글자>`) 그 기둥이어야 한다.
 */
export function relationMatchesSignal(
  r: LuckRelation,
  d: { name: string; id?: string; source?: string }
): boolean {
  const prefix = ENGINE_PREFIX[r.kind]
  if (!prefix) return false
  if ((d.source !== undefined && d.source !== 'saju') || !d.name.startsWith(`${prefix} `))
    return false
  const head = d.name.split(' (')[0]
  const chars = new Set(head.match(HANJA) ?? [])
  if (!chars.has(r.luckChar)) return false
  if (r.kind !== '지지삼합' && !chars.has(r.natalChar)) return false
  // 기둥 라벨이 있는 관계(충·형·파·해·원진·육합)는 같은 기둥이어야 한다. 합 · 삼합처럼 여러
  // 기둥에 걸치는 관계는 기둥을 보지 않는다(라벨 · id 모두).
  const multi = r.kind === '천간합' || r.kind === '반합' || r.kind === '지지삼합'
  if (multi) return true
  const label = /\((.)(.)?주\)/u.exec(d.name)
  if (label && PILLAR_KO[r.natalPillar] !== label[0].slice(1, -1)) return false
  const idPillar = d.id?.startsWith('saju.hyeongchung.') ? d.id.split('.')[4] : undefined
  if (idPillar && idPillar in PILLAR_KO && idPillar !== r.natalPillar) return false
  return true
}

/** 관계 → 엔진 상위 8 안의 같은 형충회합 신호. */
function driverOfRelation(
  r: LuckRelation,
  drivers: readonly DayContributor[]
): { rank: number; d: DayContributor } | null {
  for (let i = 0; i < drivers.length; i++) {
    if (relationMatchesSignal(r, drivers[i])) return { rank: i, d: drivers[i] }
  }
  return null
}

/** 접촉 → 엔진 상위 8 안의 같은 트랜짓 신호(이름 'Moon △ Venus'). */
export function driverOfContact(
  e: ExactContact,
  drivers: readonly DayContributor[]
): { rank: number; d: DayContributor } | null {
  const name = `${e.body} ${ASPECT_SYMBOL[e.aspect]} ${e.target}`
  for (let i = 0; i < drivers.length; i++) {
    if (drivers[i].source === 'astro' && drivers[i].name === name) return { rank: i, d: drivers[i] }
  }
  return null
}

/** 삼합의 세 지지가 이미 본명 원국에 모두 있나(본명 지지를 모르면 false). */
function trioAlreadyInChart(r: LuckRelation, natal: DayCrossNatal): boolean {
  const trio = r.extra?.trio
  const mine = natal.natalBranches
  if (!trio || !mine?.length) return false
  return trio.every((b) => mine.includes(b))
}

function sajuCandidates(input: DayCrossInput): { touches: Cand[]; theme: Cand } {
  const { facts, natal, drivers } = input
  const avoid = new Set(natal.yongsin.avoid)
  const useful = new Set(
    [natal.yongsin.primary, natal.yongsin.secondary].filter(Boolean) as FiveElement[]
  )
  const touches: Cand[] = []
  for (const r of facts.relations) {
    if (!COOPERATIVE_KINDS.has(r.kind) && !FRICTION_KINDS.has(r.kind)) continue
    const w0 = KIND_W[r.kind]
    if (w0 === undefined) continue
    const palace = palaceOf(r)
    const el = COOPERATIVE_KINDS.has(r.kind) ? formedElementOf(r) : undefined
    const sign: Sign = FRICTION_KINDS.has(r.kind) ? -1 : el && avoid.has(el) ? -1 : 1
    const m = driverOfRelation(r, drivers)
    touches.push({
      c: {
        side: 'saju',
        kind: 'touch',
        area: areaOfPalace(palace),
        sign,
        relation: r,
        palace,
        ...(el
          ? {
              formedElement: el,
              elementRole: avoid.has(el) ? 'avoid' : useful.has(el) ? 'useful' : 'neutral',
            }
          : {}),
        ...(r.kind === '지지삼합' && trioAlreadyInChart(r, natal) ? { trioInChart: true } : {}),
        driverRank: m ? m.rank : null,
      },
      w: w0 * PALACE_W[palace],
      imp: m ? m.d.importance : 0,
    })
  }
  const tg = facts.tenGod
  const key = TEN_GOD_KEY[tg]
  const pol = facts.tenGodPolarity
  const name = `${facts.pillar.stem}${facts.pillar.branch} (${tg})`
  const rank = drivers.findIndex((d) => d.name === name)
  const theme: Cand = {
    c: {
      side: 'saju',
      kind: 'theme',
      area: key ? areaOfTenGod(key) : 'you',
      sign: sgn(pol),
      tenGod: tg,
      ...(key ? { tenGodKey: key } : {}),
      tenGodPolarity: pol,
      ...(STEM_ELEMENT[facts.pillar.stem] ? { dayElement: STEM_ELEMENT[facts.pillar.stem] } : {}),
      dayMasterElement: natal.dayMasterElement,
      driverRank: rank >= 0 ? rank : null,
    },
    w: Math.abs(pol) / 3,
    imp: rank >= 0 ? drivers[rank].importance : 0,
  }
  return { touches, theme }
}

function skyCandidates(input: DayCrossInput): Cand[] {
  const out: Cand[] = []
  for (const e of input.facts.contacts) {
    const a = areaOfPoint(e.target, e.aspect)
    const m = driverOfContact(e, input.drivers)
    const base =
      ASPECT_W[e.aspect] *
      (TARGET_W[e.target] ?? TARGET_W_DEFAULT) *
      (e.body === 'Moon' ? 1.0 : 1.2)
    const common = { sign: sgn(e.polarity), contact: e, driverRank: m ? m.rank : null }
    const imp = m ? m.d.importance : 0
    if (a) {
      out.push({ c: { side: 'sky', kind: 'point', area: a, ...common }, w: base, imp })
    } else if (input.natal.housesKnown && e.house) {
      out.push({
        c: { side: 'sky', kind: 'house', area: areaOfHouse(e.house), ...common },
        w: base * 0.5,
        imp,
      })
    }
  }
  return out
}

function wantOf(tone: DayTone, score: number): Want {
  if (tone === 'positive') return '+'
  if (tone === 'caution') return '-'
  return score >= 50 ? 'lean+' : 'lean-'
}

function allowed(sign: Sign, want: Want): boolean {
  if (want === '+') return sign >= 0
  if (want === '-') return sign <= 0
  return true
}

function directionOk(sign: Sign, want: Want): boolean {
  return (
    ((want === '+' || want === 'lean+') && sign > 0) ||
    ((want === '-' || want === 'lean-') && sign < 0)
  )
}

function pairTexture(a: Sign, b: Sign): Texture {
  if (a >= 0 && b >= 0 && (a > 0 || b > 0)) return '+'
  if (a <= 0 && b <= 0 && (a < 0 || b < 0)) return '-'
  if (a === 0 && b === 0) return '0'
  return 'mix'
}

function texOk(tex: Texture, want: Want): boolean {
  if (want === '+') return tex === '+' || tex === '0'
  if (want === '-') return tex === '-' || tex === '0'
  return true
}

function texPref(tex: Texture, want: Want): number {
  if (want === '+' || want === 'lean+') {
    return { '+': 3, mix: want === 'lean+' ? 2 : 0, '0': 1, '-': 0 }[tex]
  }
  return { '-': 3, mix: want === 'lean-' ? 2 : 0, '0': 1, '+': 0 }[tex]
}

/** 후보 순위 키 — 엔진 상위 8 → 엔진 중요도 → 기본 가중치(사전식). */
function candKey(x: Cand): number[] {
  return [x.c.driverRank !== null ? 1 : 0, x.imp, x.w]
}

/** a > b (사전식) */
function gt(a: number[], b: number[]): boolean {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] ?? 0
    const y = b[i] ?? 0
    if (x !== y) return x > y
  }
  return false
}

/** 첫 최댓값(같으면 앞선 후보) — 결정론. */
function maxBy<T>(xs: readonly T[], key: (x: T) => number[]): T | null {
  let best: T | null = null
  let bestKey: number[] = []
  for (const x of xs) {
    const k = key(x)
    if (best === null || gt(k, bestKey)) {
      best = x
      bestKey = k
    }
  }
  return best
}

function leadOf(cands: readonly Cand[], want: Want): Cand | null {
  let d = cands.filter((x) => directionOk(x.c.sign, want))
  if (d.length === 0 && (want === 'lean+' || want === 'lean-'))
    d = cands.filter((x) => x.c.sign !== 0)
  if (d.length === 0) d = cands.filter((x) => allowed(x.c.sign, want))
  return maxBy(d, candKey)
}

function signTexture(sign: Sign): Texture {
  return sign > 0 ? '+' : sign < 0 ? '-' : '0'
}

/** mixed 날 — 기우는 쪽과 반대 결이면 'mix'(반대 방향을 말하지 않는다). */
function leanGuard(tex: Texture, want: Want): Texture {
  if ((want === 'lean+' && tex === '-') || (want === 'lean-' && tex === '+')) return 'mix'
  return tex
}

const round2 = (x: number) => Math.round(x * 100) / 100

/**
 * 하루 단위 영역 근거 — 그날 사실(일주 × 본명 관계, 그날 십성, 그날 정확한 접촉)을 다섯 영역에
 * 부호 실린 기본 가중치로 더한다. 판정(톤)과 무관한 원자료라 시트의 '영역' 줄이 이걸 쓴다.
 */
export function dayAreaEvidence(
  input: Pick<DayCrossInput, 'facts' | 'natal'> & { drivers?: readonly DayContributor[] }
): DayAreaEvidence[] {
  const full: DayCrossInput = {
    facts: input.facts,
    natal: input.natal,
    tone: 'mixed',
    score: 50,
    drivers: input.drivers ?? [],
  }
  const { touches, theme } = sajuCandidates(full)
  const sky = skyCandidates(full)
  const acc = new Map<Area, { saju: number; sky: number }>()
  const add = (area: Area, key: 'saju' | 'sky', v: number) => {
    const row = acc.get(area) ?? { saju: 0, sky: 0 }
    row[key] += v
    acc.set(area, row)
  }
  for (const x of [...touches, theme]) if (x.c.sign !== 0) add(x.c.area, 'saju', x.c.sign * x.w)
  for (const x of sky) if (x.c.sign !== 0) add(x.c.area, 'sky', x.c.sign * x.w)
  const out: DayAreaEvidence[] = []
  for (const area of AREAS) {
    const row = acc.get(area)
    if (!row) continue
    const saju = round2(row.saju)
    const skyW = round2(row.sky)
    out.push({ area, saju, sky: skyW, net: sgn(round2(saju + skyW)) })
  }
  return out
}

/** 하루의 사주 × 점성 한 줄 — spec §3.5. */
export function buildDayCross(input: DayCrossInput): DayCross {
  const cross = pickDayCross(input)
  const areas = dayAreaEvidence(input)
  return areas.length > 0 ? { ...cross, areas } : cross
}

function pickDayCross(input: DayCrossInput): DayCross {
  const want = wantOf(input.tone, input.score)
  const { touches, theme } = sajuCandidates(input)
  const S = [...touches, theme]
  const K = skyCandidates(input)
  const Kok = K.filter((k) => allowed(k.c.sign, want))
  const ls = leadOf(S, want)
  const lk = leadOf(K, want)

  // 사주 리드의 영역에 닿는 하늘 접촉 — 결이 원하는 쪽에 가까운 것 → 점 행 → 엔진 기여 → 가중치.
  // 'both' 는 그 접촉이 그날 점수의 상위 8 안에 들 때만(cal4 plan §3): 점수에 안 든 접촉으로
  // '둘 다'라고 말하면 카드('점성에서: 아무것도 안 셌다')와 어긋난다. 들지 않으면 사주 쪽 문장으로
  // 내려가고, 그 접촉은 other 로 남아 '왜' 패널의 'Where each one lands' 가 쓴다.
  let overlap: SkySide | null = null
  if (ls) {
    let best: { k: Cand; tex: Texture; key: number[] } | null = null
    if (allowed(ls.c.sign, want)) {
      for (const k of Kok) {
        if (k.c.area !== ls.c.area) continue
        if (ls.c.kind === 'theme' && k.c.kind === 'house') continue
        const tex = pairTexture(ls.c.sign, k.c.sign)
        if (!texOk(tex, want)) continue
        // 상위 8 안의 접촉이 먼저 — 같은 영역에 센 접촉이 있으면 그것으로 'both'.
        const key = [
          k.c.driverRank !== null ? 1 : 0,
          texPref(tex, want),
          k.c.kind === 'point' ? 1 : 0,
          ...candKey(k),
        ]
        if (!best || gt(key, best.key)) best = { k, tex, key }
      }
    }
    if (best && best.k.c.driverRank !== null) {
      return {
        case: 'both',
        area: ls.c.area,
        texture: leanGuard(best.tex, want),
        want,
        saju: ls.c as SajuSide,
        sky: best.k.c as SkySide,
      }
    }
    if (best) overlap = best.k.c as SkySide
  }

  if ((touches.length === 0 && K.length === 0) || (!ls && !lk)) {
    return { case: 'quiet', area: null, texture: '0', want, theme: theme.c as SajuSide }
  }

  // 겹치지 않는 날 — 판정과 맞는 쪽을 보인다. 점수가 대부분 사주라 사주가 먼저.
  const useSky =
    !ls ||
    (ls.c.sign === 0 && lk !== null && lk.c.sign !== 0) ||
    (lk !== null && lk.c.driverRank !== null && ls.c.driverRank === null)
  const lead = useSky && lk ? lk : (ls as Cand)
  const otherHas = lead.c.side === 'saju' ? K.length > 0 : touches.length > 0
  const otherLead =
    lead.c.side === 'saju' ? (overlap && lead === ls ? { c: overlap, w: 0, imp: 0 } : lk) : ls
  const c: DayCrossCase = otherHas
    ? lead.c.side === 'saju'
      ? 'splitSaju'
      : 'splitSky'
    : lead.c.side === 'saju'
      ? 'sajuOnly'
      : 'skyOnly'
  return {
    case: c,
    area: lead.c.area,
    texture: leanGuard(signTexture(lead.c.sign), want),
    want,
    ...(lead.c.side === 'saju' ? { saju: lead.c as SajuSide } : { sky: lead.c as SkySide }),
    ...(otherLead && otherHas ? { other: otherLead.c } : {}),
  }
}

/** 영역 순서 — 표시·테스트용 재노출. */
export { AREAS, AREA_TABLE }

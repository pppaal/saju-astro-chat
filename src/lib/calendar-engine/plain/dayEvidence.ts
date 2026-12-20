/**
 * 'Why this mark' — 그날 점수의 상위 8 신호(topDayContributors)를 같은 뜻끼리 묶어 쉬운 말로
 * 보이는 근거 카드와 'Why this day?' 접힘(cal4 plan §1–3, 프로토타입 rules.mjs 의 TypeScript 판).
 *
 * 판단을 새로 하지 않는다 — 점수에 들어간 8 신호를 그대로 묶을 뿐이다:
 *  - 묶음: 그날 천간 주제 + 천간 오행 흐름 + 같은 오행의 지지 흐름 + 도움 받는 날의 인성 패턴 +
 *    본명 일간과의 천간 관계는 한 묶음(stem). 다른 오행의 지지 흐름은 따로. 같은 본명 기둥과의
 *    관계는 한 묶음(부호가 섞이면 'Lift and pull' push-pull). 그다음 신살 · 12운성 · 시진 칸 ·
 *    점성 항목마다 한 묶음.
 *  - 크기 띠: 묶음의 중요도 합으로 Big ≥ 4 · Medium ≥ 2.5 · Small(순위가 아니라 고정 띠).
 *  - 판정(verdict)은 표시에서 오고, 부호 합과 맞아야 한다(verdictOk — 테스트가 본다). 중간 표시
 *    (Uneven · Ordinary)는 합이 프로토타입 문장과 맞지 않는 날이 많아서(실제 엔진 셋 중 하나쯤)
 *    합에 맞는 문장으로 내려간다: swingSmall · liftsMid · pullsMid.
 *  - 사주 줄은 많아야 둘: 그날 문장의 사주 사실, 그다음 그날의 1위(다르면) · 이기는 쪽의 큰
 *    묶음 · 맞서는 쪽. 들쭉날쭉 · 보통 날은 반대쪽(첫 줄이 이미 push-pull 이면 그다음 큰 것).
 *  - 점성 줄: 상위 8 안의 가장 높은 점성 항목, 없으면 null('Nothing from astrology counted').
 *  - 몫: 상위 8 중요도를 source 로 나눈 사주 몫 × 10(점성이 셌으면 1–9) — 카드와 접힘이 같은
 *    문자열을 쓴다. 출생시각 미상이면 빠른 천체끼리(태양 · 수성 · 금성 · 화성 ↔ 같은 넷)의
 *    접촉은 'Also in the planets' 에서 뺀다(그날 사실로 말할 수 없다).
 *
 * 순수 함수 — 시계를 읽지 않는다. 같은 입력이면 같은 출력.
 */
import type { AppLocale } from '@/i18n/localeSwitch'
import {
  areaOfHouse,
  areaOfPoint,
  COOPERATIVE_KINDS,
  type Area,
} from '@/lib/destiny/yearReport/areas'
import type { LuckRelation, LuckRelationKind } from '@/lib/saju/currentUnse'
import type { FiveElement } from '@/lib/saju/types'
import type { ActiveSignal } from '../types'
import type { DayFacts } from '../dayFacts'
import type { ExactContact } from '../exactContacts'
import type { DayContributor } from '../derivers/layeredScore'
import { ordinalEn } from '../ordinal'
import {
  ASPECT_SYMBOL,
  formedElementOf,
  relationMatchesSignal,
  type DayCross,
  type SajuSide,
  type SkySide,
} from './dayCross'
import {
  ANIMAL,
  AREA_WORD,
  ELEMENT_WORD,
  REL_EN,
  REL_HANJA,
  REL_ROMAN,
  STEM_ELEMENT,
  TEN_GOD_EN,
  TEN_GOD_ROMAN,
  THEME_BY_TEN_GOD,
  approxContact,
  clock,
  josa,
  partOfDay,
  stemWords,
  zoneCity,
  PERSONAL_POINTS,
} from './dayCrossWords'
import {
  AGREE_AREA,
  ASPECT_VERB,
  BASE,
  BODY,
  BODY_OF_KO,
  ASPECT_TECH_EN,
  POINT_TECH_EN,
  LOT,
  LOT_KO,
  MARKER,
  OPPOSITE_POINT,
  PATTERN,
  POINT,
  STAGE,
  STAGE_ALIAS,
  SKY_EVENT,
  STANDS_FOR,
  ZONE_WORD,
  astroMoreWords,
  astroSkyMoreWords,
  hoursWaysWords,
  markerKey,
  patternKey,
  shareWords,
  waysWords,
  becauseShortWords,
  becauseWords,
  wordCount,
  type BecausePhrase,
} from './dayEvidenceWords'
import { BAL_SCALE, barWidth, tagWords } from './plainWords'
import { roundedClock, type SmootherHoursMode } from './smootherHours'
import type { DayKind, PlainEvidence, PlainReason, PlainRow, ReasonTag } from './plainTypes'

type PillarKind = 'year' | 'month' | 'day' | 'time'

/** 본명에서 근거 카드가 쓰는 것만(본명-순수). */
export interface EvidenceNatal {
  dayMasterElement: FiveElement
  yongsin: { primary: FiveElement; secondary?: FiveElement; avoid: readonly FiveElement[] }
  /** 본명 기둥별 지지 — 시각 미상이면 time 없음. */
  branches: { year: string; month: string; day: string; time?: string }
  timeUnknown: boolean
  /** 출생시각 · 출생지를 알아 홀사인 하우스를 쓸 수 있나. */
  housesKnown: boolean
}

export interface DayEvidenceInput {
  /** 그날 점수 상위 8(topDayContributors — 점수 순서 그대로). */
  drivers: readonly DayContributor[]
  /** 그날 셀 신호(evidence.module · 시진 창 필드를 읽는다). */
  signals: readonly ActiveSignal[]
  facts: DayFacts | null | undefined
  cross: DayCross | null | undefined
  natal: EvidenceNatal
  mark: DayKind
  locale: AppLocale
  /** 날짜 · 시각 기준 존 — almanac 접힘 의 'exact 1:20 pm Seoul time'. */
  timeZone: string
  /**
   * 시진 칸을 시각으로 말해도 되나(smootherHours 와 같은 모드). 'dependsOnHour' — 출생시각 미상이고
   * 도움 되는 오행이 시각에 기대서, 어느 칸이 수월한지 모른다 → 카드 · 접힘 · almanac 접힘 에서
   * 시각을 빼고 'the hours depend on your birth time' 으로. 기본 'show'.
   */
  hoursMode?: SmootherHoursMode
}

export interface DayEvidenceResult {
  ev: PlainEvidence
  /** 그날 문장의 사주 사실이 push-pull 이고 그 합이 리드 부호와 반대 — 문장 경향을 'mix' 로. */
  leadPushPull: boolean
  /** almanac 접힘 — 묶음마다 한 줄(키 = 묶음 키). KO 는 한자 · 한글 용어, EN 은 쉬운 말만. */
  details: PlainRow[]
  /** 판정이 부호 합과 맞나(테스트용). */
  verdictOk: boolean
}

type Sign = -1 | 0 | 1
const sgn = (x: number): Sign => (x > 0 ? 1 : x < 0 ? -1 : 0)
const round2 = (x: number) => Math.round(x * 100) / 100
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s)
const tr = <T extends { en: string; ko: string }>(x: T, L: AppLocale) => x[L]

const GEN: Readonly<Record<FiveElement, FiveElement>> = {
  목: '화',
  화: '토',
  토: '금',
  금: '수',
  수: '목',
}
const CTRL: Readonly<Record<FiveElement, FiveElement>> = {
  목: '토',
  토: '수',
  수: '화',
  화: '금',
  금: '목',
}
const KO_EL: Readonly<Record<string, FiveElement>> = {
  목: '목',
  화: '화',
  토: '토',
  금: '금',
  수: '수',
}
type ElRel = 'same' | 'feeds' | 'reins' | 'drains' | 'shapes'
/** a 가 b 에게 — 같다 · 북돋는다(a 生 b) · 다잡는다(a 剋 b) · b 가 a 를 북돋는다 · b 가 a 를 다잡는다. */
function relOf(a: FiveElement, b: FiveElement): ElRel {
  if (a === b) return 'same'
  if (GEN[a] === b) return 'feeds'
  if (CTRL[a] === b) return 'reins'
  if (GEN[b] === a) return 'drains'
  return 'shapes'
}

type Family = 'clash' | 'rub' | 'pair' | 'team'
const KIND_FAMILY: Partial<Record<LuckRelationKind, Family>> = {
  지지충: 'clash',
  천간충: 'clash',
  지지형: 'rub',
  지지해: 'rub',
  지지파: 'rub',
  원진: 'rub',
  지지육합: 'pair',
  천간합: 'pair',
  반합: 'team',
  지지삼합: 'team',
}
const VERB: Readonly<Record<Family, { en: string; ko: string }>> = {
  clash: { en: 'pulls against', ko: '부딪혀요' },
  rub: { en: 'rubs against', ko: '어긋나요' },
  pair: { en: 'pairs with', ko: '짝을 이뤄요' },
  team: { en: 'teams up with', ko: '손을 잡아요' },
}
/**
 * 'Why:' 문장 속 꼴 — 'the Ox day set against …' · '… 부딪히는 소의 날'. 'pulling against … is a
 * big pull' 처럼 pull 을 두 번 말하지 않게 'set against'.
 */
const VERB_ADN: Readonly<Record<Family, { en: string; ko: string }>> = {
  clash: { en: 'set against', ko: '부딪히는' },
  rub: { en: 'rubbing against', ko: '어긋나는' },
  pair: { en: 'pairing with', ko: '짝을 이루는' },
  team: { en: 'teaming up with', ko: '손을 잡는' },
}
/**
 * 짧은 이름 — 'a standoff with your birth-day Goat'. 첫 화면 문장이라 'clash' 를 쓰지 않는다(카드
 * 캡션처럼 — 리뷰 M6).
 */
const VERB_NOUN: Readonly<Record<Family, string>> = {
  clash: 'a standoff',
  rub: 'friction',
  pair: 'a pairing',
  team: 'a team-up',
}
const PILLAR_AREA: Readonly<Record<PillarKind, Area>> = {
  year: 'home',
  month: 'work',
  day: 'people',
  time: 'making',
}
/** 'birth-year'(형용사) · 'birth year'(명사). */
const PILLAR_WORD: Readonly<Record<PillarKind, { en: string; ko: string; noun: string }>> = {
  year: { en: 'birth-year', ko: '태어난 해의', noun: 'birth year' },
  month: { en: 'birth-month', ko: '태어난 달의', noun: 'birth month' },
  day: { en: 'birth-day', ko: '태어난 날의', noun: 'birth day' },
  time: { en: 'birth-hour', ko: '태어난 시의', noun: 'birth hour' },
}
const PILLAR_TECH: Readonly<Record<PillarKind, string>> = {
  year: 'natal year pillar',
  month: 'natal month pillar',
  day: 'natal day pillar',
  time: 'natal hour pillar',
}
const STEM_RE = /^[甲乙丙丁戊己庚辛壬癸]$/u
const HANJA_STEM = /[甲乙丙丁戊己庚辛壬癸]/u
const TEN_GOD_HANJA: Readonly<Record<string, string>> = {
  정인: '正印',
  편인: '偏印',
  정관: '正官',
  편관: '偏官',
  비견: '比肩',
  겁재: '劫財',
  정재: '正財',
  편재: '偏財',
  식신: '食神',
  상관: '傷官',
}
/** 정확한 접촉을 계산하는 본명 점(exactContacts) — 시각 미상이면 달 · 상승점 · MC 는 없다. */
const EXACT_TARGETS = new Set([
  'Sun',
  'Moon',
  'Mercury',
  'Venus',
  'Mars',
  'Jupiter',
  'Saturn',
  'Uranus',
  'Neptune',
  'Pluto',
  'Ascendant',
  'MC',
])
const FAST = new Set(['Moon', 'Sun', 'Mercury', 'Venus', 'Mars'])
const DAY_LAYERS = new Set(['daily', 'hourly', 'instant'])

interface Member {
  d: DayContributor
  rank: number
  signed: number
  /** 'Counted N ways' 의 한 조각. */
  desc: string
}

interface Group {
  key: string
  system: 'saju' | 'astrology'
  members: Member[]
  // 묶은 뒤
  sign: Sign | 'mixed'
  net: number
  imp: number
  ranks: number[]
  label: string
  long: string
  card?: string
  mean?: string
  when?: string
  /** 'Where each one lands' 의 영역(점성) · 문장 사실 찾기(사주). */
  area?: Area | null
  details: string
  // 묶음별 자료
  rels?: LuckRelation[]
  combo?: LuckRelation
  el?: FiveElement
  contact?: ExactContact
  body?: string
  /** 누구에게나 같은 하늘의 일(밝은 별 · 빈 달 · 택일) — 내 차트와의 접촉이 아니다. */
  sky?: boolean
  /** 시간 칸이 여럿('windows') — 'Why:' 문장의 동사 수. */
  many?: boolean
}

interface HourDetail {
  hourStem?: string
  hourBranch?: string
  clockStart?: string
  clockEnd?: string
  /** 자정에서 나뉜 조각의 그날 안 구간('00:00'–'01:53' · '23:53'–'24:00') — segment 가 있을 때만. */
  pieceStart?: string
  pieceEnd?: string
  segment?: string
}

const hhmmMin = (hhmm: string): number => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5))

/**
 * 시진 칸의 *그날 안* 구간 — 자정에서 나뉜 조각은 pieceStart–pieceEnd, 아니면 시진 창 그대로
 * (smootherHourBlocks 와 같은 규칙). clockStart–clockEnd 는 그 조각이 속한 시진 한 번이라 자정 직후
 * 조각('early')은 전날 밤 23:53 에 시작해 문자열로 정렬하면 그날 밤 끝에 붙는다(cal6 F1).
 */
function inDayWindow(w: HourDetail): [string, string] | null {
  const a = w.segment && w.pieceStart ? w.pieceStart : w.clockStart
  const b = w.segment && w.pieceEnd ? w.pieceEnd : w.clockEnd
  return a && b ? [a, b] : null
}

const sameRel = (a: LuckRelation, b: LuckRelation) =>
  a.kind === b.kind &&
  a.luckChar === b.luckChar &&
  a.natalChar === b.natalChar &&
  a.natalPillar === b.natalPillar

/** 'Moon △ Venus' · 'Moon ☌ True Node' → [body, symbol, target]. */
function splitTransit(name: string): [string, string, string] | null {
  const m = /^(\S+) (\S) (.+)$/u.exec(name)
  return m ? [m[1], m[2], m[3]] : null
}

/** 엔진 점성 이름 → EN 접힘 말('Moon □ Lilith' → 'Moon square Lilith'). 영어로 못 바꾸면 일반 말. */
function astroNameEn(name: string): string {
  const t = splitTransit(name)
  const s = t
    ? `${t[0]} ${ASPECT_TECH_EN[t[1]] ?? 'in aspect with'} ${POINT_TECH_EN[t[2]] ?? t[2]}`
    : name
  return /^[\x20-\x7E]+$/.test(s) ? s : 'A planet contact'
}

export function buildDayEvidence(input: DayEvidenceInput): DayEvidenceResult {
  const { drivers, facts, cross, natal, locale: L } = input
  const tu = natal.timeUnknown
  const sigById = new Map(input.signals.map((s) => [s.id, s]))
  const city = zoneCity(input.timeZone, L)
  const el = (e: FiveElement | undefined) => (e ? ELEMENT_WORD[e][L] : '')
  const animal = (b: string | undefined) => (b ? (ANIMAL[b]?.[L] ?? b) : '')
  const DMel = natal.dayMasterElement
  const DM = el(DMel)
  const helps = new Set(
    [natal.yongsin.primary, natal.yongsin.secondary].filter(Boolean) as FiveElement[]
  )
  const hard = new Set(natal.yongsin.avoid)
  const role = (e: FiveElement): string | null =>
    helps.has(e)
      ? L === 'ko'
        ? '내 차트에 도움이 돼요'
        : 'helps your chart'
      : hard.has(e)
        ? L === 'ko'
          ? '내 차트가 다루기 어려워요'
          : 'is harder for your chart'
        : null
  const neutralRole = L === 'ko' ? '내 차트에 중립이에요' : 'is neutral for your chart'
  /** ', but Wood is harder for your chart' · '. 물은 내 차트에 도움이 돼요' — 중립이면 붙이지 않는다. */
  const roleClause = (e: FiveElement): string => {
    const r = role(e)
    if (!r) return ''
    if (L === 'ko') return ` (${josa(el(e), '은', '는')} ${r})`
    return `, ${hard.has(e) ? 'but' : 'and'} ${el(e)} ${r}`
  }
  /** 이름 뒤에 역할 — 이름에 이미 'but' 이 있으면 괄호로(‘… but also reins it in, but …’ 방지). */
  const withRole = (label: string, e: FiveElement): string => {
    const c = roleClause(e)
    if (!c || L === 'ko' || !/ but /.test(label)) return `${label}${c}`
    return `${label} (${el(e)} ${role(e)})`
  }

  const pillar = facts?.pillar ?? { stem: '', branch: '' }
  const dayStemEl = STEM_ELEMENT[pillar.stem]
  const dayBranchEl = KO_EL[branchElement(pillar.branch)]
  const dayAnimal = animal(pillar.branch)
  const stemRel: ElRel | null = dayStemEl ? relOf(dayStemEl, DMel) : null
  const isResourceDay = stemRel === 'feeds'
  const tenGod = facts?.tenGod ?? ''
  const theme = THEME_BY_TEN_GOD[tenGod]?.[L] ?? ''

  // ── 1. 상위 8 → 묶음 ──
  const groups = new Map<string, Group>()
  const add = (key: string, m: Member, extra: Partial<Group> = {}) => {
    let g = groups.get(key)
    if (!g) {
      g = {
        key,
        system: key.startsWith('astro:') ? 'astrology' : 'saju',
        members: [],
        sign: 0,
        net: 0,
        imp: 0,
        ranks: [],
        label: '',
        long: '',
        details: '',
        ...extra,
      }
      groups.set(key, g)
    }
    g.members.push(m)
    return g
  }
  const relations = facts?.relations ?? []
  const relUsed = new Set<number>()
  const relFor = (d: DayContributor): LuckRelation | null => {
    const i = relations.findIndex((r, ri) => !relUsed.has(ri) && relationMatchesSignal(r, d))
    if (i < 0) return null
    relUsed.add(i)
    return relations[i]
  }

  drivers.forEach((d, i) => {
    const s = sigById.get(d.id)
    const mod = s?.evidence?.module ?? ''
    const m: Member = {
      d,
      rank: i + 1,
      signed: Math.sign(d.polarity) * d.importance,
      desc: '',
    }
    if (d.source === 'astro') {
      add(`astro:${d.name}`, m)
      return
    }
    if (mod === 'saju-pillar') {
      m.desc = L === 'ko' ? `그날의 주제(${theme})` : `the day's theme (${theme})`
      add('stem', m)
    } else if (mod === 'saju-element-flow') {
      const branch = /^일진지 /u.test(d.name)
      const e = KO_EL[d.name.split(' ')[1] ?? '']
      if (!branch) {
        m.desc = L === 'ko' ? `그날의 ${el(e)}` : `the day's ${el(e)}`
        add('stem', m)
      } else {
        m.desc = L === 'ko' ? `${dayAnimal}의 ${el(e)}` : `the ${dayAnimal}'s ${el(e)}`
        if (e && e === dayStemEl) add('stem', m)
        else add('branchFlow', m, { el: e ?? dayBranchEl })
      }
    } else if (mod === 'saju-applied-pattern') {
      const pk = patternKey(d.name)
      const pw = pk ? PATTERN[pk] : null
      m.desc = pw ? pw.short[L] : L === 'ko' ? '조합 패턴' : 'a combination pattern'
      if (isResourceDay && pw?.resource) add('stem', m)
      else add(`pattern:${pk ?? d.name}`, m)
    } else if (mod === 'saju-hyeongchung') {
      const r = relFor(d)
      if (!r) {
        m.desc = L === 'ko' ? '계절 묶음' : 'a season group'
        add(`season:${d.name}`, m)
        return
      }
      const isStem = STEM_RE.test(r.luckChar)
      const fam = KIND_FAMILY[r.kind] ?? 'rub'
      if (isStem && r.natalPillar === 'day') {
        m.desc = L === 'ko' ? '짝' : fam === 'clash' ? 'the clash' : 'the pairing'
        const g = add('stem', m)
        g.combo = r
      } else {
        m.desc =
          fam === 'rub' || fam === 'clash'
            ? L === 'ko'
              ? '부딪힘'
              : 'the rub'
            : L === 'ko'
              ? '짝'
              : 'the pairing'
        const key = `rel:${r.luckChar}|${r.natalPillar}|${isStem ? 's' : 'b'}`
        const g = add(key, m, { rels: [] })
        g.rels!.push(r)
      }
    } else if (
      mod === 'saju-shinsal' ||
      mod === 'saju-shinsal-activation' ||
      mod === 'saju-gongmang'
    ) {
      const k = mod === 'saju-gongmang' ? '공망' : (markerKey(d.name) ?? d.name)
      m.desc = MARKER[k]?.label[L] ?? (L === 'ko' ? '사주 표시' : 'a saju marker')
      add(`marker:${k}`, m)
    } else if (mod === 'saju-twelve-stage') {
      add('stage', m)
    } else if (mod === 'saju-hour') {
      m.desc = L === 'ko' ? '두 시간 칸' : 'a two-hour window'
      add(d.polarity > 0 ? 'hours+' : 'hours-', m)
    } else if (mod === 'cross-activation') {
      add(`pair:${d.name}`, m)
    } else if (mod === 'saju-element-balance') {
      add(`balance:${d.name}`, m)
    } else if (mod === 'saju-jijanggan') {
      add(`hidden:${d.name}`, m)
    } else {
      add(`other:${d.id}`, m)
    }
  })

  // ── 2. 묶음마다 이름 · 뜻 · almanac 접힘 ──
  const contactOf = (name: string): ExactContact | null => {
    const t = splitTransit(name)
    if (!t) return null
    return (
      facts?.contacts.find(
        (x) => x.body === t[0] && ASPECT_SYMBOL[x.aspect] === t[1] && x.target === t[2]
      ) ?? null
    )
  }
  const whenOf = (x: ExactContact): { text: string; exact: boolean } =>
    approxContact(x, tu)
      ? { text: partOfDay(x.time, L), exact: false }
      : {
          text: L === 'ko' ? `${clock(x.time, L)} 무렵` : `around ${clock(x.time, L)}`,
          exact: true,
        }
  const pointName = (target: string, aspect: string): string => {
    if (aspect === 'opposition' && OPPOSITE_POINT[target]) return OPPOSITE_POINT[target].name[L]
    return (
      POINT[target]?.name[L] ??
      (L === 'ko' ? `내 본명 ${BODY[target]?.ko ?? target}` : `your birth ${target}`)
    )
  }
  const pointStands = (target: string, aspect: string): string =>
    aspect === 'opposition' && OPPOSITE_POINT[target]
      ? OPPOSITE_POINT[target].stands[L]
      : (POINT[target]?.stands[L] ?? '')
  /** 'Your Venus stands for …' — 본명 달은 'Your birth Moon', 맞은편 점은 그 점 이름으로. */
  const standsLine = (target: string, aspect: string): string => {
    const stands = pointStands(target, aspect)
    if (!stands) return ''
    if (L === 'ko') {
      const nm = pointName(target, aspect)
      return `${josa(nm, '은', '는')} ${stands}을(를) 뜻해요.`.replace('을(를)', josaObj(stands))
    }
    let nm = pointName(target, aspect)
    if (aspect === 'opposition' && target === 'Ascendant')
      nm = 'the point opposite your rising sign'
    else if (target !== 'Moon') nm = nm.replace('your birth ', 'your ')
    return `${cap(nm)} stands for ${stands}.`
  }
  const contactWords = (x: ExactContact): string => {
    const body =
      x.body === 'Moon' ? (L === 'ko' ? '달' : 'the Moon') : (BODY[x.body]?.[L] ?? x.body)
    const w = whenOf(x)
    const sym = ASPECT_SYMBOL[x.aspect]
    if (L === 'ko') {
      const core =
        x.target === 'MC' && x.aspect === 'opposition'
          ? `${josa(body, '이', '가')} 내 차트의 바닥에 와요`
          : `${josa(body, '이', '가')} ${pointName(x.target, x.aspect)}${josaWith(pointName(x.target, x.aspect))} ${ASPECT_VERB[sym]?.ko ?? ''}`.trim()
      return `${w.text} ${core}`
    }
    const core =
      x.target === 'MC' && x.aspect === 'opposition'
        ? `${body} on the base of your chart`
        : `${body} ${ASPECT_VERB[sym]?.en ?? ''} ${pointName(x.target, x.aspect)}`
    return `${core}${w.exact ? ` ${w.text}` : `, ${w.text}`}`
  }
  const contactArea = (x: ExactContact): { area: Area | null; via: 'point' | 'house' | null } => {
    const a = areaOfPoint(x.target, x.aspect)
    if (a) return { area: a, via: 'point' }
    if (natal.housesKnown && x.house) return { area: areaOfHouse(x.house), via: 'house' }
    return { area: null, via: null }
  }
  const relDetail = (r: LuckRelation): string => {
    const chars =
      r.kind === '지지삼합' ? (r.extra?.trio ?? []).join('') : `${r.luckChar}${r.natalChar}`
    const fe = COOPERATIVE_KINDS.has(r.kind) ? formedElementOf(r) : undefined
    const formed = fe ? ` · forms ${ELEMENT_WORD[fe].en} (${fe})` : ''
    return `${chars}${REL_HANJA[r.kind] ?? ''} · ${REL_ROMAN[r.kind] ?? ''} (${r.kind}) · ${PILLAR_TECH[r.natalPillar as PillarKind] ?? r.natalPillar}${formed}`
  }

  // ── EN 'For checking against an almanac' 줄 — 한자 · 한글 · 로마자 · 엔진 이름 · 점수 없이,
  //    만세력 · 천문력과 맞춰 볼 수 있는 쉬운 말(간지는 'Yin Wood Ox', 기호는 'square'). KO 는 원래 이름.
  const animalEn = (b: string | undefined): string => (b ? (ANIMAL[b]?.en ?? '') : '')
  const elEn = (e: FiveElement | undefined): string => (e ? ELEMENT_WORD[e].en : '')
  /** a 가 b 에게(relOf 와 같은 방향) — 오행의 상생(producing) · 상극(controlling) 고리. */
  const elRelEn = (rel: ElRel, a: string, b: string): string =>
    rel === 'same'
      ? `the same element (${a})`
      : rel === 'feeds'
        ? `${a} feeds ${b} (producing cycle)`
        : rel === 'reins'
          ? `${a} reins in ${b} (controlling cycle)`
          : rel === 'drains'
            ? `${b} feeds ${a} (producing cycle)`
            : `${b} reins in ${a} (controlling cycle)`
  const relAlmanacEn = (r: LuckRelation): string => {
    const fe = COOPERATIVE_KINDS.has(r.kind) ? formedElementOf(r) : undefined
    const formed = fe ? `, forming ${ELEMENT_WORD[fe].en}` : ''
    const kind = REL_EN[r.kind] ?? 'a link'
    if (r.kind === '지지삼합') {
      const trio = (r.extra?.trio ?? []).map(animalEn).filter(Boolean)
      return `${trio.join(', ')} together: ${kind}${formed}`
    }
    const noun = PILLAR_WORD[r.natalPillar as PillarKind]?.noun ?? 'birth chart'
    if (STEM_RE.test(r.luckChar))
      return `${stemWords(r.luckChar, 'en')} (day stem) and ${stemWords(r.natalChar, 'en')} (your ${noun} stem): ${kind}${formed}`
    return `${animalEn(r.luckChar)} (day) and ${animalEn(r.natalChar)} (your ${noun}): ${kind}${formed}`
  }
  /** 'Moon □ Venus' → 'Moon square your birth Venus' — 본명 점은 쉬운 영어 이름으로. */
  const contactEn = (body: string, sym: string, target: string): string =>
    `${body} ${ASPECT_TECH_EN[sym] ?? 'in aspect with'} your birth ${POINT_TECH_EN[target] ?? target}`

  for (const G of groups.values()) {
    const signs = new Set(G.members.map((m) => sgn(m.signed)).filter((x) => x !== 0))
    G.sign = signs.size > 1 ? 'mixed' : ((signs.values().next().value as Sign | undefined) ?? 0)
    G.net = G.members.reduce((a, m) => a + m.signed, 0)
    G.imp = G.members.reduce((a, m) => a + Math.abs(m.signed), 0)
    G.ranks = G.members.map((m) => m.rank)
    labelGroup(G)
    if (!G.long) G.long = G.label
  }

  function labelGroup(G: Group): void {
    const names = G.members.map((m) => m.d.name)
    if (G.key === 'stem') {
      const e = dayStemEl
      const E = el(e)
      const flow = G.members.filter((m) => !G.combo || !m.d.name.startsWith('천간'))
      const combo = G.combo
      const comboFam = combo ? (KIND_FAMILY[combo.kind] ?? 'pair') : null
      const rel = stemRel ?? 'same'
      if (L === 'ko') {
        const mine = `내 중심 ${DM}`
        const today = `그날의 ${E}`
        const base: Record<ElRel, string> = {
          feeds: `${josa(today, '이', '가')} ${josa(mine, '을', '를')} 북돋아요`,
          reins: `${josa(today, '이', '가')} ${josa(mine, '을', '를')} 다잡아요`,
          same: `${josa(today, '이', '가')} ${josa(mine, '과', '와')} 같은 기운이에요`,
          drains: `${josa(mine, '이', '가')} ${josa(today, '을', '를')} 북돋아요`,
          shapes: `${josa(mine, '이', '가')} ${josa(today, '을', '를')} 다듬어요`,
        }
        if (combo && flow.length && G.sign === 'mixed')
          G.label = `${josa(today, '이', '가')} ${josa(mine, '과', '와')} ${VERB[comboFam!].ko.replace(/요$/, '지만')}, ${base[rel].replace(`${josa(today, '이', '가')} `, '')}`
        else if (combo && !flow.length)
          G.label = `${josa(today, '이', '가')} ${josa(mine, '과', '와')} ${VERB[comboFam!].ko}`
        else G.label = base[rel]
      } else {
        const verb: Record<ElRel, string> = {
          feeds: 'feeds',
          reins: 'reins in',
          same: 'matches',
          drains: 'is fed by',
          shapes: 'is shaped by',
        }
        const cv = VERB[comboFam ?? 'pair'].en
        if (combo && flow.length && G.sign === 'mixed') {
          const also =
            rel === 'reins'
              ? 'reins it in'
              : rel === 'feeds'
                ? 'feeds it'
                : rel === 'same'
                  ? 'matches it'
                  : rel === 'drains'
                    ? 'draws on it'
                    : 'is shaped by it'
          G.label = `${E} day ${cv} your core ${DM} but also ${also}`
        } else if (combo && !flow.length) G.label = `${E} day ${cv} your core ${DM}`
        else if (rel === 'drains') G.label = `Your core ${DM} feeds the day's ${E}`
        else if (rel === 'shapes') G.label = `Your core ${DM} shapes the day's ${E}`
        else G.label = `${E} day ${verb[rel]} your core ${DM}`
      }
      const r = e ? role(e) : null
      if (L === 'ko') {
        if (combo && flow.length && G.sign === 'mixed')
          G.mean = `${josa(E, '은', '는')} ${r ?? neutralRole}. 그날 주제는 ‘${theme}’이고, 나와 짝도 이뤄요.`
        else if (combo && !flow.length)
          G.mean = `사주에서 내 중심 ${josa(DM, '은', '는')} 나 자신이라, 이 짝은 나에 관한 거예요.`
        else G.mean = `${josa(E, '은', '는')} ${r ?? neutralRole}. 그날 주제는 ‘${theme}’이에요.`
      } else if (combo && flow.length && G.sign === 'mixed')
        G.mean = `${E} ${r ?? neutralRole} and sets a theme of ${theme}, but it also pairs with you.`
      else if (combo && !flow.length)
        G.mean = `In saju your core ${DM} stands for you, so this pairing is about you.`
      else G.mean = `${E} ${r ?? neutralRole}, and it sets the day's theme: ${theme}.`
      // 둘째 줄 · 접힘은 long 을 쓴다 — 'Wood day feeds your core Fire' 만으로는 좋은 말로 읽혀서
      // (Wood 가 내 차트에 어려워 내림이어도) 그 오행의 역할을 붙인다.
      if (e && !(combo && !flow.length)) G.long = withRole(G.label, e)
      G.area = cross?.saju?.kind === 'theme' ? cross.saju.area : null
      const tg = tenGod
        ? `${TEN_GOD_EN[tenGod] ?? tenGod} ${TEN_GOD_HANJA[tenGod] ?? ''} (${TEN_GOD_ROMAN[tenGod] ?? ''}), the day's ten god`
        : ''
      G.details =
        L === 'en'
          ? [
              pillar.stem ? `Day stem ${stemWords(pillar.stem, 'en')}` : '',
              `your core element ${DM}`,
              e && stemRel ? elRelEn(stemRel, E, DM) : '',
              theme ? `the day's theme: ${theme}` : '',
              combo ? relAlmanacEn(combo) : '',
            ]
              .filter(Boolean)
              .join(' · ')
          : [tg, combo ? relDetail(combo) : '', names.join(' + ')].filter(Boolean).join(' · ')
      return
    }
    if (G.key === 'branchFlow') {
      const e = G.el
      const E = el(e)
      const rel = e ? relOf(e, DMel) : 'same'
      if (L === 'ko') {
        const v: Record<ElRel, string> = {
          feeds: '북돋아요',
          reins: '다잡아요',
          same: '같은 기운이에요',
          drains: '기운을 빼요',
          shapes: '다듬어져요',
        }
        G.label = `${dayAnimal}의 ${josa(E, '이', '가')} 내 중심 ${DM}${rel === 'same' ? '과' : '을'} ${v[rel]}`
        G.mean = `${josa(E, '은', '는')} ${(e && role(e)) || neutralRole}.`
      } else {
        const v: Record<ElRel, string> = {
          feeds: 'feeds',
          reins: 'reins in',
          same: 'matches',
          drains: 'drains',
          shapes: 'is shaped by',
        }
        G.label = `The ${dayAnimal}'s ${E} ${v[rel]} your core ${DM}`
        G.mean = `${E} ${(e && role(e)) || neutralRole}.`
      }
      if (e) G.long = withRole(G.label, e)
      G.details =
        L === 'en'
          ? [
              `Day branch ${animalEn(pillar.branch)}${e ? ` (${elEn(e)})` : ''}`,
              `your core element ${DM}`,
              e ? elRelEn(rel, E, DM) : '',
            ]
              .filter(Boolean)
              .join(' · ')
          : `${pillar.branch} branch ${e ? ELEMENT_WORD[e].en : ''} → day master ${ELEMENT_WORD[DMel].en} · ${names.join(' + ')}`
      return
    }
    if (G.key.startsWith('rel:')) {
      const rs = G.rels ?? []
      const r0 = rs[0]
      const pk = r0.natalPillar as PillarKind
      const area = PILLAR_AREA[pk] ?? 'home'
      const gl = AREA_WORD[area][L]
      const pw = PILLAR_WORD[pk]
      const fams = rs.map((r) => KIND_FAMILY[r.kind] ?? 'rub')
      const isStemRel = G.key.endsWith('|s')
      const fe = COOPERATIVE_KINDS.has(r0.kind) ? formedElementOf(r0) : undefined
      const feRole: 'useful' | 'avoid' | 'neutral' | null = fe
        ? hard.has(fe)
          ? 'avoid'
          : helps.has(fe)
            ? 'useful'
            : 'neutral'
        : null
      G.area = area
      if (isStemRel) {
        const a = el(STEM_ELEMENT[r0.luckChar])
        const b = el(STEM_ELEMENT[r0.natalChar])
        G.label =
          L === 'ko'
            ? `그날의 ${josa(a, '이', '가')} ${pw.ko.replace(/의$/, '')} 기둥의 ${josa(b, '과', '와')} ${VERB[fams[0]].ko}`
            : `The day's ${a} ${VERB[fams[0]].en} the ${b} of your ${pw.noun}`
        G.long = `${G.label} (${gl})`
      } else {
        const today = animal(r0.luckChar)
        const birth = animal(r0.natalChar)
        if (G.sign === 'mixed') {
          const pos = fams.find((f) => f === 'pair' || f === 'team') ?? 'pair'
          const neg = fams.find((f) => f === 'clash' || f === 'rub') ?? 'rub'
          if (L === 'ko') {
            G.label = `${dayAnimal}의 날이 ${pw.ko} ${josa(birth, '과', '와')} ${VERB[pos].ko.replace(/요$/, '면서')} ${VERB[neg].ko}`
            G.long = `${G.label} (${gl}): 밀고 당기기`
            G.card = `${G.label} (${gl})`
          } else {
            G.label = `${today} day both ${VERB[pos].en} and ${VERB[neg].en} your ${pw.en} ${birth}`
            G.long = `${G.label} (${gl}): a push and pull`
            G.card = `${today} day ${VERB[pos].en} and ${VERB[neg].en} your ${pw.en} ${birth} (${gl})`
          }
        } else {
          const f = fams[0]
          if (L === 'ko') {
            G.label = `${josa(`${today}의 날`, '이', '가')} ${pw.ko} ${josa(birth, '과', '와')} ${VERB[f].ko}`
            if (fe && feRole === 'avoid')
              G.long = `${G.label} (${gl}). 둘이 모여 ${josa(el(fe), '을', '를')} 만들어요 — 내 차트가 다루기 어려운 기운이에요`
            else if (fe && feRole === 'useful')
              G.long = `${G.label} (${gl}). 둘이 모여 ${josa(el(fe), '을', '를')} 만들어요 — 내 차트에 도움이 되는 기운이에요`
            else G.long = `${G.label} (${gl})`
          } else {
            G.label = `${today} day ${VERB[f].en} your ${pw.en} ${birth}`
            if (fe && feRole === 'avoid')
              G.long = `${today} day and your ${pw.en} ${birth} (${gl}) build ${el(fe)}, which is harder for your chart`
            else if (fe && feRole === 'useful')
              G.long = `${G.label} (${gl}) to build ${el(fe)}, which helps your chart`
            else G.long = `${G.label} (${gl})`
          }
        }
      }
      const who = isStemRel
        ? L === 'ko'
          ? `${pw.ko.replace(/의$/, '')} 기둥`
          : `Your ${pw.noun}`
        : L === 'ko'
          ? `${pw.ko} ${animal(r0.natalChar)}`
          : `Your ${pw.en} ${animal(r0.natalChar)}`
      const stands = STANDS_FOR[area][L]
      if (L === 'ko') {
        G.mean =
          `${josa(who, '은', '는')} ${stands}을(를) 뜻해요.`.replace('을(를)', josaObj(stands)) +
          (fams.includes('clash')
            ? ' 충은 사주에서 가장 센 당김 가운데 하나예요.'
            : fe && feRole === 'avoid'
              ? ` 둘이 모여 ${josa(el(fe), '을', '를')} 만드는데, 내 차트가 다루기 어려운 기운이에요.`
              : '')
      } else {
        G.mean =
          `${who} stands for ${stands}` +
          (fams.includes('clash')
            ? '; a clash is one of the strongest pulls in saju.'
            : fe && feRole === 'avoid'
              ? `. Together they build ${el(fe)}, which is harder for your chart.`
              : '.')
      }
      G.details = L === 'en' ? rs.map(relAlmanacEn).join(' · ') : rs.map(relDetail).join(' + ')
      return
    }
    if (G.key.startsWith('marker:')) {
      const k = G.key.slice(7)
      const w = MARKER[k]
      if (w) {
        G.label = w.label[L]
        G.card = w.label[L]
        G.long = `${w.label[L]} (${w.gloss[L]})`
        G.mean = L === 'ko' ? `사주 표시예요: ${w.tend.ko}` : `In saju, a marker that ${w.tend.en}.`
        // 머리(쉬운 이름)는 almanac 접힘 줄이 따로 굵게 붙인다 — 여기엔 원래 이름만.
        G.details =
          L === 'en' ? `${cap(w.gloss.en)}` : `${k} ${w.hanja} (${w.roman}) · ${names.join(' + ')}`
      } else {
        G.label = L === 'ko' ? '사주 표시' : 'A saju marker'
        G.mean =
          L === 'ko' ? '사주에서 그날에 붙는 작은 표시예요.' : 'In saju, a small marker on the day.'
        G.details = L === 'en' ? 'A small saju marker on the day' : names.join(' + ')
      }
      return
    }
    if (G.key === 'stage') {
      const subj = G.members.map((m) => stageOf(m.d))
      const dm = subj.find((x) => x.of === 'dm')
      const first = dm ?? subj[0]
      const stage = STAGE[first.stage]
      const nm = stage ? stage.name[L] : first.stage
      const of = (x: { of: string }) =>
        x.of === 'dm'
          ? L === 'ko'
            ? `내 ${DM}`
            : `your ${DM}`
          : L === 'ko'
            ? `내 ${PILLAR_WORD[x.of as PillarKind]?.ko ?? ''} ${animal(natal.branches[x.of as PillarKind])}`
            : `your ${PILLAR_WORD[x.of as PillarKind]?.en ?? ''} ${animal(natal.branches[x.of as PillarKind])}`
      G.members.forEach((m, i) => (m.desc = of(subj[i])))
      G.label =
        L === 'ko'
          ? `${cap(of(first))}의 기운이 ‘${nm}’ 단계예요`
          : `${cap(of(first))} is in its “${nm.replace(/^a /, '')}” phase`
      if (stage) {
        G.long = `${G.label} (${stage.gloss[L]})`
        G.mean =
          L === 'ko'
            ? `사주의 열두 단계 흐름에서 ‘${nm}’ 단계는 ${stage.gloss.ko}예요.`
            : `In saju's twelve-step life cycle, ${nm} is ${stage.gloss.en}.`
      }
      G.details =
        L === 'en'
          ? [
              ...new Set(
                G.members.map((m, i) => {
                  const st = STAGE[subj[i].stage]
                  return `${cap(m.desc)}: “${st ? st.name.en : 'one step'}” in saju's twelve-step cycle`
                })
              ),
            ].join(' · ')
          : `${names.join(' + ')}${stage ? ` · ${stage.hanja}` : ''}`
      return
    }
    if (G.key === 'hours+' || G.key === 'hours-') {
      // 그날 안 구간으로 정렬 · 잇기 — 자정 직후 조각은 '12:00 am – …' 이 되고, 23:53 에 끝나는 칸과
      // 이어지지 않는다(그 조각의 시진 한 번은 전날 밤에 시작했다).
      const ws = G.members
        .map((m) => (sigById.get(m.d.id)?.evidence?.detail ?? {}) as HourDetail)
        .map((w) => ({ w, span: inDayWindow(w) }))
        .filter((x): x is { w: HourDetail; span: [string, string] } => x.span !== null)
        .sort((a, b) => hhmmMin(a.span[0]) - hhmmMin(b.span[0]))
      const good = G.key === 'hours+'
      const one = ws.length <= 1
      G.many = !one
      if (input.hoursMode === 'dependsOnHour') {
        // 어느 칸이 수월한지가 출생 시각에 기댄다 — 시각을 말하지 않는다(시트의 'Depends on your birth hour').
        G.label =
          L === 'ko'
            ? `${good ? '수월한' : '느린'} 두 시간 칸`
            : `${good ? 'Smoother' : 'Slower'} two-hour ${one ? 'window' : 'windows'}`
        G.when =
          L === 'ko' ? '시각은 출생 시각에 따라 달라요' : 'the hours depend on your birth time'
      } else {
        // 맞닿은 칸만 잇는다(틈이 있으면 따로) — 'Smoother hours' 줄과 같은 반올림 · 같은 잇기.
        const runs: Array<[string, string]> = []
        for (const { span } of ws) {
          const last = runs[runs.length - 1]
          if (last && last[1] === span[0]) last[1] = span[1]
          else runs.push([span[0], span[1]])
        }
        const fmt = ([a, b]: [string, string]) => `${roundedClock(a, L)} – ${roundedClock(b, L)}`
        const shown = runs.slice(0, 2).map(fmt)
        const more = runs.length - shown.length
        const list =
          L === 'ko'
            ? `${shown.join(', ')}${more ? ` 외 ${more}곳` : ''}`
            : more
              ? `${shown.join(', ')} and ${more === 1 ? 'one more' : `${more} more`}`
              : shown.join(' and ')
        G.label =
          L === 'ko'
            ? `${good ? '수월한' : '느린'} 두 시간 칸, ${list} 무렵`
            : `${good ? 'Smoother' : 'Slower'} two-hour ${one ? 'window' : 'windows'}, around ${list}`
      }
      G.mean =
        L === 'ko'
          ? good
            ? '사주의 시간 기호가 내 차트에 맞는 시간이에요.'
            : '사주의 시간 기호가 내 차트에 버거운 시간이에요.'
          : good
            ? 'Hours whose saju sign suits your chart.'
            : 'Hours whose saju sign is harder for your chart.'
      const hourEn = (w: HourDetail) => `${animalEn(w.hourBranch) || 'Two-hour'} hour`
      if (L === 'en') {
        G.details =
          input.hoursMode === 'dependsOnHour'
            ? `${ws.map(({ w }) => hourEn(w)).join(' · ')} · which of these help depends on your birth hour, so no clock times are given`
            : ws.map(({ w, span }) => `${hourEn(w)} ${span[0]}–${span[1]}`).join(' · ')
        return
      }
      G.details =
        input.hoursMode === 'dependsOnHour'
          ? `${ws.map(({ w }) => `${w.hourStem ?? ''}${w.hourBranch ?? ''}`).join(' · ')} · ${
              L === 'ko'
                ? '어느 칸이 도움 되는지는 출생 시각(시주 · 용신)에 따라 달라서 시각을 적지 않아요'
                : 'which windows help depends on the birth hour (it changes the helpful element), so no clock times'
            }`
          : ws
              .map(
                ({ w, span }) => `${w.hourStem ?? ''}${w.hourBranch ?? ''} ${span[0]}–${span[1]}`
              )
              .join(' · ')
      return
    }
    if (G.key.startsWith('pattern:')) {
      const pk = G.key.slice(8)
      const pw = PATTERN[pk]
      G.label = pw ? cap(pw.short[L]) : L === 'ko' ? '조합 패턴' : 'A combination pattern'
      if (pw) {
        G.long = `${G.label} (${pw.gloss[L]})`
        G.mean = L === 'ko' ? `사주에서 ${pw.gloss.ko}.` : `In saju, ${pw.gloss.en}.`
      }
      G.details =
        L === 'en'
          ? pw
            ? `A saju combination pattern: ${pw.gloss.en}`
            : 'A saju combination pattern'
          : names.join(' + ')
      return
    }
    if (G.key.startsWith('season:')) {
      G.label =
        L === 'ko'
          ? `${dayAnimal}의 날이 내 원국과 한 계절 묶음을 이뤄요`
          : `${dayAnimal} day completes a season group with your chart`
      G.mean =
        L === 'ko'
          ? '사주에서 한 계절의 세 지지가 모이면 그 기운이 커져요.'
          : 'In saju, three signs of one season gather strength together.'
      if (L === 'en') {
        const nm = G.members[0].d.name
        const three = [...new Set(nm.match(/[子丑寅卯辰巳午未申酉戌亥]/gu) ?? [])].map(animalEn)
        const season = /봄/u.test(nm)
          ? 'spring'
          : /여름/u.test(nm)
            ? 'summer'
            : /가을/u.test(nm)
              ? 'autumn'
              : /겨울/u.test(nm)
                ? 'winter'
                : ''
        G.details = `${three.filter(Boolean).join(', ')} together: the ${season ? `${season} ` : ''}group of three signs, gathered by the day and your birth chart`
      } else G.details = names.join(' + ')
      return
    }
    if (G.key.startsWith('pair:')) {
      const [sajuKey, planetKo] = G.members[0].d.name.split(' × ')
      const body = BODY_OF_KO[planetKo ?? ''] ?? planetKo ?? ''
      const part =
        THEME_BY_TEN_GOD[sajuKey]?.[L] ??
        (markerKey(sajuKey)
          ? MARKER[markerKey(sajuKey)!].label[L]
          : L === 'ko'
            ? '사주 기호'
            : 'a saju sign')
      const B = BODY[body]?.[L] ?? body
      G.label =
        L === 'ko'
          ? `사주 기호(${part})와 ${josa(B, '이', '가')} 함께 움직여요`
          : `A saju sign (${part}) lines up with ${B}`
      G.mean =
        L === 'ko'
          ? '같은 때에 함께 움직이는 사주 기호와 행성이에요.'
          : 'A saju sign and a planet that are active at the same time.'
      G.details =
        L === 'en'
          ? `${cap(part)} (saju) and ${BODY[body]?.en ?? 'a planet'} (planets), active on the same day`
          : names.join(' + ')
      return
    }
    if (G.key.startsWith('balance:')) {
      const nm = G.members[0].d.name
      const e = KO_EL[nm.split(' ')[1] ?? '']
      const weak = nm.startsWith('약한')
      G.label =
        L === 'ko'
          ? weak
            ? `그날이 내 차트에 부족한 ${josa(el(e), '을', '를')} 채워요`
            : `그날이 내 차트에 이미 많은 ${josa(el(e), '을', '를')} 더해요`
          : weak
            ? `The day adds ${el(e)}, which your chart has little of`
            : `The day adds more ${el(e)}, which your chart already has plenty of`
      G.mean =
        L === 'ko'
          ? '사주에서 하루가 내 차트의 오행 균형을 건드리는 방식이에요.'
          : 'In saju, a day can fill in or pile on an element in your chart.'
      G.details =
        L === 'en'
          ? weak
            ? `Five-element balance: your chart has little ${elEn(e)}, and the day adds some`
            : `Five-element balance: your chart already has plenty of ${elEn(e)}, and the day adds more`
          : names.join(' + ')
      return
    }
    if (G.key.startsWith('hidden:')) {
      const nm = G.members[0].d.name
      const a = animal(nm[0])
      const stem = HANJA_STEM.exec(nm.split('(')[1] ?? '')?.[0]
      const E = el(stem ? STEM_ELEMENT[stem] : undefined)
      if (L === 'ko') {
        G.label = /충$/u.test(nm)
          ? `${a} 속에 숨은 ${josa(E, '이', '가')} 내 원국과 부딪혀요`
          : /암합$/u.test(nm)
            ? `${a} 속에 숨은 ${josa(E, '이', '가')} 내 원국과 조용히 짝을 이뤄요`
            : `${josa(a, '이', '가')} 내 원국의 ${E}에 뿌리를 줘요`
        G.mean = '사주에서 지지마다 숨은 오행이 있는데, 이것이 내 차트에 닿아요.'
      } else {
        G.label = /충$/u.test(nm)
          ? `A hidden ${E} in the ${a} pulls against your chart`
          : /암합$/u.test(nm)
            ? `A hidden ${E} in the ${a} quietly pairs with your chart`
            : `The ${a} gives the ${E} in your chart a footing`
        G.mean = 'In saju, each sign carries hidden elements; this one touches your chart.'
      }
      if (L === 'en') {
        const st = [...nm.matchAll(/\(([甲乙丙丁戊己庚辛壬癸])\)/gu)].map((x) => x[1])
        const hid = `Hidden ${stemWords(st[0] ?? '', 'en') || 'element'} inside the ${animalEn(nm[0]) || 'day sign'}`
        G.details =
          st.length > 1
            ? `${hid} and ${stemWords(st[1], 'en')} in your birth chart: ${/충$/u.test(nm) ? 'a hidden clash' : /암합$/u.test(nm) ? 'a hidden pair' : 'a hidden link'}`
            : `${hid}: a root for the same element in your birth chart`
      } else G.details = names.join(' + ')
      return
    }
    if (G.key.startsWith('astro:')) {
      const d = G.members[0].d
      const s = sigById.get(d.id)
      const mod = s?.evidence?.module ?? ''
      const t = splitTransit(d.name)
      G.body = t?.[0]
      if (mod === 'astro-arabic-part' || / Lot of /u.test(d.name)) {
        const lot = /Lot of (\w+)/u.exec(d.name)?.[1] ?? ''
        const body = t?.[0] ?? 'Moon'
        const tie = LOT[lot]?.[L] ?? (L === 'ko' ? '삶의 한 부분' : 'one part of life')
        if (L === 'ko') {
          G.label = `${josa(BODY[body]?.ko ?? body, '이', '가')} 내 ${LOT_KO[lot] ?? `${lot} 로트`}와 만나요`
          G.mean = `점성가들은 이 점을 ${tie}과(와) 묶어요.`
        } else {
          G.label = `${body === 'Moon' ? 'The Moon' : body} meets your Lot of ${lot}`
          G.mean = `Astrologers tie this point to ${tie}.`
        }
        G.area = null
        G.details =
          L === 'en'
            ? `${body} ${ASPECT_TECH_EN[t?.[1] ?? ''] ?? 'meeting'} your Lot of ${lot} (an Arabic lot, a calculated point; no single exact moment)`
            : `${d.name} (Arabic lot, no single exact moment listed)`
        return
      }
      // 누구에게나 같은 하늘의 일(cal6 P9) — 움직이는 천체가 밝은 별을 지나는 것 · 빈 달 · 택일
      // 하늘은 내 본명과의 접촉이 아니다. 점수는 그대로 두고 '모두의 하늘' 로 말한다(카드 점성
      // 줄은 내 차트와의 접촉이 먼저 — 아래 4).
      const pre = SKY_EVENT.prefix[L]
      if (mod === 'astro-fixed-star') {
        const star = d.id.split('.')[2] ?? ''
        const body = t?.[0] ?? ''
        G.sky = true
        G.label =
          L === 'ko'
            ? `${pre}${josa(BODY[body]?.ko ?? body, '이', '가')} 별 ${josa(star, '을', '를')} 지나요`
            : `${pre}${body === 'Sun' || body === 'Moon' ? `the ${body}` : (BODY[body]?.en ?? body)} passes the star ${star}`
        G.mean = SKY_EVENT.starMean[L]
        G.area = null
        G.details =
          L === 'en'
            ? `${body || 'A planet'} ${ASPECT_TECH_EN[t?.[1] ?? ''] ?? 'meeting'} the star ${star} · a sky event for everyone, not a contact with your birth chart`
            : `${d.name} · ${star} · 본명과 무관한 하늘의 일`
        return
      }
      if (mod === 'astro-moon-phase-voc' || /VoC/u.test(d.name)) {
        G.sky = true
        G.label = `${pre}${L === 'ko' ? '달이 별자리 사이에 머물러요' : 'the Moon is between signs'}`
        G.mean = SKY_EVENT.vocMean[L]
        G.area = null
        const vocSign = /\((\w+)\)/u.exec(d.name)?.[1]
        G.details =
          L === 'en'
            ? `The Moon is void of course${vocSign ? ` in ${vocSign}` : ''}: no more major contacts before it changes sign · the same for everyone`
            : `${d.name} (void of course)`
        return
      }
      if (mod === 'astro-electional') {
        G.sky = true
        G.label = `${pre}${SKY_EVENT.electionLabel[L]}`
        G.mean = SKY_EVENT.electionMean[L]
        G.area = null
        G.details =
          L === 'en'
            ? 'A date-picking (electional) pattern in the sky · the same for everyone'
            : `${d.name} (electional)`
        return
      }
      if (t && (BODY[t[0]] || POINT[t[2]])) {
        const [body, sym, target] = t
        const aspect =
          (Object.entries(ASPECT_SYMBOL).find(([, v]) => v === sym)?.[0] as string) ?? ''
        const B = BODY[body]?.[L] ?? body
        const x = contactOf(d.name)
        const opp = aspect === 'opposition' && OPPOSITE_POINT[target]
        if (L === 'ko') {
          const nm = pointName(target, aspect)
          G.label =
            target === 'MC' && aspect === 'opposition'
              ? `${josa(B, '이', '가')} 내 차트의 바닥에 와요`
              : `${josa(B, '이', '가')} ${nm}${josaWith(nm)} ${ASPECT_VERB[sym]?.ko ?? ''}`.trim()
        } else {
          G.label =
            target === 'MC' && aspect === 'opposition'
              ? `${B} on the base of your chart`
              : `${B} ${opp ? 'opposite' : (ASPECT_VERB[sym]?.en ?? '')} ${pointName(target, aspect)}`
        }
        const stands = standsLine(target, aspect)
        if (x) {
          G.contact = x
          G.when = whenOf(x).text
          const ca = contactArea(x)
          G.area = ca.area
          if (ca.via === 'house' && ca.area)
            G.mean =
              L === 'ko'
                ? `${stands} ${josa(B, '은', '는')} 지금 내 차트의 ${ZONE_WORD[ca.area].ko} 쪽을 지나고 있어요.`
                : `${stands} ${body === 'Moon' ? 'The Moon' : B} is passing the part of your chart for ${ZONE_WORD[ca.area].en}.`
          else if (ca.via === null && tu)
            G.mean =
              L === 'ko'
                ? `${stands} 출생시각이 없으면 삶의 한 부분에 묶이지 않아요.`
                : `${stands} Without a birth time, it isn't tied to one part of life.`
          else G.mean = stands
          const utc = x.at.slice(11, 16)
          const house = x.house ? ` · ${body} in house ${x.house} (whole sign)` : ''
          // 시각 미상 + 달 → 개인 행성: 분이 15–70분쯤 흔들린다(cal4 plan §5) — 여기서도 하루의 때만.
          if (L === 'en') {
            const houseEn = x.house
              ? ` · ${body} in your ${ordinalEn(x.house)} house (whole-sign houses)`
              : ''
            G.details = approxContact(x, tu)
              ? `${contactEn(body, sym, target)} · ${partOfDay(x.time, 'en')}, ${zoneCity(input.timeZone, 'en')} time · the exact minute depends on your birth time${houseEn}`
              : `${contactEn(body, sym, target)} · exact at ${clock(x.time, 'en')} ${zoneCity(input.timeZone, 'en')} time (${utc} UTC)${houseEn}`
          } else
            G.details = approxContact(x, tu)
              ? `${d.name} · ${partOfDay(x.time, L)}(${zoneCity(input.timeZone, L)} 시간) · 정확한 분은 출생 시각에 따라 달라요${house}`
              : `${d.name} · exact ${clock(x.time, 'en')} ${zoneCity(input.timeZone, 'en')} time (${utc} UTC)${house}`
        } else {
          const exactable =
            FAST.has(body) &&
            EXACT_TARGETS.has(target) &&
            !(tu && (target === 'Moon' || target === 'Ascendant' || target === 'MC'))
          const a = areaOfPoint(target, aspect)
          G.area = a
          if (exactable) {
            G.when = L === 'ko' ? '하루 내내' : 'all day'
            G.mean =
              L === 'ko'
                ? `${stands} 그날 안에 정확한 순간은 없어요.`
                : `${stands} No exact moment inside the day.`
            G.details =
              L === 'en'
                ? `${contactEn(body, sym, target)} · close all day, with no exact moment inside the day`
                : `${d.name} · within orb all day, no exact moment inside the day`
          } else {
            G.mean = stands
            G.details = L === 'en' ? contactEn(body, sym, target) : d.name
          }
        }
        return
      }
      G.label = L === 'ko' ? '다른 행성 접촉' : 'Another planet contact'
      G.area = null
      G.details = L === 'en' ? astroNameEn(d.name) : d.name
      return
    }
    G.label = L === 'ko' ? '다른 사주 기호' : 'Another saju sign'
    G.details = L === 'en' ? 'Another saju sign for the day' : names.join(' + ')
  }

  /**
   * 'Why:' 문장 속 이 묶음의 이름 — 카드 줄과 같은 사실을 문장 안에 들어가는 꼴(명사구)로.
   * full 은 그 줄의 이름 그대로, short 는 같은 줄의 짧은 이름(문장이 22 낱말을 넘을 때).
   * 새 사실을 더하지 않는다: 낱말은 이 묶음의 이름 · 띠가 이미 쓰는 오행 · 띠 · 행성 · 점뿐.
   */
  function phraseOf(G: Group, tag: ReasonTag): BecausePhrase {
    const ko = L === 'ko'
    const P = (full: string, short = full, plural = false): BecausePhrase => ({
      full,
      short,
      tag,
      ...(plural ? { plural } : {}),
    })
    /**
     * 오행의 역할이 띠 방향과 같으면(도움 되는 오행 · 올림, 어려운 오행 · 내림) 그 역할이 곧 이유다 —
     * 줄의 긴 이름('…, but Earth is harder for your chart')에 이미 있는 말. 역할이 반대거나 중립이면 null.
     */
    const roleOf = (e: FiveElement | undefined): 'helps' | 'hard' | null => {
      if (!e) return null
      if (tag.dir === 'lift' && helps.has(e)) return 'helps'
      if (tag.dir === 'pull' && hard.has(e)) return 'hard'
      return null
    }
    const roleEn = (r: 'helps' | 'hard') =>
      r === 'helps' ? 'which helps your chart,' : 'which your chart finds hard,'
    const roleKo = (r: 'helps' | 'hard') =>
      r === 'helps' ? '내 차트에 도움이 되는' : '내 차트가 다루기 어려운'
    const bodyWord = (b: string): string => {
      const B = BODY[b]?.[L]
      if (!B) return ko ? '행성' : 'a planet'
      return !ko && (b === 'Sun' || b === 'Moon') ? `the ${B}` : B
    }
    if (G.key === 'stem') {
      const E = el(dayStemEl)
      if (!E) return P(ko ? '그날의 기운' : "the day's element")
      if (G.combo) {
        const f = KIND_FAMILY[G.combo.kind] ?? 'pair'
        return ko
          ? P(
              `내 중심 ${josa(DM, '과', '와')} ${VERB_ADN[f].ko} 그날의 ${E} 기운`,
              `그날의 ${E} 기운`
            )
          : P(`the day's ${E} ${VERB_ADN[f].en} your core ${DM}`, `the day's ${E} element`)
      }
      const rel = stemRel ?? 'same'
      const r = roleOf(dayStemEl)
      if (r)
        return ko
          ? { ...P(`${roleKo(r)} 그날의 ${E} 기운`, `그날의 ${E} 기운`), keep: true }
          : { ...P(`the day's ${E}, ${roleEn(r)}`, `the day's ${E} element`), keep: true }
      if (ko) {
        const full: Record<ElRel, string> = {
          feeds: `내 중심 ${josa(DM, '을', '를')} 북돋는 그날의 ${E} 기운`,
          reins: `내 중심 ${josa(DM, '을', '를')} 다잡는 그날의 ${E} 기운`,
          same: `내 중심 ${josa(DM, '과', '와')} 같은 그날의 ${E} 기운`,
          drains: `그날의 ${E} 기운을 북돋는 내 중심 ${DM}`,
          shapes: `그날의 ${E} 기운을 다듬는 내 중심 ${DM}`,
        }
        return P(full[rel], `그날의 ${E} 기운`)
      }
      const full: Record<ElRel, string> = {
        feeds: `the day's ${E} feeding your core ${DM}`,
        reins: `the day's ${E} reining in your core ${DM}`,
        same: `the day's ${E} matching your core ${DM}`,
        drains: `your core ${DM} feeding the day's ${E}`,
        shapes: `your core ${DM} shaping the day's ${E}`,
      }
      return P(full[rel], `the day's ${E} element`)
    }
    if (G.key === 'branchFlow') {
      const E = el(G.el)
      const A = dayAnimal
      if (!E || !A) return P(ko ? '그날의 지지' : "the day's sign")
      const rel = G.el ? relOf(G.el, DMel) : 'same'
      const r = roleOf(G.el)
      if (r)
        return ko
          ? { ...P(`${roleKo(r)} ${A}의 ${E} 기운`, `${A}의 ${E} 기운`), keep: true }
          : { ...P(`the ${A} day's ${E}, ${roleEn(r)}`, `the ${A} day's ${E}`), keep: true }
      if (ko) {
        const full: Record<ElRel, string> = {
          feeds: `내 중심 ${josa(DM, '을', '를')} 북돋는 ${A}의 ${E} 기운`,
          reins: `내 중심 ${josa(DM, '을', '를')} 다잡는 ${A}의 ${E} 기운`,
          same: `내 중심 ${josa(DM, '과', '와')} 같은 ${A}의 ${E} 기운`,
          drains: `내 중심 ${DM}의 기운을 빼는 ${A}의 ${E} 기운`,
          shapes: `내 중심 ${DM}에 다듬어지는 ${A}의 ${E} 기운`,
        }
        return P(full[rel], `${A}의 ${E} 기운`)
      }
      const ing: Record<ElRel, string> = {
        feeds: 'feeding',
        reins: 'reining in',
        same: 'matching',
        drains: 'draining',
        shapes: 'shaped by',
      }
      return P(`the ${A} day's ${E} ${ing[rel]} your core ${DM}`, `the ${A} day's ${E}`)
    }
    if (G.key.startsWith('rel:')) {
      const r0 = (G.rels ?? [])[0]
      if (!r0) return P(ko ? '다른 사주 기호' : 'another saju sign')
      const pw = PILLAR_WORD[r0.natalPillar as PillarKind] ?? PILLAR_WORD.day
      const fams = (G.rels ?? []).map((r) => KIND_FAMILY[r.kind] ?? 'rub')
      const f = fams[0]
      if (G.key.endsWith('|s')) {
        const a = el(STEM_ELEMENT[r0.luckChar])
        const b = el(STEM_ELEMENT[r0.natalChar])
        const pillarKo = `내 ${pw.ko.replace(/의$/, '')} 기둥`
        return ko
          ? P(
              `${pillarKo}의 ${josa(b, '과', '와')} ${VERB_ADN[f].ko} 그날의 ${a} 기운`,
              `${josa(pillarKo, '과', '와')} ${VERB_ADN[f].ko} 그날의 기운`
            )
          : P(
              `the day's ${a} ${VERB_ADN[f].en} your ${pw.noun}'s ${b}`,
              `${VERB_NOUN[f]} with your ${pw.noun}`
            )
      }
      const A = animal(r0.luckChar)
      const B = animal(r0.natalChar)
      // 짝 · 손잡기인데 내림 — 둘이 모여 만드는 오행이 내 차트가 다루기 어려운 오행이다(카드 줄의
      // 긴 이름 '… build Fire, which is harder for your chart' 에 이미 있는 말). 'a pairing … is a
      // pull' 이 앞뒤가 안 맞게 들리지 않게 그 오행을 주어로('the Fire built with your birth-hour
      // Rabbit'). 역할('which your chart finds hard')까지 넣으면 22 낱말에 들지 않아 이름만.
      const fe = COOPERATIVE_KINDS.has(r0.kind) ? formedElementOf(r0) : undefined
      if (G.sign !== 'mixed' && (f === 'pair' || f === 'team') && fe && roleOf(fe) === 'hard') {
        const F = el(fe)
        return ko
          ? P(`내 ${pw.ko} ${josa(B, '과', '와')} 함께 만드는 ${F} 기운`)
          : P(`the ${F} built with your ${pw.en} ${B}`)
      }
      if (G.sign === 'mixed')
        return ko
          ? P(`내 ${pw.ko} ${josa(B, '과', '와')} 만나는 ${A}의 날`)
          : P(`the ${A} day meeting your ${pw.en} ${B}`, `the ${A} day meeting your ${B}`)
      return ko
        ? P(`내 ${pw.ko} ${josa(B, '과', '와')} ${VERB_ADN[f].ko} ${A}의 날`)
        : P(
            `the ${A} day ${VERB_ADN[f].en} your ${pw.en} ${B}`,
            `${VERB_NOUN[f]} with your ${pw.en} ${B}`
          )
    }
    if (G.key.startsWith('marker:')) {
      const w = MARKER[G.key.slice(7)]
      if (!w) return P(ko ? '사주 표시' : 'a saju marker')
      return ko ? P(`‘${w.label.ko}’ 표시`) : P(`the “${w.label.en}” marker`)
    }
    if (G.key === 'stage') {
      const subj = G.members.map((m) => stageOf(m.d))
      const first = subj.find((x) => x.of === 'dm') ?? subj[0]
      const st = first ? STAGE[first.stage] : undefined
      if (!first || !st) return P(ko ? '사주 흐름 단계' : 'a saju cycle phase')
      const of = first.of
      const who =
        of === 'dm'
          ? ko
            ? `내 ${DM}`
            : `your ${DM}`
          : ko
            ? `내 ${PILLAR_WORD[of].ko} ${animal(natal.branches[of])}`
            : `your ${PILLAR_WORD[of].en} ${animal(natal.branches[of])}`
      return ko
        ? P(`${who}의 ‘${st.name.ko}’ 단계`, '사주 흐름 단계')
        : P(`${who} in its “${st.name.en.replace(/^a /, '')}” phase`, 'a saju cycle phase')
    }
    if (G.key === 'hours+' || G.key === 'hours-') {
      const good = G.key === 'hours+'
      if (ko) return P(`${good ? '수월한' : '느린'} 두 시간 칸`)
      const w = `${good ? 'smoother' : 'slower'} two-hour ${G.many ? 'windows' : 'window'}`
      return P(G.many ? w : `a ${w}`, G.many ? w : `a ${w}`, !!G.many)
    }
    if (G.key.startsWith('pattern:')) {
      const pw = PATTERN[G.key.slice(8)]
      return P(pw ? pw.short[L] : ko ? '조합 패턴' : 'a combination pattern')
    }
    if (G.key.startsWith('season:')) {
      const A = dayAnimal
      return ko
        ? P(`내 원국과 한 계절 묶음을 이루는 ${A}의 날`, '한 계절 묶음')
        : P(`the ${A} day completing a season group`, 'a season group')
    }
    if (G.key.startsWith('pair:')) {
      const planetKo = G.members[0].d.name.split(' × ')[1] ?? ''
      const body = BODY_OF_KO[planetKo] ?? planetKo
      const B = bodyWord(body)
      return ko
        ? P(`${josa(B, '과', '와')} 함께 움직이는 사주 기호`)
        : P(`a saju sign lining up with ${B}`, 'a saju sign lining up with a planet')
    }
    if (G.key.startsWith('balance:')) {
      const nm = G.members[0].d.name
      const E = el(KO_EL[nm.split(' ')[1] ?? '']) || (ko ? '한' : 'an element')
      const weak = nm.startsWith('약한')
      if (ko)
        return weak
          ? P(`내 차트에 부족한 ${E} 기운을 채우는 그날`)
          : P(`내 차트에 이미 많은 ${E} 기운을 더하는 그날`)
      return weak
        ? P(`the day adding ${E} your chart lacks`, `the day adding ${E}`)
        : P(`the day adding even more ${E} to your chart`, `the day adding more ${E}`)
    }
    if (G.key.startsWith('hidden:')) {
      const nm = G.members[0].d.name
      const A = animal(nm[0]) || (ko ? '지지' : 'sign')
      const stem = HANJA_STEM.exec(nm.split('(')[1] ?? '')?.[0]
      const E = el(stem ? STEM_ELEMENT[stem] : undefined) || (ko ? '한' : 'element')
      if (/충$/u.test(nm))
        return ko
          ? P(`내 원국과 부딪히는 ${A} 속 숨은 ${E} 기운`)
          : P(`a hidden ${E} in the ${A} set against your chart`, `a hidden ${E} in the ${A}`)
      if (/암합$/u.test(nm))
        return ko
          ? P(`내 원국과 조용히 짝을 이루는 ${A} 속 숨은 ${E} 기운`)
          : P(
              `a hidden ${E} in the ${A} quietly pairing with your chart`,
              `a hidden ${E} in the ${A}`
            )
      return ko
        ? P(`내 원국의 ${E} 기운에 뿌리를 주는 ${A}`)
        : P(`the ${A} giving the ${E} in your chart a footing`, `the ${A} rooting your ${E}`)
    }
    if (G.key.startsWith('astro:')) {
      const d = G.members[0].d
      const mod = sigById.get(d.id)?.evidence?.module ?? ''
      const t = splitTransit(d.name)
      const body = t?.[0] ?? 'Moon'
      const contactShort = ko
        ? `내 차트에 닿는 ${bodyWord(body)}`
        : `a ${BODY[body]?.en ?? 'planet'} contact`
      if (mod === 'astro-arabic-part' || / Lot of /u.test(d.name)) {
        const lot = /Lot of (\w+)/u.exec(d.name)?.[1] ?? ''
        return ko
          ? P(
              `내 ${josa(LOT_KO[lot] ?? '로트', '과', '와')} 만나는 ${bodyWord(body)}`,
              contactShort
            )
          : P(`${bodyWord(body)} meeting your Lot of ${lot}`, contactShort)
      }
      if (mod === 'astro-fixed-star') {
        const star = d.id.split('.')[2] ?? ''
        return ko
          ? P(`${star} 별을 지나는 ${bodyWord(body)}`, `밝은 별을 지나는 ${bodyWord(body)}`)
          : P(`${bodyWord(body)} passing the star ${star}`, `${bodyWord(body)} at a bright star`)
      }
      if (mod === 'astro-moon-phase-voc' || /VoC/u.test(d.name))
        return ko ? P('별자리 사이에 머무는 달') : P('the Moon between signs')
      if (mod === 'astro-electional')
        return ko
          ? P(SKY_EVENT.electionLabel.ko, '모두의 하늘 일')
          : P(SKY_EVENT.electionLabel.en, 'a sky event')
      if (t && (BODY[t[0]] || POINT[t[2]])) {
        const [, sym, target] = t
        const aspect =
          (Object.entries(ASPECT_SYMBOL).find(([, v]) => v === sym)?.[0] as string) ?? ''
        const B = bodyWord(body)
        if (target === 'MC' && aspect === 'opposition')
          return ko
            ? P(`내 차트의 바닥에 온 ${B}`, contactShort)
            : P(`${B} on the base of your chart`, contactShort)
        const nm = pointName(target, aspect)
        if (ko) {
          const full = `${nm}${josaWith(nm)} ${ASPECT_VERB[sym]?.ko ?? '닿는'} ${B}`
          const mid = `${nm}에 닿는 ${B}`
          return wordCount(mid) < wordCount(full)
            ? { ...P(full, contactShort), mid }
            : P(full, contactShort)
        }
        const opp = aspect === 'opposition' && !!OPPOSITE_POINT[target]
        const tgt = target === 'Moon' ? nm : nm.replace('your birth ', 'your ')
        const full = `${B} ${opp ? 'opposite' : (ASPECT_VERB[sym]?.en ?? 'meeting')} ${tgt}`
        // 가운데 이름 — 각의 말('in harmony with' · 'at odds with')만 빼고 누가 누구에게 닿는지는
        // 남긴다. 'a Moon contact' 보다 먼저 쓴다(그 짧은 이름은 누구에게 닿는지 말하지 않는다).
        const mid = `${B} touching ${tgt}`
        return wordCount(mid) < wordCount(full)
          ? { ...P(full, contactShort), mid }
          : P(full, contactShort)
      }
      return P(ko ? '다른 행성 접촉' : 'another planet contact')
    }
    return P(ko ? '다른 사주 기호' : 'another saju sign')
  }

  /** 12운성 신호 → 단계 · 주체(일간 또는 본명 기둥 지지). */
  function stageOf(d: DayContributor): { stage: string; of: 'dm' | PillarKind } {
    if (d.id.includes('.matrix.')) {
      const last = d.name.split(' ').pop() ?? ''
      const stage = STAGE_ALIAS[last] ?? last
      const of: PillarKind = /본명 (월지|월주)/u.test(d.name)
        ? 'month'
        : /본명 (년지|연지|년주|연주)/u.test(d.name)
          ? 'year'
          : /본명 (시지|시주)/u.test(d.name)
            ? 'time'
            : 'day'
      return { stage, of }
    }
    const raw = d.name.split(' — ')[0].trim()
    return { stage: STAGE_ALIAS[raw] ?? raw, of: 'dm' }
  }

  const all = [...groups.values()]
  const sajuG = all.filter((g) => g.system === 'saju').sort((a, b) => b.imp - a.imp)
  const astroG = all
    .filter((g) => g.system === 'astrology')
    .sort((a, b) => Math.min(...a.ranks) - Math.min(...b.ranks))

  // ── 3. 판정 ──
  const lifts = drivers.filter((d) => d.polarity > 0).reduce((a, d) => a + d.importance, 0)
  const pulls = drivers.filter((d) => d.polarity < 0).reduce((a, d) => a + d.importance, 0)
  const maxLift = Math.max(0, ...drivers.filter((d) => d.polarity > 0).map((d) => d.importance))
  const maxPull = Math.max(0, ...drivers.filter((d) => d.polarity < 0).map((d) => d.importance))
  const mark = input.mark
  let verdict: PlainEvidence['verdict']
  let verdictSub: PlainEvidence['verdictSub']
  const even = Math.abs(lifts - pulls) <= 0.25 * Math.max(lifts, pulls)
  const lean: PlainEvidence['verdict'] = lifts >= pulls ? 'liftsMid' : 'pullsMid'
  // 표시는 그달 곡선(상위 8 의 올림 − 내림을 그달 안에 펼친 것)이라, 좋은 날에도 내림이 크거나
  // 쉬어 가는 날에도 올림이 클 수 있다. 그때 'More lifted …' 를 그대로 쓰면 막대와 어긋난다 —
  // 합에 맞는 문장 + 그달 다른 날과의 비교로 내려간다.
  const markDir = mark === 'best' || mark === 'good' ? 1 : mark === 'easy' ? -1 : 0
  // 두 막대가 같아 보이면(그려지는 폭이나 소수 첫째 자리 값이 같다) 'More lifted …' 같은 단정 대신
  // 'about even' + 그달 비교 — 막대 · 읽기 프로그램 라벨과 문장이 어긋나지 않게(cal6 F3).
  // 카드는 balance(소수 둘째 자리로 반올림한 합)로 그린다 — 같은 값으로 견준다.
  const barsTie =
    even &&
    (barWidth(round2(lifts), BAL_SCALE) === barWidth(round2(pulls), BAL_SCALE) ||
      round2(lifts).toFixed(1) === round2(pulls).toFixed(1))
  if (markDir === 1) {
    if (lifts > pulls && !barsTie) verdict = 'lifts'
    else if (even) {
      verdict = 'even'
      verdictSub = 'curveHigh'
    } else verdict = 'pullsHigh'
  } else if (markDir === -1) {
    if (pulls > lifts && !barsTie) verdict = 'pulls'
    else if (even) {
      verdict = 'even'
      verdictSub = 'curveLow'
    } else verdict = 'liftsLow'
  } else if (mark === 'ordinary') {
    // 보통 날: 거의 같으면 'about even'. 아니면 한쪽이 컸지만 그달에 두드러질 만큼은 아니었다
    // — 표시(중간)는 그대로 두고 문장을 부호 합에 맞춘다(25% 안이 아닌 날이 꽤 있다).
    verdict = even ? 'even' : lean
  } else {
    // 들쭉날쭉한 날: 양쪽에 큰 것(≥4)이 있으면 'Big lifts and big pulls', 양쪽이 다 있으면
    // 'Lifts and pulls both showed up', 한쪽만이면 보통 날과 같은 문장.
    if (maxLift >= 4 && maxPull >= 4) verdict = 'swing'
    else if (lifts > 0 && pulls > 0) verdict = 'swingSmall'
    else verdict = lean
    if (verdict === 'swing' || verdict === 'swingSmall') {
      if (pulls > lifts * 1.2) verdictSub = 'pullsBigger'
      else if (lifts > pulls * 1.2) verdictSub = 'liftsBigger'
    }
  }
  const sumsOk =
    (verdict === 'lifts' && lifts > pulls) ||
    (verdict === 'pulls' && pulls > lifts) ||
    (verdict === 'even' && even) ||
    (verdict === 'swing' && maxLift >= 4 && maxPull >= 4) ||
    (verdict === 'swingSmall' && lifts > 0 && pulls > 0) ||
    ((verdict === 'liftsMid' || verdict === 'liftsLow') && lifts >= pulls) ||
    ((verdict === 'pullsMid' || verdict === 'pullsHigh') && pulls > lifts)
  // 표시와도 맞아야 한다 — 좋은 날은 lifts · pullsHigh · even+curveHigh, 쉬어 가는 날은 그 반대.
  const markOk =
    markDir === 1
      ? verdict === 'lifts' ||
        verdict === 'pullsHigh' ||
        (verdict === 'even' && verdictSub === 'curveHigh')
      : markDir === -1
        ? verdict === 'pulls' ||
          verdict === 'liftsLow' ||
          (verdict === 'even' && verdictSub === 'curveLow')
        : !['lifts', 'pulls', 'liftsLow', 'pullsHigh'].includes(verdict) &&
          verdictSub !== 'curveHigh' &&
          verdictSub !== 'curveLow'
  const verdictOk = sumsOk && markOk

  // ── 4. 카드 줄 고르기 ──
  // 묶음의 한쪽 크기 — 올림(1) · 내림(−1) 쪽 중요도 합(섞인 push-pull 묶음은 두 쪽이 다 있다).
  const sideOf = (g: Group, s: 1 | -1): number =>
    g.members.reduce((a, m) => a + (sgn(m.signed) === s ? Math.abs(m.signed) : 0), 0)
  /**
   * 그 쪽을 가장 크게 보이는 묶음 — 섞인 묶음도 그 쪽 몫으로 견준다(cal6 F2: 그날 내림 전부가 섞인
   * 일간 묶음에 들어 있으면 카드가 올림만 보였다). lean — 섞인 묶음은 그 쪽이 더 클 때만.
   */
  const biggestOn = (gs: readonly Group[], s: 1 | -1, lean = true): Group | undefined => {
    let best: Group | undefined
    for (const g of gs) {
      const v = sideOf(g, s)
      if (v <= 0) continue
      if (lean && g.sign === 'mixed' && v < sideOf(g, s === 1 ? -1 : 1)) continue
      if (!best || v > sideOf(best, s)) best = g
    }
    return best
  }
  /** 그 쪽에서 가장 큰 신호 하나가 든 묶음(들쭉날쭉 'Big lifts and big pulls' 의 그 큰 것). */
  const topGroupOn = (s: 1 | -1): Group | undefined => {
    let at = -1
    drivers.forEach((d, i) => {
      if (sgn(d.polarity) === s && (at < 0 || d.importance > drivers[at].importance)) at = i
    })
    return at < 0 ? undefined : all.find((g) => g.ranks.includes(at + 1))
  }

  // 점성 줄 — 그날 1위 신호가 점성이면 그것. 그날 문장이 'both'(사주와 점성이 같은 쪽)면 그
  // 문장이 말한 점성 접촉(cross.sky — 상위 8 안이다): 카드와 'Where each one lands' 가 문장과 같은 접촉을
  // 본다(cal6 P7). 아니면 상위 8 안의 가장 높은 *내 차트와의* 접촉, 그것도 없으면 가장 높은 하늘의
  // 일(밝은 별 · 빈 달 — 'Sky event for everyone'). 없으면 null. 이 둘은 바꾸지 않는다.
  const bothSky: Group | undefined =
    cross?.case === 'both' && cross.sky
      ? astroG.find(
          (g) =>
            g.key ===
            `astro:${cross.sky!.contact.body} ${ASPECT_SYMBOL[cross.sky!.contact.aspect]} ${cross.sky!.contact.target}`
        )
      : undefined
  let astro: Group | null =
    astroG.find((g) => g.ranks.includes(1)) ??
    bothSky ??
    astroG.find((g) => !g.sky) ??
    astroG[0] ??
    null
  const astroLocked = (): boolean => !!astro && (astro.ranks.includes(1) || astro === bothSky)

  // 사주 줄 — 첫 줄은 그날 문장의 사주 사실(A).
  const lead: SajuSide | undefined = cross?.saju
  let A: Group | undefined
  if (lead?.kind === 'theme') A = sajuG.find((g) => g.key === 'stem')
  else if (lead?.kind === 'touch' && lead.relation) {
    const lr = lead.relation
    A =
      sajuG.find((g) => (g.rels ?? []).some((r) => sameRel(r, lr))) ??
      sajuG.find((g) => g.key === 'stem' && !!g.combo && sameRel(g.combo, lr))
  }
  if (!A) A = sajuG[0]
  const lines: Group[] = []
  const winSign = verdict === 'lifts' ? 1 : verdict === 'pulls' ? -1 : null
  if (A) {
    lines.push(A)
    const others = sajuG.filter((g) => g !== A)
    let second: Group | undefined
    if (winSign) {
      second =
        others.find((g) => g.ranks.includes(1)) ??
        (A.sign !== winSign ? biggestOn(others, winSign) : undefined) ??
        others.find((g) => g.sign === winSign && g.imp >= 4) ??
        biggestOn(others, winSign === 1 ? -1 : 1)
    } else {
      // 들쭉날쭉 · 보통 날도 그날 1위 신호는 카드에(1위가 사주이고 A 가 아니면 그것이 둘째 줄).
      second =
        others.find((g) => g.ranks.includes(1)) ??
        (A.sign === 'mixed' || A.sign === 0 ? others[0] : biggestOn(others, A.sign === 1 ? -1 : 1))
    }
    if (second) lines.push(second)
  }
  // 판정이 양쪽을 말하는 날('about even' · 'can swing')엔 카드에 올림과 내림이 함께 보여야 한다.
  // 'Big lifts and big pulls' 는 양쪽의 큰 것(그 쪽 가장 큰 신호가 든 묶음, 또는 Big 띠 묶음)이.
  // 빠진 쪽은 사주 셋째 줄로(섞인 묶음도 그 쪽이 크면 된다). 사주에 없으면 그 쪽의 점성 묶음을
  // 점성 줄로(그날 1위를 담은 점성 줄은 그대로).
  if (!winSign && (verdict === 'even' || verdict === 'swing' || verdict === 'swingSmall')) {
    const swing = verdict === 'swing'
    const shown = (): Group[] => (astro ? [...lines, astro] : lines)
    const has = (s: 1 | -1): boolean => {
      if (!swing) return shown().some((g) => sideOf(g, s) > 0)
      const top = topGroupOn(s)
      return shown().some((g) => g === top || (g.sign === s && g.imp >= 4))
    }
    for (const s of [1, -1] as const) {
      if (has(s)) continue
      const rest = sajuG.filter((g) => !lines.includes(g))
      const top = swing ? topGroupOn(s) : undefined
      const pick = swing
        ? top && top.system === 'saju' && !lines.includes(top)
          ? top
          : undefined
        : (biggestOn(rest, s) ?? biggestOn(rest, s, false))
      if (pick && lines.length < 3) {
        lines.push(pick)
        continue
      }
      if (astroLocked()) continue
      const sky = swing
        ? top && top.system === 'astrology'
          ? top
          : undefined
        : (astroG.find((g) => sideOf(g, s) > 0 && !g.sky) ?? astroG.find((g) => sideOf(g, s) > 0))
      if (sky) astro = sky
    }
  }
  const leadPushPull =
    !!A && !!lead && A.sign === 'mixed' && sgn(A.net) !== lead.sign && lead.sign !== 0

  // ── 5. 점성 줄의 나머지 ──
  // 나머지 점성 — 내 차트와의 접촉('One more Moon contact …')과 하늘의 일('A sky event that
  // everyone shares …')을 따로 센다.
  let astroMore: string | undefined
  if (astro) {
    const dirOf = (rest: readonly Group[]) =>
      rest.every((g) => g.sign === -1) ? 'pull' : rest.every((g) => g.sign === 1) ? 'lift' : 'both'
    const restMine = astroG.filter((g) => g !== astro && !g.sky)
    const restSky = astroG.filter((g) => g !== astro && g.sky)
    const parts = [
      restMine.length
        ? astroMoreWords(
            restMine.length,
            restMine.every((g) => g.body === 'Moon'),
            dirOf(restMine),
            L
          )
        : '',
      restSky.length ? astroSkyMoreWords(restSky.length, dirOf(restSky), L) : '',
    ].filter(Boolean)
    if (parts.length) astroMore = parts.join(' ')
  }
  const anySky =
    (facts?.contacts.length ?? 0) > 0 ||
    input.signals.some((s) => s.source === 'astro' && DAY_LAYERS.has(s.layer))

  // ── 6. 몫 ──
  const impBy = { saju: 0, astro: 0 }
  const signedBy = { saju: 0, astro: 0 }
  for (const d of drivers) {
    const k = d.source === 'astro' ? 'astro' : 'saju'
    impBy[k] += d.importance
    signedBy[k] += Math.sign(d.polarity) * d.importance
  }
  const total = signedBy.saju + signedBy.astro
  let sajuParts = 10
  let clause: Parameters<typeof shareWords>[1] = null
  if (impBy.astro > 0) {
    const tot = impBy.saju + impBy.astro
    sajuParts = Math.min(9, Math.max(1, Math.round(round2(impBy.saju / tot) * 10)))
    if (sgn(signedBy.saju) !== sgn(total)) clause = total < 0 ? 'cancelPulls' : 'cancelLifts'
    else if (sgn(signedBy.astro) !== sgn(total))
      clause = signedBy.astro < 0 ? 'astroPulled' : 'astroLifted'
    // '… so astrology's lifts set this mark' 가 표시와 반대 방향이면(쉬어 가는 날에 lifts) 뺀다.
    if ((clause === 'cancelLifts' && markDir === -1) || (clause === 'cancelPulls' && markDir === 1))
      clause = null
  }
  const share = { sajuParts, text: shareWords(sajuParts, clause, L, markDir === 0) }

  // ── 7. Where each one lands ──
  const sajuSide = cross?.saju ?? (cross?.other?.side === 'saju' ? cross.other : cross?.theme)
  const sajuArea = sajuSide?.area ?? null
  const overlap: SkySide | null =
    cross?.other?.side === 'sky' &&
    cross.other.driverRank === null &&
    !!sajuArea &&
    cross.other.area === sajuArea
      ? cross.other
      : null
  const nearest: SkySide | null = cross?.sky ?? (cross?.other?.side === 'sky' ? cross.other : null)
  const agree: string[] = []
  if (sajuArea) {
    const sa = AGREE_AREA[sajuArea][L]
    const base = BASE[L]
    // 그날 문장이 'both' 면 그 문장의 점성 접촉으로 견준다(카드 점성 줄이 그날 1위라 다를 때도).
    const agreeAstro = bothSky ?? astro
    if (agreeAstro) {
      const aArea = agreeAstro.area ?? null
      if (agreeAstro.sky)
        agree.push(
          L === 'ko'
            ? `사주는 ${sa} 쪽에 닿아요. ${SKY_EVENT.agree.ko}`
            : `Saju lands on ${sa}. ${SKY_EVENT.agree.en}`
        )
      else if (aArea && aArea === sajuArea) {
        // 카드 점성 줄이 아닌 접촉이면 어느 접촉인지 붙인다.
        const via =
          agreeAstro !== astro && agreeAstro.contact ? contactWords(agreeAstro.contact) : ''
        agree.push(
          L === 'ko'
            ? `둘 다 ${sa} 쪽에 닿아요${via ? `(${via})` : ''}. ${base}`
            : `Both land on ${sa}${via ? `, through ${via}` : ''}. ${base}`
        )
      } else if (aArea)
        agree.push(
          L === 'ko'
            ? `사주는 ${sa} 쪽, 점수에 든 점성은 ${AGREE_AREA[aArea].ko} 쪽에 닿아요. 둘은 자주 다른 쪽을 가리켜요.`
            : `Saju lands on ${sa}; the astrology that counted lands on ${AGREE_AREA[aArea].en}. The two often point at different parts of life.`
        )
      else {
        const nm = agreeAstro.label.replace(/^The /, 'the ').replace(/^Moon/, 'the Moon')
        agree.push(
          L === 'ko'
            ? `사주는 ${sa} 쪽에 닿아요. 점수에 든 점성(${agreeAstro.label})은 ${tu ? '출생시각이 없어 ' : ''}삶의 한 부분에 묶이지 않아요.`
            : `Saju lands on ${sa}. The astrology that counted (${nm}) isn’t tied to one part of life${tu ? ' without a birth time' : ''}.`
        )
      }
      if (overlap && aArea !== sajuArea)
        agree.push(
          L === 'ko'
            ? `점수에 들지 않은 접촉(${contactWords(overlap.contact)})도 ${sa} 쪽에 닿아요. ${base}`
            : `An uncounted contact, ${contactWords(overlap.contact)}, lands on ${sa} too. ${base}`
        )
    } else if (overlap) {
      agree.push(
        L === 'ko'
          ? `사주는 ${sa} 쪽에 닿아요. 점성 접촉(${contactWords(overlap.contact)})도 거기 닿지만, 점수에 들 만큼 크지 않았어요. ${base}`
          : `Saju lands on ${sa}. An astrology contact lands there too, ${contactWords(overlap.contact)}, but it was too small to count. ${base}`
      )
    } else if (nearest) {
      agree.push(
        L === 'ko'
          ? `사주는 ${sa} 쪽에 닿아요. 점성은 점수에 들지 않았고, 가장 가까운 접촉(${contactWords(nearest.contact)})은 ${AGREE_AREA[nearest.area].ko} 쪽에 닿아요.`
          : `Saju lands on ${sa}. Nothing from astrology counted; its nearest contact, ${contactWords(nearest.contact)}, lands on ${AGREE_AREA[nearest.area].en}.`
      )
    } else
      agree.push(
        L === 'ko'
          ? `사주는 ${sa} 쪽에 닿아요. 점성은 점수에 들지 않아서 견줄 게 없어요.`
          : `Saju lands on ${sa}. Nothing from astrology counted, so there is nothing to compare.`
      )
  }

  // ── 8. 점수에 들지 않은 그날 정확한 접촉 ──
  const counted = new Set(astroG.map((g) => g.contact).filter(Boolean))
  const also = (facts?.contacts ?? [])
    .filter((x) => !counted.has(x))
    .filter((x) => !(tu && PERSONAL_POINTS.has(x.body) && PERSONAL_POINTS.has(x.target)))
    .map((x) => cap(contactWords(x)))

  // ── 9. 출력 ──
  const tagOf = (g: Group): ReasonTag =>
    g.sign === 'mixed' || g.sign === 0
      ? { size: null, dir: 'mix' }
      : {
          size: g.imp >= 4 ? 'big' : g.imp >= 2.5 ? 'medium' : 'small',
          dir: g.sign > 0 ? 'lift' : 'pull',
        }
  const waysOf = (g: Group): string | undefined => {
    if (g.members.length < 2) return undefined
    if (g.key === 'hours+' || g.key === 'hours-') return hoursWaysWords(g.members.length, L)
    const seen = new Map<string, number>()
    for (const m of g.members) {
      const d = m.desc || m.d.name
      seen.set(d, (seen.get(d) ?? 0) + 1)
    }
    return waysWords(g.members.length, [...seen], L)
  }
  const reason = (g: Group, as: 'lead' | 'row' | 'fold'): PlainReason => {
    const lift = g.members.filter((m) => m.signed > 0).reduce((a, m) => a + m.signed, 0)
    const pull = g.members.filter((m) => m.signed < 0).reduce((a, m) => a - m.signed, 0)
    const r: PlainReason = {
      key: g.key,
      system: g.system,
      text: cap(as === 'lead' ? g.label : (g.card ?? g.long)),
      long: cap(g.long),
      tag: tagOf(g),
      lift: round2(lift),
      pull: round2(pull),
    }
    if (g.when) r.when = g.when
    if (as === 'lead' && g.mean) r.mean = g.mean
    const w = waysOf(g)
    if (as === 'fold' && w) r.ways = w
    return r
  }
  const sajuRows = lines.map((g, i) => reason(g, i === 0 ? 'lead' : 'row'))
  // 'Why:' 한 문장 — 카드가 이미 고른 줄에서(새 판단 없음). 사주: 표시가 있는 날(좋은 날 올림 ·
  // 쉬어 가는 날 내림)은 먼저 띠 방향이 표시와 같은 줄('Medium lift' · 'Small pull') 가운데 그 쪽이
  // 가장 큰 줄, 같으면 앞 줄. 섞인 줄('push and pull')은 올림 · 내림이 둘 다 커서 그 쪽 크기만으로
  // 고르면 같은 방향 줄을 이기고, 문장이 표시를 설명하지 못한다(리뷰: 좋은 날에 'push and pull' +
  // 'small pull'). 같은 방향 줄이 없을 때만 그 쪽이 가장 큰 줄(섞인 줄 포함), 보통 날이면 첫 줄
  // (그날 문장의 사주 사실). 점성: 카드 점성 줄 그대로(없으면 'too little to count').
  let top = 0
  if (markDir !== 0) {
    const side = (r: PlainReason) => (markDir > 0 ? r.lift : r.pull)
    const want: ReasonTag['dir'] = markDir > 0 ? 'lift' : 'pull'
    const same = sajuRows.flatMap((r, i) => (r.tag.dir === want ? [i] : []))
    const pool = same.length ? same : sajuRows.map((_, i) => i)
    top = pool[0] ?? 0
    for (const i of pool) if (side(sajuRows[i]) > side(sajuRows[top])) top = i
  }
  const topG = lines[top]
  const sajuPhrase = topG ? phraseOf(topG, tagOf(topG)) : null
  const astroPhrase = astro ? phraseOf(astro, tagOf(astro)) : null
  const quiet = anySky ? 'small' : 'none'
  const because = {
    text: becauseWords(sajuPhrase, astroPhrase, quiet, L),
    saju: topG ? top : -1,
    astro: !!astro,
    // 압축 달력 'Why:' — 같은 줄 · 같은 이름에서 더 큰 절 하나(T2 · T4). text 는 그대로다.
    short: becauseShortWords(sajuPhrase, astroPhrase, quiet, L),
  }
  const ev: PlainEvidence = {
    verdict,
    ...(verdictSub ? { verdictSub } : {}),
    balance: { lift: round2(lifts), pull: round2(pulls) },
    saju: sajuRows,
    astro: astro ? reason(astro, 'lead') : null,
    ...(astroMore ? { astroMore } : {}),
    ...(astro ? {} : { astroNone: anySky ? 'small' : 'none' }),
    share,
    because,
    groups: [...sajuG, ...astroG].map((g) => reason(g, 'fold')),
    agree,
    also,
  }
  const details: PlainRow[] = [...sajuG, ...astroG].map((g) => {
    const t = tagOf(g)
    return {
      label: `${g.system === 'saju' ? (L === 'ko' ? '사주' : 'Saju') : L === 'ko' ? '점성' : 'Astrology'} · ${tagWords(t, L).toLowerCase()}`,
      head: cap(g.label),
      text: g.details,
      key: g.key,
    }
  })
  return { ev, leadPushPull, details, verdictOk }
}

/** 지지 → 오행(한국어 한 글자). */
function branchElement(b: string): string {
  return (
    (
      {
        子: '수',
        丑: '토',
        寅: '목',
        卯: '목',
        辰: '토',
        巳: '화',
        午: '화',
        未: '토',
        申: '금',
        酉: '금',
        戌: '토',
        亥: '수',
      } as Record<string, string>
    )[b] ?? ''
  )
}

/** 받침에 따른 '을/를'. */
function josaObj(word: string): string {
  return josa(word, '을', '를').slice(word.length)
}
/** 받침에 따른 '과/와'. */
function josaWith(word: string): string {
  return josa(word, '과', '와').slice(word.length)
}

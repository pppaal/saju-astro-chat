/**
 * 궁합 상담 데이터 맨 앞 '== Reading (decided in code) ==' — 판정을 코드가 내린다(엔진이 판단, LLM 은 표현).
 *
 *   - 총평: 무료 궁합 페이지·차트 팝업(CompatChartModal)과 *같은* buildCompatReport 의 판정 총점 →
 *     compatVerdictTotal(헤드라인 점수 = 페이지 큰 숫자, 없으면 막대 평균) → 같은 구간(compatVerdictTier)의
 *     판정 말 + 페이지 등급 말(compatHeadlineGrade), 그리고 같은 리포트의 crossVerdict(동·서 한 방향인지).
 *     그래서 페이지·팝업·상담 답이 총평에서 어긋날 수 없다.
 *   - 문장은 상담 자료용 보통 말이다: 점수·구간·방향은 페이지와 같고, 페이지의 비유 문장은 싣지 않는다
 *     (모델이 자료의 말투를 그대로 배운다).
 *   - 통하는 점 상위 3 · 마찰 상위 3: 코드 무게로 고른다(일간 · 일지 · 용신/오행 보완 · 배우자 별 · 도화/홍염 ·
 *     태양/달/금성/화성/ASC 접촉 · 하우스 오버레이). 각 줄은 쉬운 말 한 줄 + 근거(괄호) + 체계.
 *   - 두 체계가 같은 말을 하는 주제 한 줄(같은 주제·같은 방향의 사주·점성 근거가 둘 다 있을 때).
 *   - 연인 · 부부로 읽을 사이가 아니면(love = false: 친구 · 가족 · 동료) 배우자 별 · 결혼 신호 · 도화 · 홍염을 빼고
 *     나머지 줄도 사랑 말 없이 적는다. 총점과 판정 말은 같은 값이다.
 *
 * 새 점성·사주 계산은 없다 — 리포트(시너스트리 뷰·기둥 관계·삼합/방합·배우자 별·오행 균형)와 용신을
 * 읽어 무게만 매긴다. 순수 함수(시계 없음).
 */
import type { CompatReport } from './compatReport'
import type { SynAspectView } from './synastryView'
import type { SajuCompatPillarRel } from './sajuSynastryFacts'
import {
  HONGYEOM_BY_DAY_STEM,
  spouseStarsFor,
  type SajuPillarInput,
  type SpouseStarGender,
} from './sajuSynastryData'
import { compatVerdictTier, compatVerdictTotal, type CompatVerdictTier } from './compatBandVerdict'
import { compatHeadlineGrade, compatHeadlineScore } from './freeReport/buildNarrative'
import { josa } from '@/lib/utils/josa'
import { DOHWA_BY_DAY_BRANCH } from '@/lib/saju/shinsal'
import { ELEMENT_KO_TO_EN } from '@/lib/saju/constants'
import type { YongsinResult } from '@/lib/saju/yongsin'

type Lang = 'ko' | 'en'
export type CodeVerdictDir = 'bond' | 'friction'
/** 주제 — 두 체계가 같은 말을 하는지 맞춰 보는 단위. */
export type CodeVerdictTheme = 'pull' | 'feel' | 'commit' | 'core' | 'clash'

export interface CodeVerdictItem {
  dir: CodeVerdictDir
  weight: number
  theme: CodeVerdictTheme
  system: 'saju' | 'astro'
  /** 쉬운 말 한 줄 + 근거(괄호). */
  text: string
}

export interface CompatCodeVerdict {
  /** 어떤 체계로 판정했나 — 한쪽만 켜졌으면 그 체계의 밴드만. */
  scope: 'both' | 'saju' | 'astro'
  /** 판정 총점(0~100) — 궁합 페이지 큰 숫자와 같은 값(없으면 막대 평균). 판정할 재료가 없으면 null. */
  total: number | null
  /** 페이지·차트 히어로와 같은 총점 구간의 판정 — 상담 자료용 보통 말. */
  verdict: string | null
  /** 페이지 점수 링 옆 등급 말 — 헤드라인 점수가 있을 때만. */
  grade: string | null
  tone: NonNullable<CompatReport['crossVerdict']>['tone'] | null
  toneText: string | null
  bonds: CodeVerdictItem[]
  frictions: CodeVerdictItem[]
  agree: string | null
}

export interface CompatCodeVerdictInput {
  /** buildCompatReport 결과 — 차트 팝업과 같은 입력으로 만든 것. */
  report: CompatReport
  lang: Lang
  scope: 'both' | 'saju' | 'astro'
  nameA?: string | null
  nameB?: string | null
  genderA?: SpouseStarGender
  genderB?: SpouseStarGender
  /** 리포트에 넘긴 기둥(년·월·일·시) — 시간 미상이면 시주는 빼고 본다. */
  pillarsA?: SajuPillarInput[] | null
  pillarsB?: SajuPillarInput[] | null
  timeUnknownA?: boolean
  timeUnknownB?: boolean
  yongsinA?: YongsinResult | null
  yongsinB?: YongsinResult | null
  /**
   * 두 사람 개인행성 접촉 전부(computeSynastryContacts — 리포트와 같은 natal·같은 마스크). 있으면 점성
   * 끌림·마찰을 차트 뷰의 8개(report.synView.aspects)가 아니라 이 목록에서 고른다 — 8개 안에 외행성·
   * 교점 접촉이 자리를 차지해 태양-달 사각 같은 무거운 접촉이 순위에서 빠지지 않게.
   */
  contacts?: SynAspectView[] | null
  /**
   * 연애 · 결혼으로 읽을 사이인가(기본 true). false(친구 · 가족 · 형제자매 · 동료 · 동업자)면 배우자 별 · 결혼
   * 신호 · 도화 · 홍염을 싣지 않고, 일지 · 하우스 · 행성의 뜻을 사랑 말 없이 적는다.
   */
  love?: boolean
}

const TOP = 3
/** '두 체계가 같은 말' — 양쪽 근거 무게가 각각 이 값 이상일 때만(수성 한 줄 같은 약한 근거는 빼려고). */
const AGREE_MIN = 2
const GEN: Record<string, string> = { 목: '화', 화: '토', 토: '금', 금: '수', 수: '목' }
const PILLAR_EN: Record<string, string> = { 년: 'year', 월: 'month', 일: 'day', 시: 'hour' }
type Words = { ko: string; en: string }

/** 총점 구간의 판정 말. */
export const VERDICT_WORDS: Record<CompatVerdictTier, Words> = {
  profound: { ko: '아주 잘 맞는 사이', en: 'a very good match' },
  complementary: {
    ko: '잘 맞는 사이, 서로 다른 점이 도움이 되고 가끔 부딪힘',
    en: 'a good match whose differences help, with some friction',
  },
  moderate: {
    ko: '통하는 점과 맞춰 갈 점이 함께 있음, 둘 다 노력하면 좋아짐',
    en: 'some things fit and some take work, better when both make an effort',
  },
  challenging: {
    ko: '쉽지 않은 사이, 부딪히는 점을 조심',
    en: 'not easy, so watch where they clash',
  },
  apart: { ko: '많이 다른 사이, 천천히 가까워지기', en: 'very different, so take it slowly' },
}

/**
 * 페이지의 등급 말 — 한 등급만 상담용으로 바꾼다. '무난한 궁합'은 점수 옆에서는 괜찮지만 답에 옮겨지면 두 사람에게
 * '보통'이라는 성적표로 들렸다.
 */
export function counselorGrade(score: number, lang: Lang): string {
  const grade = compatHeadlineGrade(score, lang)
  return grade === '무난한 궁합' ? '함께 맞춰 가는 사이' : grade
}

/** 두 체계의 방향(crossVerdict.tone)을 옮긴 말 — 사랑 말이 없어 어느 사이에나 쓴다. */
export const TONE_WORDS: Record<NonNullable<CompatCodeVerdict['tone']>, Words> = {
  aligned: {
    ko: '사주와 점성이 같은 쪽, 서로 편한 사이',
    en: 'saju and astrology point the same way, easy with each other',
  },
  mixed: {
    ko: '사주와 점성 중 한쪽은 잘 맞고 한쪽은 부딪힘',
    en: 'one system shows ease and the other friction',
  },
  tension: {
    ko: '사주와 점성이 모두 부딪히는 점을 보임, 안 맞는다는 뜻이 아니라 맞춰 가야 하는 사이',
    en: 'saju and astrology both show friction: not a mismatch, but it takes work',
  },
  neutral: {
    ko: '맞는 점과 부딪히는 점이 비슷함, 극적이지 않아도 오래가는 사이',
    en: 'ease and friction are about even: not dramatic, but it lasts',
  },
}

/** 각의 이름 — 시너스트리 목록과 같은 관계어. */
const ASPECT_NAME: Record<string, Words> = {
  conjunction: { ko: '결합', en: 'conjunction' },
  trine: { ko: '조화', en: 'trine' },
  sextile: { ko: '협력', en: 'sextile' },
  square: { ko: '긴장', en: 'square' },
  opposition: { ko: '대립', en: 'opposition' },
  quincunx: { ko: '미세조정', en: 'quincunx' },
}
const STRENGTH_KO: Record<string, string> = { 강하게: '강함', 또렷이: '보통', 은은히: '약함' }

/**
 * 행성이 두 사람 사이에서 뜻하는 것 — 사람이 하는 일로 적는다(답이 이 말을 그대로 옮기므로 '추진력'
 * 같은 힘의 이름은 쓰지 않는다. '성격 × 감정'은 답에서 "감정이 서로 잘 받아들여요"가 됐다).
 * plain = 연인이 아닌 두 사람에게 쓰는 말.
 */
export const PLANET_WORDS: Record<string, Words & { plain?: Words }> = {
  Sun: { ko: '평소 행동하는 방식', en: 'usual way of acting' },
  Moon: { ko: '마음이 편하고 상하는 이유', en: 'need to feel at ease' },
  Mercury: { ko: '말하고 생각하는 방식', en: 'way of talking and thinking' },
  Venus: {
    ko: '애정 표현과 취향',
    en: 'way of showing affection, and taste',
    plain: { ko: '다정함과 취향', en: 'way of being kind, and taste' },
  },
  Mars: {
    ko: '욕망, 먼저 하자고 나서는 방식',
    en: 'desire and way of pushing for things',
    plain: { ko: '먼저 하자고 나서는 방식', en: 'way of pushing for things' },
  },
  Ascendant: { ko: '처음 보는 사람 앞에서의 태도', en: 'way of acting with new people' },
  Jupiter: { ko: '베풀고 믿어 주는 방식', en: 'way of giving and trusting' },
  Saturn: { ko: '약속과 규칙을 대하는 방식', en: 'way of handling promises and rules' },
  Uranus: {
    ko: '갑자기 바꾸거나 혼자 있으려는 면',
    en: 'habit of changing plans or needing space',
  },
  Neptune: { ko: '이상과 기대', en: 'hopes and expectations' },
  Pluto: { ko: '끝까지 알려 하고 놓지 않는 면', en: 'habit of digging in and not letting go' },
  Node: { ko: '배워야 할 것', en: 'life lessons' },
  'True Node': { ko: '배워야 할 것', en: 'life lessons' },
}

/** 근거 묶음 무게 — 가장 센 것 + 같은 종류가 더 있으면 하나당 0.5. */
const groupWeight = (ws: number[]) => Math.max(...ws) + 0.5 * (ws.length - 1)

export function buildCompatCodeVerdict(input: CompatCodeVerdictInput): CompatCodeVerdict {
  const { report, lang, scope } = input
  const love = input.love !== false
  const en = lang === 'en'
  const L = (ko: string, e: string) => (en ? e : ko)
  const A = (input.nameA || '').trim() || 'A'
  const B = (input.nameB || '').trim() || 'B'
  const nm = (side: 'A' | 'B') => (side === 'A' ? A : B)
  const other = (side: 'A' | 'B') => (side === 'A' ? B : A)
  const el = (e: string) => (en ? (ELEMENT_KO_TO_EN[e] ?? e) : e)
  const pil = (p: string) => (en ? (PILLAR_EN[p] ?? p) : p)
  const items: CodeVerdictItem[] = []
  const add = (it: CodeVerdictItem) => items.push(it)

  // ─── 사주 ───────────────────────────────────────────────────────────────────
  if (scope !== 'astro') {
    const dm = report.dayMaster
    const dayStemCombine = report.pillarRelations.some(
      (r) =>
        r.layer === 'stem' && r.aPillar === '일' && r.bPillar === '일' && r.tags.includes('천간합')
    )
    if (dm) {
      const eA = el(dm.aEl)
      const eB = el(dm.bEl)
      const known = (g: SpouseStarGender) => g === 'male' || g === 'female'
      // B 가 A 의 배우자 별(A 관점 십성) / A 가 B 의 배우자 별.
      const partnerForA =
        known(input.genderA) && !!dm.bToA && spouseStarsFor(input.genderA).has(dm.bToA)
      const partnerForB =
        known(input.genderB) && !!dm.aToB && spouseStarsFor(input.genderB).has(dm.aToB)
      if (dayStemCombine) {
        add({
          dir: 'bond',
          weight: 5,
          theme: 'pull',
          system: 'saju',
          text: L(
            `두 사람의 본바탕(일간)이 서로 합해요(${dm.aStem}·${dm.bStem} 천간합) — ${love ? '서로를 강하게 끌어당기는 전통적인 인연 표시예요' : '서로에게 자연스럽게 정이 가는 전통적인 표시예요'}`,
            `Your core selves combine (day masters ${dm.aStem} and ${dm.bStem} combine): a classic sign of ${love ? 'a strong mutual pull' : 'two people who take to each other'}`
          ),
        })
      } else if (dm.relation === 'generate') {
        const aFeeds = GEN[dm.aEl] === dm.bEl
        const giver = aFeeds ? A : B
        const taker = aFeeds ? B : A
        add({
          dir: 'bond',
          weight: 3,
          theme: 'core',
          system: 'saju',
          text: L(
            `${giver}의 본바탕이 ${josa(taker, '을/를')} 돕는 쪽이에요(${aFeeds ? eA : eB}생${aFeeds ? eB : eA}) — 챙겨 주는 일이 ${giver}에게서 더 쉽게 나와요`,
            `${giver}'s nature helps ${taker}'s (${aFeeds ? eA : eB} feeds ${aFeeds ? eB : eA}): ${giver} tends to be the one who gives support`
          ),
        })
      } else if (dm.relation === 'same') {
        const rival = dm.bToA === '겁재'
        add({
          dir: rival ? 'friction' : 'bond',
          weight: 1.5,
          theme: 'core',
          system: 'saju',
          text: rival
            ? L(
                `본바탕이 같은 ${eA}인데 음양이 달라요(${dm.aStem}·${dm.bStem}) — 서로를 빨리 알아보지만 주도권을 두고 겨루기 쉬워요`,
                `The same core element with opposite polarity (both ${eA}: ${dm.aStem} and ${dm.bStem}): you read each other fast but can compete for the lead`
              )
            : L(
                `본바탕이 같은 ${eA}예요(${dm.aStem}·${dm.bStem}) — 세상을 보는 눈이 닮아 동료처럼 편해요`,
                `The same core element (both ${eA}: ${dm.aStem} and ${dm.bStem}): you see the world alike, like close peers`
              ),
        })
      } else {
        const ctrl = dm.relation === 'aControlsB' ? 'A' : 'B'
        const partner = love && (partnerForA || partnerForB)
        const eC = ctrl === 'A' ? eA : eB
        const eO = ctrl === 'A' ? eB : eA
        if (partner) {
          const head =
            partnerForA && partnerForB
              ? L('두 사람은 서로가 서로의', "You are each other's")
              : partnerForA
                ? L(`${josa(B, '은/는')} ${A}의`, `${B} is ${A}'s`)
                : L(`${josa(A, '은/는')} ${B}의`, `${A} is ${B}'s`)
          add({
            dir: 'bond',
            weight: 3,
            theme: 'commit',
            system: 'saju',
            text: L(
              `${head} 전통적인 배우자 십성이에요(${eC}극${eO}) — 결혼 상대로 보는 옛 표시예요`,
              `${head} classic partner star (${eC} shapes ${eO}): a traditional sign of marriage`
            ),
          })
        } else {
          add({
            dir: 'friction',
            weight: 2.5,
            theme: 'clash',
            system: 'saju',
            text: L(
              `${nm(ctrl)}의 본바탕이 ${josa(other(ctrl), '을/를')} 누르는 쪽이에요(${eC}극${eO}) — ${josa(nm(ctrl), '이/가')} 지시하거나 따지는 쪽으로 느껴지기 쉬워요`,
              `${nm(ctrl)}'s nature presses on ${other(ctrl)}'s (${eC} controls ${eO}): ${nm(ctrl)} can come across as controlling or critical`
            ),
          })
        }
      }
    }

    // 기둥 관계 — 종류·일지 관여도·누구 배우자 자리인지로 묶어 한 줄씩. 관계의 이름은 괄호(ev)에 있다. 뒤에는
    // 두 사람이 겪을 일만 메모처럼 적는다 — '서로 서먹해요' 같은 문장으로 적으면 답이 그대로 옮겨 글자가
    // 사람처럼 굴었다.
    type Kind = 'union' | 'hard' | 'grudge' | 'break' | 'stemclash' | 'combine'
    const kindOf = (r: SajuCompatPillarRel): Kind | null => {
      if (r.layer === 'stem') return r.tone === 'bond' ? 'combine' : 'stemclash'
      if (r.tone === 'bond') return 'union'
      if (r.tone === 'clash') return 'hard'
      if (r.tone === 'friction') return 'grudge'
      if (r.tags.includes('파')) return 'break'
      return null
    }
    const groups = new Map<
      string,
      { kind: Kind; level: number; owner: string; rels: SajuCompatPillarRel[] }
    >()
    for (const r of report.pillarRelations) {
      const kind = kindOf(r)
      if (!kind) continue
      const bothDay = r.aPillar === '일' && r.bPillar === '일'
      // 일간끼리의 천간합은 위 일간 줄이 이미 실었다.
      if (bothDay && kind === 'combine') continue
      const level = bothDay ? 2 : r.isDayInvolved ? 1 : 0
      const owner = level === 1 ? (r.aPillar === '일' ? 'A' : 'B') : '-'
      const key = `${level}:${kind}:${owner}`
      const g = groups.get(key) ?? { kind, level, owner, rels: [] }
      g.rels.push(r)
      groups.set(key, g)
    }
    // 일지 — 연인 · 부부에게는 배우자 자리, 아닌 사이에게는 그냥 일지(가장 가까이 지낼 때의 모습). 천간의 관계는
    // 일간(그 사람 자신)의 일이라 배우자 자리라고 부르지 않는다.
    const seatKo = love ? '배우자 자리' : '일지'
    const seatsKo = love ? '배우자 자리(일지)' : '일지'
    const seatEn = love ? 'spouse seat' : 'day branch'
    const seatsEn = love ? 'spouse seats' : 'day branches'
    const TAG_EN: Record<string, string> = {
      천간합: 'combine',
      천간충: 'clash',
      육합: 'union',
      충: 'clash',
      형: 'punishment',
      자형: 'self-punishment',
      해: 'harm',
      파: 'break',
      원진: 'resentment',
    }
    const relTag = (r: SajuCompatPillarRel) =>
      en
        ? `${A} ${pil(r.aPillar)} ${r.aChar} + ${B} ${pil(r.bPillar)} ${r.bChar} ${r.tags.map((t) => TAG_EN[t] ?? t).join('+')}`
        : `${A} ${r.aPillar} ${r.aChar}·${B} ${r.bPillar} ${r.bChar} ${r.tags.join('·')}`
    const W: Record<Kind, [number, number, number]> = {
      // [두 일지, 한쪽 일지, 일지 없음]
      union: [5, 2.5, 1],
      combine: [5, 2.5, 1],
      hard: [5, 2.5, 1],
      stemclash: [3, 2, 0.5],
      grudge: [3, 1.5, 0.5],
      break: [1.5, 0.5, 0],
    }
    for (const g of groups.values()) {
      const ws = g.rels.map((r) => {
        const base = W[g.kind][2 - g.level]
        // 두 일지가 형(刑)이면 충보다 한 칸 가볍다.
        return g.kind === 'hard' && g.level === 2 && !r.tags.includes('충') ? 4 : base
      })
      const weight = groupWeight(ws)
      if (weight <= 0) continue
      const ev = `(${g.rels.map(relTag).join('; ')})`
      const seat = g.owner === 'A' ? A : B
      const own = g.kind === 'combine' || g.kind === 'stemclash'
      const placeKo = own ? '일간과' : `${seatKo}와`
      const placeEn = own ? 'day master' : seatEn
      const seatOther = g.owner === 'A' ? B : A
      const dir: CodeVerdictDir = g.kind === 'union' || g.kind === 'combine' ? 'bond' : 'friction'
      let text: string
      let theme: CodeVerdictTheme
      if (g.level === 2) {
        theme =
          g.kind === 'union' ? 'feel' : g.kind === 'grudge' || g.kind === 'break' ? 'feel' : 'clash'
        text =
          g.kind === 'union'
            ? L(
                `두 사람의 ${seatsKo} ${ev} — ${love ? '함께 사는 생활이' : '가까이 지내기가'} 편한 편`,
                `Your ${seatsEn} ${ev}: ${love ? 'living together' : 'being around each other'} comes easily`
              )
            : g.kind === 'hard'
              ? L(
                  `두 사람의 ${seatsKo} ${ev} — 생활 습관과 바라는 것이 달라 다투기 쉬움`,
                  `Your ${seatsEn} ${ev}: you argue because daily habits and needs often differ`
                )
              : g.kind === 'stemclash'
                ? L(
                    `두 사람의 본바탕(일간) ${ev} — 의견이 갈리면 둘 다 물러서기 어려움`,
                    `Your day masters ${ev}: when you disagree, neither finds it easy to back down`
                  )
                : g.kind === 'grudge'
                  ? L(
                      `두 사람의 ${seatsKo} ${ev} — 서운해도 말하지 않고 쌓아 두기 쉬움`,
                      `Your ${seatsEn} ${ev}: you tend to keep small hurts to yourselves`
                    )
                  : L(
                      `두 사람의 ${seatsKo} ${ev} — 함께 세운 계획을 중간에 바꾸기 쉬움`,
                      `Your ${seatsEn} ${ev}: you tend to change shared plans midway`
                    )
      } else if (g.level === 1) {
        theme =
          g.kind === 'union'
            ? 'feel'
            : g.kind === 'combine'
              ? 'pull'
              : g.kind === 'grudge'
                ? 'feel'
                : 'clash'
        text =
          dir === 'bond'
            ? L(
                `${seat}의 ${placeKo} ${seatOther}의 사주 ${ev} — 함께 있으면 편한 편`,
                `${seat}'s ${placeEn} and ${seatOther}'s chart ${ev}: being together feels easy`
              )
            : g.kind === 'grudge'
              ? L(
                  `${seat}의 ${placeKo} ${seatOther}의 사주 ${ev} — 불만을 말하지 않고 쌓아 두기 쉬움`,
                  `${seat}'s ${placeEn} and ${seatOther}'s chart ${ev}: complaints often stay unspoken`
                )
              : g.kind === 'stemclash'
                ? L(
                    `${seat}의 일간과 ${seatOther}의 사주 ${ev} — 의견이 갈리면 ${josa(seat, '이/가')} 물러서기 어려움`,
                    `${seat}'s day master and ${seatOther}'s chart ${ev}: when you disagree, ${seat} finds it hard to back down`
                  )
                : L(
                    `${seat}의 ${placeKo} ${seatOther}의 사주 ${ev} — ${love ? '함께 사는 방식을 두고' : '가까이 오래 지내면 습관을 두고'} 다투기 쉬움`,
                    `${seat}'s ${placeEn} and ${seatOther}'s chart ${ev}: you argue about ${love ? 'how to live together' : 'habits and pace when you spend long hours together'}`
                  )
      } else {
        theme = dir === 'bond' ? 'pull' : 'clash'
        text =
          dir === 'bond'
            ? L(
                `두 사람의 바깥 기둥 ${ev} — 가족·사회생활에서 손발이 맞는 편`,
                `Your outer pillars ${ev}: you work well together in family and social life`
              )
            : L(
                `두 사람의 바깥 기둥 ${ev} — 가족·일정 같은 바깥일로 다투기 쉬움`,
                `Your outer pillars ${ev}: you argue about outside matters such as family and schedules`
              )
      }
      add({ dir, weight, theme, system: 'saju', text })
    }

    // 삼합·방합 — 두 사주가 함께 완성하는 국(3지 모두).
    for (const c of report.branchCombos) {
      if (c.completion !== 'full') continue
      add({
        dir: 'bond',
        weight: c.isDayInvolved ? 3 : 2,
        theme: 'pull',
        system: 'saju',
        text: L(
          `두 사주가 함께 ${el(c.element)}의 ${josa(c.type, '을/를')} 완성해요(${c.branches.join('')}) — 예부터 무엇이든 같이 하려는 사이로 봐요`,
          `Together your charts complete a ${el(c.element)} ${c.type === '삼합' ? 'trine' : 'directional'} set (${c.branches.join('')}): neither has all three alone, and it is read as two people who do things together`
        ),
      })
    }

    // 배우자 별이 상대 일지(배우자 자리) 정기에 — 일간끼리의 배우자 별은 위 일간 줄이 실었다.
    for (const s of love ? report.spouseStars : []) {
      if (!s.isDayPillar || s.source !== 'branch') continue
      const who = s.from === 'A' ? A : B
      const partner = s.from === 'A' ? B : A
      add({
        dir: 'bond',
        weight: 3,
        theme: 'commit',
        system: 'saju',
        text: L(
          `${partner}의 배우자 자리(일지 ${s.char})가 ${who}에게 배우자 십성이에요 — 결혼 상대로 보이는 전통적인 표시예요`,
          `${partner}'s spouse seat (day branch ${s.char}) is a partner star for ${who}: a classic marriage signal`
        ),
      })
    }

    // 용신 보완 — 내게 가장 필요한 오행이 상대 사주에 있나 / 이미 짐이 되는 오행이 상대 사주에 많나.
    const eb = report.elementBalance
    if (eb) {
      const yong = (side: 'A' | 'B', y: YongsinResult | null | undefined) => {
        if (!y?.primaryYongsin) return
        const partnerCnt = side === 'A' ? eb.b : eb.a
        const n = partnerCnt[y.primaryYongsin] ?? 0
        if (n >= 1)
          add({
            dir: 'bond',
            weight: n >= 2 ? 3 : 1.5,
            theme: 'core',
            system: 'saju',
            text: L(
              `${other(side)} 사주에 ${nm(side)}에게 가장 필요한 오행인 ${josa(el(y.primaryYongsin), '이/가')} 있어요(${n}개) — 함께 있으면 ${josa(nm(side), '이/가')} 더 안정되는 편이에요`,
              `${other(side)} brings ${el(y.primaryYongsin)}, the element ${nm(side)}'s chart needs most (${n} in ${other(side)}'s chart): ${nm(side)} tends to feel steadier with ${other(side)}`
            ),
          })
        const kib = y.kibsin && y.kibsin !== y.primaryYongsin ? y.kibsin : null
        const k = kib ? (partnerCnt[kib] ?? 0) : 0
        if (kib && k >= 2)
          add({
            dir: 'friction',
            weight: k >= 3 ? 2 : 1.5,
            theme: 'core',
            system: 'saju',
            text: L(
              `${other(side)} 사주에 ${nm(side)}에게 이미 짐이 되는 오행인 ${josa(el(kib), '이/가')} 많아요(${k}개) — ${josa(nm(side), '이/가')} 답답하거나 지치기 쉬워요`,
              `${other(side)} adds more ${el(kib)}, the element that already weighs on ${nm(side)} (${k} in ${other(side)}'s chart): ${nm(side)} can feel crowded or drained`
            ),
          })
      }
      yong('A', input.yongsinA)
      yong('B', input.yongsinB)
    }

    // 끌림 별 — 도화(일지 기준)·홍염(일간 기준)이 상대 지지에.
    const pa = (input.timeUnknownA ? input.pillarsA?.slice(0, 3) : input.pillarsA) ?? []
    const pb = (input.timeUnknownB ? input.pillarsB?.slice(0, 3) : input.pillarsB) ?? []
    if (love && pa[2]?.branch && pb[2]?.branch) {
      const hits: { w: number; ev: string }[] = []
      const PL = ['년', '월', '일', '시']
      const star = (side: 'A' | 'B', mine: SajuPillarInput[], theirs: SajuPillarInput[]) => {
        const seat = DOHWA_BY_DAY_BRANCH[mine[2].branch]
        const charm = HONGYEOM_BY_DAY_STEM[mine[2].stem]
        theirs.forEach((p, i) => {
          if (seat && p.branch === seat)
            hits.push({
              w: i === 2 ? 3 : 2,
              ev: L(
                `${nm(side)}의 도화 ${seat} = ${other(side)} ${PL[i]}지`,
                `${nm(side)}'s peach blossom ${seat} = ${other(side)}'s ${pil(PL[i])} branch`
              ),
            })
          if (charm && p.branch === charm)
            hits.push({
              w: 2,
              ev: L(
                `${nm(side)}의 홍염 ${charm} = ${other(side)} ${PL[i]}지`,
                `${nm(side)}'s red charm ${charm} = ${other(side)}'s ${pil(PL[i])} branch`
              ),
            })
        })
      }
      star('A', pa, pb)
      star('B', pb, pa)
      if (hits.length)
        add({
          dir: 'bond',
          weight: groupWeight(hits.map((h) => h.w)),
          theme: 'pull',
          system: 'saju',
          text: L(
            `끌림의 신살(${hits.map((h) => h.ev).join('; ')}) — 연애 감정으로도 몸으로도 서로에게 끌리기 쉬움`,
            `Attraction stars (${hits.map((h) => h.ev).join('; ')}): you are easily attracted to each other, romantically and physically`
          ),
        })
    }
  }

  // ─── 점성 ───────────────────────────────────────────────────────────────────
  const syn = scope !== 'saju' ? report.synView : null
  if (syn) {
    const pair = (x: string, y: string) => [x, y].sort().join('|')
    const BASE: Record<string, number> = {
      'Moon|Sun': 5,
      'Mars|Venus': 5,
      'Moon|Moon': 4,
      'Moon|Venus': 4,
      'Sun|Venus': 4,
      'Mars|Moon': 4,
      'Ascendant|Sun': 4,
      'Ascendant|Moon': 4,
      'Ascendant|Venus': 4,
      'Sun|Sun': 3,
      'Venus|Venus': 3,
      'Mars|Mars': 3,
      'Mars|Sun': 3,
      'Ascendant|Mars': 3,
      'Mercury|Mercury': 2,
    }
    const LUM = new Set(['Sun', 'Moon', 'Venus', 'Mars', 'Ascendant'])
    const baseOf = (x: string, y: string) => {
      const b = BASE[pair(x, y)]
      if (b) return b
      const set = new Set([x, y])
      const lum = [...set].some((p) => LUM.has(p))
      if (set.has('Saturn') && lum) return 3
      if (
        (set.has('Pluto') || set.has('Uranus') || set.has('Neptune') || set.has('Jupiter')) &&
        lum
      )
        return 2.5
      if (set.has('Mercury')) return 1.5
      return 1
    }
    for (const a of input.contacts ?? syn.aspects) {
      if (a.tone === 'neutral') continue
      // 시간 미상인 사람의 달은 하루에 12~15°를 움직여(정오 기준 ±6° 남짓) 어느 접촉이든 orb 를
      // 장담할 수 없다 — 상위 끌림·마찰로 내세우지 않는다(밴드·페이지 점수는 그대로).
      if ((input.timeUnknownA && a.aKey === 'Moon') || (input.timeUnknownB && a.bKey === 'Moon'))
        continue
      const dir: CodeVerdictDir = a.tone === 'harmony' ? 'bond' : 'friction'
      const set = new Set([a.aKey, a.bKey])
      const orbF = a.orb <= 1 ? 1.2 : a.orb <= 3 ? 1 : 0.8
      // 엇박(quincunx)은 보조 각 — 주요 각(합·충·사각·삼각·육각)보다 가볍게 둔다. 같은 무게면 넓은
      // 목록에서 엇박 여럿이 사각·충이나 사주 배우자 자리 충돌보다 앞에 서 버린다.
      const typeF = a.type === 'quincunx' ? 0.6 : 1
      const theme: CodeVerdictTheme =
        dir === 'friction' && set.has('Saturn')
          ? 'commit'
          : dir === 'friction' && (set.has('Mars') || set.has('Pluto'))
            ? 'clash'
            : set.has('Venus') || set.has('Mars')
              ? 'pull'
              : set.has('Moon') || set.has('Mercury')
                ? 'feel'
                : set.has('Saturn')
                  ? 'commit'
                  : 'core'
      const means = (key: string, label: string) => {
        const w = PLANET_WORDS[key]
        return (w && (love ? undefined : w.plain)?.[lang]) ?? w?.[lang] ?? label
      }
      const [mA, mB] = [means(a.aKey, a.a), means(a.bKey, a.b)]
      const fits = a.tone === 'harmony'
      const pull = love && set.has('Venus') && set.has('Mars')
      const name = ASPECT_NAME[a.type]?.[lang] ?? a.label
      add({
        dir,
        weight: Math.round(baseOf(a.aKey, a.bKey) * orbF * typeF * 10) / 10,
        theme,
        system: 'astro',
        text: L(
          `${A}의 ${josa(a.a, '과/와')} ${B}의 ${a.b}(${name}, ${STRENGTH_KO[a.strength] ?? a.strength}): ${A}의 ${mA} × ${B}의 ${mB} = ${fits ? '잘 맞음' : '부딪힘'}${pull ? ', 끌림을 보는 대표 짝' : ''}`,
          `${A}'s ${a.a} and ${B}'s ${a.b} (${name}, ${a.strength}): ${A}'s ${mA} × ${B}'s ${mB} = ${fits ? 'fits' : 'clashes'}${pull ? ', the classic pair for attraction' : ''}`
        ),
      })
    }
    // 하우스 오버레이 — 태양·달·금성·화성이 상대의 1·4·5·7·8 하우스에.
    const OV: Record<number, { w: number; theme: CodeVerdictTheme; ko: string; en: string }> = {
      7: love
        ? { w: 3, theme: 'commit', ko: '동반자 자리', en: 'partnership house' }
        : { w: 3, theme: 'commit', ko: '일대일 관계 자리', en: 'house of one-to-one ties' },
      5: love
        ? { w: 2, theme: 'pull', ko: '연애 자리', en: 'romance house' }
        : { w: 2, theme: 'pull', ko: '즐거움의 자리', en: 'house of play' },
      8: love
        ? { w: 2, theme: 'pull', ko: '깊은 결합 자리', en: 'house of deep merging' }
        : { w: 2, theme: 'pull', ko: '깊은 신뢰 자리', en: 'house of deep trust' },
      1: { w: 2, theme: 'core', ko: '자아 자리', en: 'house of self' },
      4: { w: 1.5, theme: 'feel', ko: '집 자리', en: 'home house' },
    }
    const ovPlanets = new Set(['Sun', 'Moon', 'Venus', 'Mars'])
    const overlay = (from: 'A' | 'B', list: typeof syn.overlaysAtoB) => {
      for (const o of list) {
        const h = OV[o.house]
        if (!h || !ovPlanets.has(o.planetKey)) continue
        add({
          dir: 'bond',
          weight: h.w,
          theme: h.theme,
          system: 'astro',
          text: L(
            `${nm(from)}의 ${josa(o.planet, '이/가')} ${other(from)}의 ${h.ko}에 들어가요(${o.house}하우스) — ${other(from)}에게 ${josa(nm(from), '이/가')} 그 자리의 사람처럼 느껴져요`,
            `${nm(from)}'s ${o.planet} falls in ${other(from)}'s ${h.en} (house ${o.house}): ${other(from)} feels ${nm(from)} belongs there`
          ),
        })
      }
    }
    overlay('A', syn.overlaysAtoB)
    overlay('B', syn.overlaysBtoA)
  }

  // ─── 고르기 ─────────────────────────────────────────────────────────────────
  const order = (x: CodeVerdictItem, y: CodeVerdictItem) =>
    y.weight - x.weight || (x.system === y.system ? 0 : x.system === 'saju' ? -1 : 1)
  const bonds = items
    .filter((i) => i.dir === 'bond')
    .sort(order)
    .slice(0, TOP)
  const frictions = items
    .filter((i) => i.dir === 'friction')
    .sort(order)
    .slice(0, TOP)

  // 두 체계가 같은 말을 하는 주제 — 같은 주제·같은 방향에 사주·점성 근거가 다 있으면, 둘 중 약한 쪽이 가장 센 주제.
  let agree: string | null = null
  if (scope === 'both') {
    // 주제마다 체계별 가장 센 근거 하나 — 약한 근거 여럿을 더해 '같은 말'로 만들지 않는다.
    const strongest = (sys: 'saju' | 'astro', t: CodeVerdictTheme, d: CodeVerdictDir) =>
      items
        .filter((i) => i.system === sys && i.theme === t && i.dir === d)
        .reduce((m, i) => Math.max(m, i.weight), 0)
    const THEMES: CodeVerdictTheme[] = ['pull', 'feel', 'commit', 'core', 'clash']
    let best: { t: CodeVerdictTheme; d: CodeVerdictDir; w: number } | null = null
    for (const t of THEMES)
      for (const d of ['bond', 'friction'] as const) {
        const w = Math.min(strongest('saju', t, d), strongest('astro', t, d))
        if (w >= AGREE_MIN && (!best || w > best.w)) best = { t, d, w }
      }
    const PHRASE: Record<string, { ko: string; en: string }> = {
      'pull:bond': love
        ? { ko: '서로에게 끌리는 사이예요', en: 'you are attracted to each other' }
        : { ko: '서로에게 자연스럽게 정이 가요', en: 'you two take to each other easily' },
      'pull:friction': love
        ? {
            ko: '서로 끌리지만 부딪히기도 쉬워요',
            en: 'you are attracted to each other and clash easily too',
          }
        : {
            ko: '서로 좋아하지만 부딪히기도 쉬워요',
            en: 'you like each other and clash easily too',
          },
      'feel:bond': {
        ko: '일상에서 마음이 편하게 맞아요',
        en: 'you feel at ease with each other day to day',
      },
      'feel:friction': {
        ko: '감정이 엇갈리기 쉬워 맞춰 가야 해요',
        en: 'your moods often miss each other, so this takes effort',
      },
      'commit:bond': { ko: '오래 함께하기 좋은 사이예요', en: 'this can last a long time' },
      'commit:friction': {
        ko: '약속과 책임이 시험받기 쉬워요',
        en: love ? 'commitment will be tested' : 'promises and shared duties will be tested',
      },
      'core:bond': {
        ko: '타고난 성향이 서로에게 도움이 돼요',
        en: 'your basic natures help each other',
      },
      'core:friction': {
        ko: '타고난 성향이 서로 부딪히기 쉬워요',
        en: 'your basic natures clash easily',
      },
      'clash:bond': { ko: '부딪혀도 잘 푸는 편이에요', en: 'you can work through clashes' },
      'clash:friction': {
        ko: '다투게 되는 이유가 뚜렷해요',
        en: 'it is clear what you argue about',
      },
    }
    if (best) {
      const top = (sys: 'saju' | 'astro') =>
        items
          .filter((i) => i.system === sys && i.theme === best!.t && i.dir === best!.d)
          .sort(order)[0]
      const s = top('saju')
      const a = top('astro')
      const short = (it: CodeVerdictItem) => it.text.split(/:| — /)[0]
      agree = L(
        `${PHRASE[`${best.t}:${best.d}`].ko} — 사주: ${short(s)} / 점성: ${short(a)}`,
        `${PHRASE[`${best.t}:${best.d}`].en}: saju (${short(s)}) and astrology (${short(a)})`
      )
    } else {
      agree = L(
        '같은 주제에서 두 체계가 겹치는 근거는 없어요 — 위 총평을 따르세요',
        'no single theme where both systems point the same way; go by the verdict above'
      )
    }
  }

  // 판정 총점 — 리포트가 실어 온 헤드라인 점수(페이지 큰 숫자). 손으로 만든 리포트엔 같은 빌더로 계산.
  const headline =
    report.headlineScore !== undefined ? report.headlineScore : compatHeadlineScore(report)
  const total = compatVerdictTotal(headline, report.band)
  const cross = report.crossVerdict
  return {
    scope,
    total,
    verdict: total === null ? null : VERDICT_WORDS[compatVerdictTier(total)][lang],
    grade: typeof headline === 'number' ? counselorGrade(headline, lang) : null,
    tone: cross?.tone ?? null,
    toneText: cross ? TONE_WORDS[cross.tone][lang] : null,
    bonds,
    frictions,
    agree,
  }
}

/** '== Reading (decided in code) ==' 블록 텍스트. 판정할 재료가 없으면 ''. */
export function formatCompatCodeVerdict(v: CompatCodeVerdict, lang: Lang): string {
  const en = lang === 'en'
  const L = (ko: string, e: string) => (en ? e : ko)
  if (v.total === null && !v.bonds.length && !v.frictions.length) return ''
  const scope =
    v.scope === 'saju'
      ? L(' · 사주 쪽만', ' · saju side only')
      : v.scope === 'astro'
        ? L(' · 점성 쪽만', ' · astrology side only')
        : ''
  const out = [L('== 판정 (코드가 내림) ==', '== Reading (decided in code) ==')]
  if (v.total !== null && v.verdict) {
    const tone = v.toneText ? L(` · 전체: ${v.toneText}`, ` · overall: ${v.toneText}`) : ''
    const grade = v.grade ? ` · ${v.grade}` : ''
    // 두 체계를 다 본 판정만 궁합 페이지·차트와 같은 값 — 한쪽만 켰으면 그 쪽만 본 점수라고 밝힌다.
    const same =
      v.scope === 'both'
        ? L(
            '궁합 페이지·궁합 차트와 같은 값',
            'the same as the compatibility page and the couple chart'
          )
        : L('이 쪽만 본 값', 'from this side only')
    out.push(
      L(
        `[총평${scope}] ${v.verdict}${grade} (점수 ${v.total}/100 — ${same}, 숫자는 말하지 않음)${tone}`,
        `[VERDICT${scope}] ${v.verdict}${grade} (score ${v.total}/100, ${same}; never say the number)${tone}`
      )
    )
  }
  const list = (head: string, xs: CodeVerdictItem[]) => {
    out.push(head)
    if (!xs.length) out.push(L('- 두드러진 것 없음', '- none stand out'))
    xs.forEach((x, i) =>
      out.push(
        `${i + 1}. ${x.text} [${x.system === 'saju' ? L('사주', 'saju') : L('점성', 'astrology')}]`
      )
    )
  }
  list(L('[통하는 점 상위 3 · 무게 순]', '[TOP BONDS · heaviest first]'), v.bonds)
  list(L('[마찰 상위 3 · 무게 순]', '[TOP FRICTIONS · heaviest first]'), v.frictions)
  if (v.agree) out.push(`${L('[두 체계가 같은 말]', '[BOTH SYSTEMS AGREE ON]')} ${v.agree}`)
  return out.join('\n')
}

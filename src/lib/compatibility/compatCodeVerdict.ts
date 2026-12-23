/**
 * 궁합 상담 데이터 맨 앞 '== Reading (decided in code) ==' — 판정을 코드가 내린다(엔진이 판단, LLM 은 표현).
 *
 *   - 총평: 무료 궁합 페이지·차트 팝업(CompatChartModal)과 *같은* buildCompatReport 의 판정 총점 →
 *     compatVerdictTotal(헤드라인 점수 = 페이지 큰 숫자, 없으면 막대 평균) → compatVerdictText(밴드 라벨)
 *     + 페이지 등급 말(compatHeadlineGrade), 그리고 같은 리포트의 crossVerdict(동·서 한 방향인지).
 *     그래서 페이지·팝업·상담 답이 총평에서 어긋날 수 없다.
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
import { synastryAspectMeaning, type SynAspectView } from './synastryView'
import type { SajuCompatPillarRel } from './sajuSynastryFacts'
import {
  HONGYEOM_BY_DAY_STEM,
  spouseStarsFor,
  type SajuPillarInput,
  type SpouseStarGender,
} from './sajuSynastryData'
import { compatVerdictText, compatVerdictTotal } from './compatBandVerdict'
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
  /** 페이지·차트 히어로와 같은 밴드 라벨. */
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
/** 연인이 아닌 두 사람의 '결' — crossVerdict 문장에서 '끌림'을 뺀 것(EN 문장에는 없다). */
const TONE_PLAIN_KO: Partial<Record<NonNullable<CompatCodeVerdict['tone']>, string>> = {
  aligned: '사주도 별자리도 같은 쪽을 가리켜요 — 자연스럽게 통하는 사이예요.',
  mixed:
    '한쪽은 통하고 한쪽은 부딪혀요 — 겉과 속(동·서)이 다른 입체적인 관계. 어디서 통하고 어디서 조율할지가 핵심이에요.',
  neutral: '통하는 점과 부딪히는 점이 고르게 섞인 균형형 — 극적이진 않아도 오래가는 사이예요.',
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
            `${giver}의 본바탕이 ${josa(taker, '을/를')} 살려 줘요(${aFeeds ? eA : eB}생${aFeeds ? eB : eA}) — 받쳐 주는 힘이 자연스럽게 흘러요`,
            `${giver}'s nature feeds ${taker}'s (${aFeeds ? eA : eB} feeds ${aFeeds ? eB : eA}): support flows easily from ${giver} to ${taker}`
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
              `${head} 전통적인 배우자 별이에요(${eC}극${eO}) — 결혼 상대로 끌리는 옛 표시예요`,
              `${head} classic partner star (${eC} shapes ${eO}): a traditional marriage pull`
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

    // 기둥 관계 — 종류·일지 관여도·누구 배우자 자리인지로 묶어 한 줄씩.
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
    // 일지 — 연인 · 부부에게는 배우자 자리, 아닌 사이에게는 그냥 일지(가장 가까이 지낼 때의 모습).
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
                `두 사람의 ${seatsKo}가 합으로 묶여요 ${ev} — ${love ? '곁에서 함께 사는 리듬이' : '곁에 있을 때의 호흡이'} 자연스럽게 맞아요`,
                `Your ${seatsEn} tie together ${ev}: ${love ? 'living side by side' : 'being around each other'} comes naturally`
              )
            : g.kind === 'hard'
              ? L(
                  `두 사람의 ${seatsKo}가 부딪혀요 ${ev} — 생활 습관과 바라는 것이 자주 엇갈려요`,
                  `Your ${seatsEn} collide ${ev}: daily habits and needs pull in different directions`
                )
              : g.kind === 'stemclash'
                ? L(
                    `두 사람의 본바탕(일간)이 정면으로 부딪혀요 ${ev} — 의견이 갈릴 때 둘 다 물러서기 어려워요`,
                    `Your core selves clash head-on ${ev}: when you disagree, neither finds it easy to back down`
                  )
                : g.kind === 'grudge'
                  ? L(
                      `두 사람의 ${seatsKo}가 서로 서먹해요 ${ev} — 작은 상처가 말없이 쌓이기 쉬워요`,
                      `A quiet grudge line runs between your ${seatsEn} ${ev}: small hurts can pile up unsaid`
                    )
                  : L(
                      `두 사람의 ${seatsKo}가 서로를 조금씩 깎아요 ${ev} — 함께 세운 계획이 중간에 끊기기 쉬워요`,
                      `Your ${seatsEn} nick each other ${ev}: shared plans can break off midway`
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
                `${seat}의 ${seatKo}가 ${seatOther}의 사주와 합으로 이어져요 ${ev} — 함께 있으면 ${love ? '집처럼 ' : ''}편한 느낌이 들어요`,
                `${seat}'s ${seatEn} ties into ${seatOther}'s chart ${ev}: being together feels ${love ? 'like home' : 'easy'}`
              )
            : g.kind === 'grudge'
              ? L(
                  `${seat}의 ${seatKo}가 ${seatOther}의 사주와 서먹해요 ${ev} — 말하지 않은 불만이 쌓이기 쉬워요`,
                  `${seatOther}'s chart draws a grudge line to ${seat}'s ${seatEn} ${ev}: unspoken complaints can build up`
                )
              : L(
                  `${seat}의 ${seatKo}가 ${seatOther}의 사주에 부딪혀요 ${ev} — ${love ? '가까움과 생활 방식에서' : '가까이 오래 지낼수록'} 마찰이 생기기 쉬워요`,
                  `${seat}'s ${seatEn} takes hits from ${seatOther}'s chart ${ev}: ${love ? 'friction around closeness and home life' : 'friction at close range, over habits and pace'}`
                )
      } else {
        theme = dir === 'bond' ? 'pull' : 'clash'
        text =
          dir === 'bond'
            ? L(
                `두 사주가 바깥 기둥끼리 합으로 이어져요 ${ev} — 가족·사회생활에서 손발이 맞아요`,
                `Your charts link up in the outer pillars ${ev}: you work well together in family and social life`
              )
            : L(
                `두 사주가 바깥 기둥끼리 부딪혀요 ${ev} — 가족·일정 같은 바깥일에서 손발이 어긋나기 쉬워요`,
                `Your charts bump in the outer pillars ${ev}: outside matters like family and schedules can clash`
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
          `두 사주가 함께 ${el(c.element)}의 ${josa(c.type, '을/를')} 완성해요(${c.branches.join('')}) — ${love ? '둘이 모여야 비로소 하나가 되는 짝이에요' : '둘이 모일 때 비로소 완성돼요'}`,
          `Together your charts complete a ${el(c.element)} ${c.type === '삼합' ? 'trine' : 'directional'} set (${c.branches.join('')}): as a pair you form a whole neither has alone`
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
          `${partner}의 배우자 자리(일지 ${s.char})가 ${who}에게 배우자 별이에요 — 결혼 상대로 보이는 전통적인 표시예요`,
          `${partner}'s spouse seat (day branch ${s.char}) is a partner star for ${who}: a classic marriage signal`
        ),
      })
    }

    // 용신 보완 — 상대가 내가 가장 필요한 기운을 채워 주나 / 이미 무거운 기운을 더하나.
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
              `${josa(other(side), '이/가')} ${nm(side)}에게 가장 필요한 ${el(y.primaryYongsin)} 기운을 가져와요(${other(side)} 사주에 ${n}개) — ${josa(nm(side), '을/를')} 받쳐 주고 안정시켜요`,
              `${other(side)} brings ${el(y.primaryYongsin)}, the element ${nm(side)}'s chart needs most (${n} in ${other(side)}'s chart): ${other(side)} steadies ${nm(side)}`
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
              `${josa(other(side), '이/가')} ${nm(side)}에게 이미 무거운 ${el(kib)} 기운을 더해요(${other(side)} 사주에 ${k}개) — ${josa(nm(side), '이/가')} 답답하거나 지치기 쉬워요`,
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
            `서로에게 끌리는 별이 있어요(${hits.map((h) => h.ev).join('; ')}) — 몸과 마음이 끌리는 힘이 커요`,
            `Attraction stars light up between you (${hits.map((h) => h.ev).join('; ')}): a strong romantic and physical pull`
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
      const meaning = love ? a.meaning : synastryAspectMeaning(a.aKey, a.bKey, a.tone, !en, false)
      add({
        dir,
        weight: Math.round(baseOf(a.aKey, a.bKey) * orbF * typeF * 10) / 10,
        theme,
        system: 'astro',
        text: L(
          `${A}의 ${josa(a.a, '과/와')} ${B}의 ${a.b}(${a.label}, ${a.strength}): ${meaning}`,
          `${A}'s ${a.a} and ${B}'s ${a.b} (${a.label}, ${a.strength}): ${meaning}`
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
        ? { ko: '둘 사이의 끌림이 진짜예요', en: 'the attraction between you is real' }
        : { ko: '서로에게 자연스럽게 정이 가요', en: 'you two take to each other easily' },
      'pull:friction': love
        ? { ko: '끌림이 있지만 긴장도 함께 와요', en: 'the attraction comes with strain' }
        : {
            ko: '정은 가지만 긴장도 함께 와요',
            en: 'you like each other, and strain comes with it',
          },
      'feel:bond': {
        ko: '일상에서 마음이 편하게 맞아요',
        en: 'you feel at ease with each other day to day',
      },
      'feel:friction': {
        ko: '감정의 리듬은 맞춰 가야 해요',
        en: 'your emotional rhythms need tuning',
      },
      'commit:bond': { ko: '오래 함께 갈 힘이 있어요', en: 'there is real staying power here' },
      'commit:friction': {
        ko: '약속과 책임이 시험받기 쉬워요',
        en: love ? 'commitment will be tested' : 'promises and shared duties will be tested',
      },
      'core:bond': {
        ko: '타고난 성향이 서로를 받쳐 줘요',
        en: 'your basic natures support each other',
      },
      'core:friction': {
        ko: '타고난 성향이 서로를 밀어내요',
        en: 'your basic natures push against each other',
      },
      'clash:bond': { ko: '부딪혀도 풀어 가는 힘이 있어요', en: 'you can work through clashes' },
      'clash:friction': {
        ko: '다툼이 생기는 자리가 분명해요',
        en: 'there is a clear spot where arguments start',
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
        '같은 주제에서 두 체계가 겹치는 근거는 없어요 — 위 총평의 결(동·서 방향)만 같이 보세요',
        'no single theme where both systems point the same way; go by the overall tone above'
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
    verdict: total === null ? null : compatVerdictText(total, lang),
    grade: typeof headline === 'number' ? compatHeadlineGrade(headline, lang) : null,
    tone: cross?.tone ?? null,
    toneText:
      (!love && !en && cross ? TONE_PLAIN_KO[cross.tone] : undefined) ?? cross?.text ?? null,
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
    const tone =
      v.tone && v.toneText ? L(` · 결: ${v.toneText}`, ` · tone ${v.tone}: ${v.toneText}`) : ''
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

/**
 * 신년 리포트 사실 → 모델에 넣는 짧은 텍스트(ko/en). 판정어 없이 엔진 값만 적는다.
 *
 * 문법은 운명상담사 컨텍스트와 같다: 날짜는 늘 YYYY-MM-DD(datesTz 의 민용 날짜), 운 × 본명 관계는
 * relationTokens 의 토큰('未丑 clash year'), 점성 관계는 [square] 같은 단어, '~' = 출생일 중 변동.
 * 순수 — 시계를 읽지 않는다.
 */
import { ELEMENT_KO_TO_EN } from '@/lib/saju/constants'
import { SIBSIN_EN } from '@/lib/saju/sibsinLabels'
import { STEMS, BRANCHES } from '@/lib/saju/constants'
import { DAEUN_SPAN_YEARS } from '@/lib/saju/daeunAge'
import {
  formatRelationTokens,
  noRelationLabel,
  PILLAR_WORD_EN,
  PILLAR_WORD_KO,
  tenGodsPair,
} from '@/lib/destiny/relationTokens'
import {
  formatDaeunStartAlt,
  formatPillarAlt,
  type DaeunStartAlt,
} from '@/lib/destiny/natalStability'
import { formatMoonPoint, moonDayMajority } from '@/lib/destiny/natalMoonRange'
import { timingLabels } from '@/lib/destiny/astroSlim'
import type { LuckRelation } from '@/lib/saju/currentUnse'
import type { YearLuckFacts, YearReportFacts, YearTransit } from './facts'
import { YEAR_TRANSIT_ORB } from './facts'
import { OUTER_BODIES, transitKey, yearSignals, type MonthSkyEvent } from './signals'

type Locale = 'ko' | 'en'

/** 12 節 이름 — termIndex(1=소한 … 12=대설). 표시 라벨일 뿐(교리 아님). */
const TERM_NAME: Record<number, { hanja: string; ko: string; en: string }> = {
  1: { hanja: '小寒', ko: '소한', en: 'Minor Cold' },
  2: { hanja: '立春', ko: '입춘', en: 'Start of Spring' },
  3: { hanja: '驚蟄', ko: '경칩', en: 'Awakening of Insects' },
  4: { hanja: '淸明', ko: '청명', en: 'Clear and Bright' },
  5: { hanja: '立夏', ko: '입하', en: 'Start of Summer' },
  6: { hanja: '芒種', ko: '망종', en: 'Grain in Ear' },
  7: { hanja: '小暑', ko: '소서', en: 'Minor Heat' },
  8: { hanja: '立秋', ko: '입추', en: 'Start of Autumn' },
  9: { hanja: '白露', ko: '백로', en: 'White Dew' },
  10: { hanja: '寒露', ko: '한로', en: 'Cold Dew' },
  11: { hanja: '立冬', ko: '입동', en: 'Start of Winter' },
  12: { hanja: '大雪', ko: '대설', en: 'Major Snow' },
}

const BRANCH_ANIMAL: Record<string, { ko: string; en: string }> = {
  子: { ko: '쥐', en: 'Rat' },
  丑: { ko: '소', en: 'Ox' },
  寅: { ko: '호랑이', en: 'Tiger' },
  卯: { ko: '토끼', en: 'Rabbit' },
  辰: { ko: '용', en: 'Dragon' },
  巳: { ko: '뱀', en: 'Snake' },
  午: { ko: '말', en: 'Horse' },
  未: { ko: '양', en: 'Goat' },
  申: { ko: '원숭이', en: 'Monkey' },
  酉: { ko: '닭', en: 'Rooster' },
  戌: { ko: '개', en: 'Dog' },
  亥: { ko: '돼지', en: 'Pig' },
}

const STRENGTH_EN: Record<string, string> = { 신강: 'strong', 중화: 'balanced', 신약: 'weak' }
const STRENGTH5_EN: Record<string, string> = {
  극신강: 'very strong',
  신강: 'strong',
  중화: 'balanced',
  신약: 'weak',
  극신약: 'very weak',
}
const YTYPE_EN: Record<string, string> = {
  조후용신: 'Climatic',
  병약용신: 'Remedial',
  억부용신: 'Balancing',
  통관용신: 'Mediating',
  전왕용신: 'Dominant',
}
const ELEM_HANJA: Record<string, string> = { 목: '木', 화: '火', 토: '土', 금: '金', 수: '水' }
/** '불의 양' 같은 해 이름용 고유어. */
const ELEM_NATIVE_KO: Record<string, string> = {
  목: '나무',
  화: '불',
  토: '흙',
  금: '쇠',
  수: '물',
}

const stemInfo = (s: string) => STEMS.find((x) => x.name === s)
const branchInfo = (b: string) => BRANCHES.find((x) => x.name === b)

/** '丁 yin Fire' / '丁 음화'. */
function stemGloss(stem: string, locale: Locale): string {
  const i = stemInfo(stem)
  if (!i) return stem
  return locale === 'en'
    ? `${stem} ${i.yin_yang === '음' ? 'yin' : 'yang'} ${ELEMENT_KO_TO_EN[i.element] ?? i.element}`
    : `${stem} ${i.yin_yang}${i.element}`
}

/** '未 yin Earth, Goat' / '未 음토·양'. */
function branchGloss(branch: string, locale: Locale): string {
  const i = branchInfo(branch)
  const a = BRANCH_ANIMAL[branch]
  if (!i) return branch
  return locale === 'en'
    ? `${branch} ${i.yin_yang === '음' ? 'yin' : 'yang'} ${ELEMENT_KO_TO_EN[i.element] ?? i.element}${a ? `, ${a.en}` : ''}`
    : `${branch} ${i.yin_yang}${i.element}${a ? `·${a.ko}` : ''}`
}

/** '丁未 = Fire Goat' 식 이름 — 천간 오행 + 지지 동물. */
function pillarNickname(stem: string, branch: string, locale: Locale): string {
  const i = stemInfo(stem)
  const a = BRANCH_ANIMAL[branch]
  if (!i || !a) return `${stem}${branch}`
  return locale === 'en'
    ? `${ELEMENT_KO_TO_EN[i.element] ?? i.element} ${a.en}`
    : `${ELEM_NATIVE_KO[i.element] ?? i.element}의 ${a.ko}`
}

const sib = (s: string | null | undefined, locale: Locale) =>
  !s ? '-' : locale === 'en' ? (SIBSIN_EN[s] ?? s) : s

function relTail(rels: LuckRelation[], locale: Locale, includeHour: boolean): string {
  const toks = formatRelationTokens(rels, locale, includeHour)
  return toks.length ? toks.join(' · ') : noRelationLabel(locale)
}

/** 기준일 전 날짜 표지 — 구매 시점에 이미 지난 사건. */
function pastTag(date: string, asOf: string, locale: Locale): string {
  return date < asOf ? (locale === 'ko' ? ' (지남)' : ' (past)') : ''
}

function transitLine(t: YearTransit, locale: Locale, asOf: string, top: boolean): string {
  const L = (ko: string, en: string) => (locale === 'ko' ? ko : en)
  const p = (n: string) =>
    timingLabels.point(n === 'True Node' || n === 'Mean Node' ? 'Node' : n, locale)
  // 세대 행성의 정확 날짜는 며칠 번진다 — '≈' 로 적어 "무렵"으로 쓰게 한다.
  const approx = OUTER_BODIES.has(t.body) ? '≈' : ''
  const head = `  ${top ? '[top] ' : ''}${p(t.body)}(t) ${timingLabels.aspect(t.aspect, locale)} ${t.varies ? '~' : ''}${p(t.target)}`
  const parts: string[] = t.inOrbAtStart
    ? [L('창 첫날 이미 오브 안', 'in orb at window start')]
    : []
  for (const e of t.events) {
    const past = pastTag(e.date, asOf, locale)
    if (e.kind === 'enter')
      parts.push(L(`오브 진입 ${e.date}${past}`, `enters orb ${e.date}${past}`))
    else if (e.kind === 'leave')
      parts.push(L(`오브 이탈 ${e.date}${past}`, `leaves orb ${e.date}${past}`))
    else parts.push(`${L('정확', 'exact')} ${approx}${e.date}${e.retro ? ' R' : ''}${past}`)
  }
  return `${head}: ${parts.join(' · ')}`
}

/** 대운 시작 나이 → 그 해 범위. 엔진은 시작 나이를 반올림 정책(내림)으로 정수화하므로 실제
 *  전환은 그 나이의 생일과 다음 생일 사이 어딘가다 — 날짜를 찍지 않고 해 범위로만 적는다. */
function luckYears(birthYear: number, age: number): string {
  return `≈${birthYear + age}–${birthYear + age + 1}`
}

function luckLines(
  lk: YearLuckFacts,
  f: YearReportFacts,
  locale: Locale,
  includeHour: boolean,
  startAlt: DaeunStartAlt | null
): string[] {
  const L = (ko: string, en: string) => (locale === 'ko' ? ko : en)
  const en = locale === 'en'
  const day = f.saju.dayMaster.stem
  const Y = f.targetYear
  const bY = Number(f.meta.birthDate.slice(0, 4))
  const out: string[] = []
  if (lk.list.length) {
    const ys = en ? '' : '세'
    const cells = lk.list.map((d, i) => {
      const nextAge = lk.list[i + 1]?.age
      const end = typeof nextAge === 'number' ? nextAge - 1 : d.age + DAEUN_SPAN_YEARS - 1
      return `${d.age}~${end}${ys} ${d.stem}${d.branch}`
    })
    out.push(`${L('대운', 'daeun')}: ${cells.join(' / ')}`)
  }
  out.push(
    L(
      '# 대운 시작 나이는 정수로 내림한 값 — 실제 전환은 그 나이의 생일과 다음 생일 사이. 대운의 때는 해(≈YYYY–YYYY)로만 말하고 월·일을 붙이지 않는다.',
      '# daeun start ages are rounded down — the real change falls between that birthday and the next. Give luck-cycle timing as years (≈YYYY–YYYY) only, never a month or day.'
    )
  )
  if (startAlt) {
    out.push(
      L(
        `대운 시작 ${startAlt.noon}세 (${formatDaeunStartAlt(startAlt, 'ko')})`,
        `daeun start age ${startAlt.noon} (${formatDaeunStartAlt(startAlt, 'en')})`
      )
    )
    out.push(
      L(
        '# 대운의 때가 출생 시각에 달림 — 이 절의 모든 나이·해는 조건부(어느 쪽이면 몇 세). 주요 날짜에 대운을 넣지 않는다.',
        '# luck-cycle timing depends on the birth time — every age and year in this section is conditional. Keep luck-cycle items out of Key dates.'
      )
    )
  }
  if (lk.preDaeun)
    out.push(
      L(
        `첫 대운 전: 만 ${lk.preDaeun.startsAtAge}세(${luckYears(bY, lk.preDaeun.startsAtAge)})에 시작 — 그 전까지는 월주가 시기를 맡음`,
        `before the first daeun: it starts at age ${lk.preDaeun.startsAtAge} (${luckYears(bY, lk.preDaeun.startsAtAge)}); until then the month pillar governs`
      )
    )
  for (const w of lk.inForce) {
    const isNew = lk.startsInYear && w.startDate === lk.startsInYear.startDate
    const head = isNew
      ? L(
          `이 무렵 새 대운: ${w.stem}${w.branch} 만 ${w.startAge}세부터 (${luckYears(bY, w.startAge)} — 이 사주년 안일 수도, 그 뒤일 수도)`,
          `new daeun around now: ${w.stem}${w.branch} from age ${w.startAge} (${luckYears(bY, w.startAge)} — may open inside this saju year or after it)`
        )
      : L(
          `${Y}-01-01 에 걸린 대운: ${w.stem}${w.branch} 만 ${w.startAge}~${w.startAge + DAEUN_SPAN_YEARS - 1}세 (${luckYears(bY, w.startAge)}부터)`,
          `daeun in force on ${Y}-01-01: ${w.stem}${w.branch} ages ${w.startAge}~${w.startAge + DAEUN_SPAN_YEARS - 1} (since ${luckYears(bY, w.startAge)})`
        )
    out.push(
      `${head} · ${L('십성', 'ten gods')}: ${tenGodsPair(day, w.stem, w.branch, locale, { honjap: true })} · ${L('원국 관계', 'to natal')}: ${relTail(w.relations, locale, includeHour)}`
    )
  }
  if (!lk.startsInYear && lk.nextAfter)
    out.push(
      L(
        `이 사주년 창 안에 새 대운 없음 · 다음 ${lk.nextAfter.stem}${lk.nextAfter.branch} 만 ${lk.nextAfter.startAge}세부터 (${luckYears(bY, lk.nextAfter.startAge)})`,
        `no new daeun in this saju-year window · next ${lk.nextAfter.stem}${lk.nextAfter.branch} from age ${lk.nextAfter.startAge} (${luckYears(bY, lk.nextAfter.startAge)})`
      )
    )
  return out
}

function skyEventLabel(e: MonthSkyEvent, f: YearReportFacts, locale: Locale): string {
  const L = (ko: string, en: string) => (locale === 'ko' ? ko : en)
  const p = (n: string) =>
    timingLabels.point(n === 'True Node' || n === 'Mean Node' ? 'Node' : n, locale)
  if (e.kind === 'eclipse') {
    const ec = f.astro?.eclipses.find((x) => x.date === e.date)
    if (!ec) return e.date
    const kind = locale === 'en' ? `${ec.type} eclipse` : ec.type === 'solar' ? '일식' : '월식'
    const contacts = ec.contacts.length
      ? ec.contacts
          .map(
            (c) => `${c.varies ? '~' : ''}${p(c.point)} ${timingLabels.aspect(c.aspect, locale)}`
          )
          .join(', ')
      : L('접촉 없음', 'no natal contact')
    return `${e.date} ${kind} (${contacts})`
  }
  if (e.kind === 'station') {
    const [body, kind] = e.key.split('|')
    return `${e.date} ${p(body)} ${kind}`
  }
  const [body, aspect, target] = e.key.split('|')
  const approx = OUTER_BODIES.has(body) ? '≈' : ''
  return `${approx}${e.date} ${p(body)} ${timingLabels.aspect(aspect, locale)} ${p(target)}${e.top ? ' [top]' : ''}`
}

const YONGSIN_ROLE: Record<string, { ko: string; en: string }> = {
  primary: { ko: '용신(도움)', en: 'helpful' },
  secondary: { ko: '희신(도움)', en: 'favorable' },
  foe: { ko: '기신(부담)', en: 'demanding (foe)' },
  rival: { ko: '구신(부담)', en: 'demanding (rival)' },
}

/**
 * 신년 리포트 사실 텍스트. EN 은 영어 라벨(간지 글자는 그대로), KO 는 한국어 라벨.
 */
export function formatYearReportFacts(f: YearReportFacts, locale: Locale = 'en'): string {
  const L = (ko: string, en: string) => (locale === 'ko' ? ko : en)
  const en = locale === 'en'
  const plab = en ? PILLAR_WORD_EN : PILLAR_WORD_KO
  const includeHour = f.saju.pillars.some((p) => p.key === 'time')
  const day = f.saju.dayMaster.stem
  const elem = (e: string | null | undefined) =>
    !e ? '' : en ? (ELEMENT_KO_TO_EN[e] ?? e) : (ELEM_HANJA[e] ?? e)
  const out: string[] = []
  const Y = f.targetYear
  const yp = `${f.year.stem}${f.year.branch}`

  // ── 머리 ──
  out.push(
    L(
      `# ${Y} 신년 리포트 사실 · 사주년 ${yp} · 모든 날짜는 ${f.datesTz} 기준 YYYY-MM-DD · 기준일 ${f.asOf}`,
      `# ${Y} YEAR REPORT FACTS · saju year ${yp} · every date is YYYY-MM-DD in ${f.datesTz} · facts as of ${f.asOf}`
    )
  )
  const m = f.meta
  const genderTag =
    m.gender === 'female' ? 'F' : m.gender === 'male' ? 'M' : L('기타/미입력', 'other/not given')
  const unk = L('미상', 'unknown')
  out.push(
    `[Meta] birthDate: ${m.birthDate} | birthTime: ${m.birthTime ?? unk} | gender: ${genderTag} | ${L('출생지', 'birthplace')}: ${m.location ? `${m.location.latitude},${m.location.longitude}` : unk} | ${L('출생 tz', 'birth timezone')}: ${m.birthTz} | birthTimeUnknown: ${m.timeUnknown} | birthCityUnknown: ${m.cityUnknown}`
  )
  if (m.timeUnknown)
    out.push(
      L(
        '# 출생시각 미상 — 시주·시주 관계·ASC·MC·하우스·솔라 리턴 없음; 달은 출생일 범위(~); ~ 표시 점은 날짜가 근사.',
        '# Birth time unknown — no hour pillar, hour relations, ASC, MC, houses or solar return; the Moon is a birth-day range (~); ~ points have approximate dates.'
      )
    )
  if (m.cityUnknown)
    out.push(
      L(
        '# 출생지 미상 — ASC·MC·하우스 없음, 위치 의존 결론 금지.',
        '# Birth city unknown — no ASC, MC or houses; avoid place-dependent claims.'
      )
    )
  if (m.gender === 'other')
    out.push(
      L(
        '# 성별 기타/미입력 — 대운은 이분법 성별 규약으로 세고, 규약에 따라 대운 기둥 자체(와 그 원국 관계)가 달라짐 — 날짜만이 아님. 대운 절에 두 읽기(A 앱 기본·남성 규약 / B 여성 규약)를 모두 적음; 배우자성 규칙 없음.',
        "# Gender other/not given — luck cycles are counted with a binary gender convention, and the convention changes the luck-cycle pillars themselves (and their natal relations), not only their dates. Both readings are listed under LUCK CYCLE (A = the app's default, male convention; B = female convention); no partner-star rule."
      )
    )
  out.push(
    L(
      `[나이] ${Y}-01-01 만 ${f.age.onJan1}세 · ${f.age.birthday} 생일에 만 ${f.age.turns}세`,
      `[Age] ${f.age.onJan1} on ${Y}-01-01 · turns ${f.age.turns} on ${f.age.birthday}`
    )
  )
  out.push(
    L(
      `[기준일 ${f.asOf}] 세운 ${f.asOfPillars.year.stem}${f.asOfPillars.year.branch} · 월운 ${f.asOfPillars.month.stem}${f.asOfPillars.month.branch}`,
      `[As of ${f.asOf}] saju year ${f.asOfPillars.year.stem}${f.asOfPillars.year.branch} · month ${f.asOfPillars.month.stem}${f.asOfPillars.month.branch}`
    )
  )
  out.push(
    L(
      `# 관계 토큰: '<운 글자><본명 글자> <관계> <본명 기둥>' (예: 未丑 충 년); '공망 X' = 그 운의 지지가 본명 공망; 관계 없음 = 그 기둥들과 표 관계 없음.`,
      `# relation tokens: '<period char><natal char> <relation> <natal pillar>' (e.g. 未丑 clash year); 'void X' = that period's branch is in the natal void pair; 'no natal relation' = none in the tables.`
    )
  )
  out.push('')

  // ── 사주 본명 ──
  const dm = f.saju.dayMaster
  const s = f.saju
  out.push(L('## 사주 원국', '## SAJU NATAL'))
  const yy = dm.yinYang === '음' ? L('음', 'yin') : L('양', 'yang')
  const strength = en ? (STRENGTH_EN[dm.strength] ?? dm.strength) : dm.strength
  const s5 = dm.strength5 ? (en ? (STRENGTH5_EN[dm.strength5] ?? dm.strength5) : dm.strength5) : ''
  out.push(
    L(
      `일간: ${dm.stem} (${yy}${elem(dm.element)}) · ${strength} · ${dm.rooted ? '유근' : '무근'}${s5 ? ` · 강약 5단계: ${s5}` : ''}`,
      `day_master: ${dm.stem} (${yy} ${elem(dm.element)}) · ${strength} · ${dm.rooted ? 'rooted' : 'rootless'}${s5 ? ` · 5-band: ${s5}` : ''}`
    )
  )
  const fe = s.elements
  out.push(
    en
      ? `elements (${includeHour ? 8 : 6} characters): Wood ${fe.wood} · Fire ${fe.fire} · Earth ${fe.earth} · Metal ${fe.metal} · Water ${fe.water}`
      : `오행 (${includeHour ? 8 : 6}글자): 木${fe.wood} 火${fe.fire} 土${fe.earth} 金${fe.metal} 水${fe.water}`
  )
  if (s.yongsin) {
    const t = s.yongsin.type
    const tl = t ? (en ? (YTYPE_EN[t] ?? t) : t.replace(/용신$/, '')) : ''
    const extras = [
      s.yongsin.secondary ? `${L('희', 'fav')}: ${elem(s.yongsin.secondary)}` : '',
      s.yongsin.foe ? `${L('기', 'foe')}: ${elem(s.yongsin.foe)}` : '',
      s.yongsin.rival ? `${L('구', 'rival')}: ${elem(s.yongsin.rival)}` : '',
    ].filter(Boolean)
    out.push(
      `${L('용신', 'yongsin (helpful element)')}: ${elem(s.yongsin.primary)}${tl ? ` (${tl})` : ''}${extras.length ? ` | ${extras.join(' | ')}` : ''}`
    )
  }
  out.push(
    L(
      `기둥 (천간 십성/지지 십성, 일간 ${day} 기준):`,
      `pillars (stem ten-god / branch ten-god, rel. to day master ${day}):`
    )
  )
  for (const p of s.pillars) {
    const ss = p.key === 'day' ? L('일간', 'Self') : sib(p.stemTenGod, locale)
    const alt = p.alt
      ? ` (${formatPillarAlt(p.alt, locale)}; ${L('모든 줄은', 'rows use')} ${p.alt.noon})`
      : ''
    out.push(`  ${plab[p.key]} ${p.stem}${p.branch} ${ss}/${sib(p.branchTenGod, locale)}${alt}`)
  }
  if (!includeHour)
    out.push(`  ${plab.time} ${L('미상 (삼주 분석)', 'unknown (three-pillar reading)')}`)
  if (s.voidPair.length === 2)
    out.push(`${L('공망(일주 기준)', 'void pair (day pillar)')}: ${s.voidPair.join('')}`)
  if (m.gender !== 'other')
    out.push(
      m.gender === 'female'
        ? L(
            '배우자성(전통 규칙, 여): 정관·편관',
            'partner star (traditional rule, gender F): Direct Officer / Seven Killings'
          )
        : L(
            '배우자성(전통 규칙, 남): 정재·편재',
            'partner star (traditional rule, gender M): Direct Wealth / Indirect Wealth'
          )
    )
  out.push('')

  // ── 대상 사주년 ──
  const yr = f.year
  out.push(L(`## ${Y} 사주년`, `## ${Y} SAJU YEAR`))
  out.push(
    L(
      `세운: ${yp} (${pillarNickname(yr.stem, yr.branch, locale)}) = 천간 ${stemGloss(yr.stem, locale)} · 지지 ${branchGloss(yr.branch, locale)} · 지장간 ${yr.hiddenStems.join('·')} · 십성: ${tenGodsPair(day, yr.stem, yr.branch, locale, { honjap: true })}`,
      `year pillar: ${yp} (${pillarNickname(yr.stem, yr.branch, locale)}) = stem ${stemGloss(yr.stem, locale)} · branch ${branchGloss(yr.branch, locale)} · hidden stems ${yr.hiddenStems.join('·')} · ten gods: ${tenGodsPair(day, yr.stem, yr.branch, locale, { honjap: true })}`
    )
  )
  out.push(
    L(
      `시작(입춘 立春): ${yr.start.date} ${yr.start.time} (UTC ${yr.start.utc})`,
      `starts at Ipchun (立春, Start of Spring): ${yr.start.date} ${yr.start.time} (UTC ${yr.start.utc})`
    )
  )
  out.push(
    L(
      `끝: 다음 사주년 ${yr.next.stem}${yr.next.branch} ${yr.end.date} ${yr.end.time} 시작`,
      `ends: next saju year ${yr.next.stem}${yr.next.branch} starts ${yr.end.date} ${yr.end.time}`
    )
  )
  out.push(
    L(
      `${Y}-01-01 ~ 입춘까지: 앞 사주년 ${yr.previous.stem}${yr.previous.branch} (${pillarNickname(yr.previous.stem, yr.previous.branch, locale)}, ${yr.previous.startDate}부터) 계속`,
      `${Y}-01-01 until Ipchun: the previous saju year ${yr.previous.stem}${yr.previous.branch} (${pillarNickname(yr.previous.stem, yr.previous.branch, locale)}, from ${yr.previous.startDate}) still runs`
    )
  )
  const usLny =
    yr.lunarNewYearUs && yr.lunarNewYearUs !== yr.lunarNewYear
      ? L(
          `, 음력설(미국 달력 대부분 · 중국 음력) ${yr.lunarNewYearUs}`,
          `; Lunar New Year on most US calendars (Chinese lunar calendar) ${yr.lunarNewYearUs}`
        )
      : ''
  out.push(
    L(
      `사주의 새해가 아닌 날: 양력 ${Y}-01-01${usLny}${yr.lunarNewYear ? `, 설날(한국 음력) ${yr.lunarNewYear}` : ''}`,
      `not the saju new year: calendar ${Y}-01-01${usLny}${yr.lunarNewYear ? `; Seollal (Korean Lunar New Year) ${yr.lunarNewYear}` : ''}`
    )
  )
  if (s.yongsin) {
    const ys = s.yongsin
    const roleOf = (e: string | null | undefined) => {
      if (!e) return null
      const k =
        e === ys.primary
          ? 'primary'
          : e === ys.secondary
            ? 'secondary'
            : e === ys.foe
              ? 'foe'
              : e === ys.rival
                ? 'rival'
                : null
      return k
        ? YONGSIN_ROLE[k][locale]
        : L('용신 줄에 없음(역할 없음)', 'not on the line (no listed role)')
    }
    const se = stemInfo(yr.stem)?.element
    const be = branchInfo(yr.branch)?.element
    out.push(
      L(
        `${yp} 오행 × 용신 줄: 천간 ${yr.stem} ${elem(se)} → ${roleOf(se)} · 지지 ${yr.branch} ${elem(be)} → ${roleOf(be)} (이 역할 말만 쓴다)`,
        `${yp} elements vs the yongsin line: stem ${yr.stem} ${elem(se)} → ${roleOf(se)} · branch ${yr.branch} ${elem(be)} → ${roleOf(be)} (use only these role words)`
      )
    )
  }
  out.push(`${yp} ${L('원국 관계', 'to natal')}: ${relTail(yr.relations, locale, includeHour)}`)
  out.push('')

  // ── 대운 ──
  out.push(L('## 대운 (10년 운)', '## LUCK CYCLE (daeun, 10-year)'))
  if (f.luckAlt) {
    out.push(L('읽기 A — 앱 기본(남성) 규약:', "reading A — the app's default (male) convention:"))
    out.push(...luckLines(f.luck, f, locale, includeHour, s.daeunStartAlt))
    out.push(L('읽기 B — 여성 규약:', 'reading B — female convention:'))
    out.push(...luckLines(f.luckAlt, f, locale, includeHour, f.luckAlt.startAlt))
  } else out.push(...luckLines(f.luck, f, locale, includeHour, s.daeunStartAlt))
  out.push('')

  // ── 12 월주 ──
  const a0 = f.astro !== null
  const pillarsEn = includeHour ? 'year/month/day/hour' : 'year/month/day'
  const pillarsKo = includeHour ? '년/월/일/시' : '년/월/일'
  out.push(
    L(
      `## ${Y} 사주년 12달 (월주는 그 節이 든 날 시작; 십성은 일간 ${day} 기준; 원국 ${pillarsKo} 관계)`,
      `## 12 SAJU MONTHS OF ${Y} (each month pillar opens on its solar-term day; ten gods rel. to day master ${day}; relations to natal ${pillarsEn})`
    )
  )
  const sig = yearSignals(f)
  for (const mo of f.months) {
    const t = TERM_NAME[mo.termIndex]
    const term = t ? (en ? `${t.en} ${t.hanja}` : `${t.ko} ${t.hanja}`) : ''
    out.push(
      L(
        `M${mo.n} ${mo.stem}${mo.branch} ${mo.startDate} ~ 마지막 날 ${mo.lastDay} · ${term} ${mo.opensAt.time} · ${tenGodsPair(day, mo.stem, mo.branch, locale)} · 원국: ${relTail(mo.relations, locale, includeHour)}`,
        `M${mo.n} ${mo.stem}${mo.branch} ${mo.startDate} → last day ${mo.lastDay} · ${term} at ${mo.opensAt.time} · ${tenGodsPair(day, mo.stem, mo.branch, locale)} · to natal: ${relTail(mo.relations, locale, includeHour)}`
      )
    )
    const ms = sig.months.find((x) => x.n === mo.n)
    if (!ms) continue
    const hard = ms.sky.filter((e) => e.tone === 'hard').length
    const soft = ms.sky.filter((e) => e.tone === 'soft').length
    out.push(
      L(
        `    신호: 사주 마찰 ${ms.friction} · 협력 ${ms.cooperative}${a0 ? ` · 하늘 사건 ${ms.sky.length} (딱딱 ${hard} · 부드러움 ${soft})` : ''}`,
        `    signals: saju friction ${ms.friction} · cooperative ${ms.cooperative}${a0 ? ` · sky events ${ms.sky.length} (hard ${hard} · soft ${soft})` : ''}`
      )
    )
    if (ms.sky.length)
      out.push(
        `    ${L('이 달의 하늘', 'sky in this month')}: ${ms.sky.map((e) => skyEventLabel(e, f, locale)).join(' · ')}`
      )
  }
  const mList = (ns: number[]) =>
    ns.length ? ns.map((n) => `M${n}`).join(', ') : L('없음', 'none')
  out.push(
    L(
      `달 고르기(엔진): 기댈 창 ${mList(sig.leanIn)} · 천천히 갈 창 ${mList(sig.goSlow)}`,
      `engine picks: lean in ${mList(sig.leanIn)} · go slow ${mList(sig.goSlow)}`
    )
  )
  if (a0)
    out.push(
      L(
        `두 체계 모두 조용(사주 마찰 0 · 하늘 사건 ≤1): ${mList(sig.quietBoth)} · 사주는 조용한데 하늘이 바쁨(마찰 0 · 하늘 ≥2): ${mList(sig.sajuCalmSkyBusy)}`,
        `quiet in both systems (saju friction 0 · ≤1 sky event): ${mList(sig.quietBoth)} · saju calm but sky busy (friction 0 · ≥2 sky events): ${mList(sig.sajuCalmSkyBusy)}`
      )
    )
  else
    out.push(
      L(
        `사주가 조용한 달(마찰 0 — 하늘 사실 없음): ${mList(sig.months.filter((x) => x.friction === 0).map((x) => x.n))}`,
        `saju-quiet months (friction 0 — no sky facts this time): ${mList(sig.months.filter((x) => x.friction === 0).map((x) => x.n))}`
      )
    )
  out.push('')

  // ── 점성 ──
  const a = f.astro
  if (!a) {
    if (f.degraded)
      out.push(
        L(
          '## 점성: 계산 실패 — 이번 리포트는 사주 사실만.',
          '## ASTRO: unavailable this time — saju facts only.'
        ),
        ''
      )
    return out.join('\n').trim() + '\n'
  }
  const sg = (x: string) => timingLabels.sign(x, locale)
  const pt = (n: string) =>
    timingLabels.point(n === 'True Node' || n === 'Mean Node' ? 'Node' : n, locale)
  out.push(L('## 점성 원국 (트로피컬)', '## ASTRO NATAL (tropical)'))
  const items = a.natal.points.map(
    (p) =>
      `${p.varies ? '~' : ''}${pt(p.name)} ${sg(p.sign)} ${p.degree}°${p.house ? ` H${p.house}` : ''}${p.retrograde ? ' R' : ''}`
  )
  out.push(items.join(' · '))
  if (a.natal.moonRange) {
    const r = a.natal.moonRange
    const maj = moonDayMajority(r)
    out.push(
      L(
        `${pt('Moon')}~ ${formatMoonPoint(r.start, sg(r.start.sign))}–${formatMoonPoint(r.end, sg(r.end.sign))} (출생일 범위, 정오 ${formatMoonPoint(r.noon, sg(r.noon.sign))}${maj ? `; 하루의 ~${maj.pct}% ${sg(maj.sign)}` : ''})`,
        `${pt('Moon')}~ ${formatMoonPoint(r.start, sg(r.start.sign))}–${formatMoonPoint(r.end, sg(r.end.sign))} over the birth day (noon ${formatMoonPoint(r.noon, sg(r.noon.sign))}${maj ? `; ~${maj.pct}% of the day in ${sg(maj.sign)}` : ''})`
      )
    )
  }
  out.push('')

  const toIncl = (() => {
    const [yy2, mm, dd] = a.window.toExclusive.split('-').map(Number)
    return new Date(Date.UTC(yy2, mm - 1, dd) - 86_400_000).toISOString().slice(0, 10)
  })()
  out.push(
    L(
      `## ${Y} 하늘 (창 ${a.window.from} ~ ${toIncl} 포함; 오브 ${YEAR_TRANSIT_ORB}°; R = 그 순간 역행; [top] = 엔진이 고른 주요 접촉; ≈ = 며칠 번지는 날짜("무렵"); (지남) = 기준일 ${f.asOf} 전)`,
      `## SKY ${Y} (window ${a.window.from} → ${toIncl} inclusive; orb ${YEAR_TRANSIT_ORB}°; R = retrograde at that moment; [top] = the engine's main contacts; ≈ = a date that spreads over several days ("around"); (past) = before ${f.asOf})`
    )
  )
  if (a.transits.length) {
    out.push(
      L(
        '느린 행성 → 본명 (오브 진입 · 정확 · 오브 이탈; 이탈이 없으면 창 끝까지 오브 안):',
        'slow planets to natal (enters orb · exact · leaves orb; no "leaves orb" = still in orb at the window end):'
      )
    )
    for (const t of a.transits) out.push(transitLine(t, locale, f.asOf, sig.top.has(transitKey(t))))
  } else out.push(L('느린 행성 → 본명: 창 안에 없음', 'slow planets to natal: none in the window'))
  if (a.moonArc.length) {
    out.push(
      L(
        '느린 행성 → ~달 범위 (출생시각 미상; 오브 = 출생일 달 범위의 어느 점과 정확한 각, 정확 = 정오 값):',
        'slow planets to the ~Moon range (birth time unknown; in orb = exact to some point of the birth-day Moon range; exact = its noon value):'
      )
    )
    for (const t of a.moonArc) out.push(transitLine(t, locale, f.asOf, sig.top.has(transitKey(t))))
  }
  // 세대 행성(천왕·해왕·명왕)의 정지는 배경 — 본명 접촉은 위 [top]/정확 R 표지로 이미 보인다.
  const stations = a.stations.filter((x) => !OUTER_BODIES.has(x.body))
  if (stations.length)
    out.push(
      `${L('정지 (R = 역행 시작, D = 순행 시작)', 'stations (R = turns retrograde, D = turns direct)')}: ${stations.map((x) => `${pt(x.body)} ${x.kind} ${x.date}${pastTag(x.date, f.asOf, locale)}`).join(' · ')}`
    )
  if (a.ingresses.length)
    out.push(
      `${L('사인 진입 (R = 역행으로 되돌아 들어감)', 'sign ingresses (R = moving back while retrograde)')}: ${a.ingresses.map((x) => `${pt(x.body)} → ${sg(x.sign)} ${x.date}${x.retro ? ' R' : ''}${pastTag(x.date, f.asOf, locale)}`).join(' · ')}`
    )
  if (a.eclipses.length) {
    out.push(
      L(
        `일·월식 (본명 접촉 ≤${YEAR_TRANSIT_ORB}°):`,
        `eclipses (contacts with natal points ≤${YEAR_TRANSIT_ORB}°):`
      )
    )
    for (const e of a.eclipses) {
      const kind = en
        ? `${e.kind} ${e.type} eclipse`
        : `${e.type === 'solar' ? '일식' : '월식'}(${e.kind})`
      const house = e.house ? L(` (본명 H${e.house})`, ` (natal H${e.house})`) : ''
      const contacts = e.contacts.length
        ? e.contacts
            .map(
              (c) =>
                `${c.varies ? '~' : ''}${pt(c.point)} ${timingLabels.aspect(c.aspect, locale)} ${c.orb.toFixed(2)}°`
            )
            .join('; ')
        : L('접촉 없음', 'none')
      out.push(
        `  ${e.date}${pastTag(e.date, f.asOf, locale)} ${kind} ${sg(e.sign)} ${e.degree}°${house}: ${contacts}`
      )
    }
  }
  out.push(
    a.solarReturn
      ? L(
          `솔라 리턴 ${Y}: ${a.solarReturn.date} ${a.solarReturn.time} (태양이 출생 위치로 돌아오는 순간)`,
          `solar return ${Y}: ${a.solarReturn.date} ${a.solarReturn.time} (the Sun returns to its birth position)`
        )
      : L(
          `솔라 리턴 ${Y}: 싣지 않음 (출생시각 미상 — 순간이 출생시각에 달림)`,
          `solar return ${Y}: not listed (birth time unknown — the moment depends on the birth time)`
        )
  )
  return out.join('\n').trim() + '\n'
}

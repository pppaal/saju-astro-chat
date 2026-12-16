/**
 * 신년 리포트 v2 — 두 시계 한 줄(CrossTimeline)을 모델이 읽는 짧은 텍스트로(ko/en).
 *
 * formatYearReportFacts 끝에 붙는 "## CROSS-TIMELINE" 절. 사실표와 같은 날 것의 문법(날짜
 * YYYY-MM-DD, 관계 토큰 '壬丁 combine day stem', 각 [trine])에 id 를 [대괄호]로 단다 — 모델은
 * 수렴·분기·주요 날짜를 이 id 로 가리킨다(reportSchema 가 확인). 판정어 없이 엔진 값만.
 * 순수 — 시계를 읽지 않는다.
 */
import { SIBSIN_EN } from '@/lib/saju/sibsinLabels'
import { timingLabels } from '@/lib/destiny/astroSlim'
import type { LuckRelationKind } from '@/lib/saju/currentUnse'
import { AREAS, AREA_TABLE, TEN_GOD_KEY, type Area, type Palace, type TenGodKey } from './areas'
import type {
  CrossTimeline,
  ElementRole,
  KeyDateReason,
  SkyEvent,
  SkyTexture,
  Touch,
} from './crossTimeline'

type Locale = 'ko' | 'en'

const REL_EN: Partial<Record<LuckRelationKind, string>> = {
  천간합: 'combine',
  천간충: 'clash',
  지지충: 'clash',
  지지육합: 'union',
  지지형: 'punishment',
  지지파: 'break',
  지지해: 'harm',
  원진: 'resentment',
  반합: 'half-trine',
  지지삼합: 'trine',
  반음: 'double clash',
  공망: 'void',
}
const REL_KO: Partial<Record<LuckRelationKind, string>> = {
  천간합: '합',
  천간충: '충',
  지지충: '충',
  지지육합: '육합',
  지지형: '형',
  지지파: '파',
  지지해: '해',
  원진: '원진',
  반합: '반합',
  지지삼합: '삼합',
  반음: '반음',
  공망: '공망',
}
const PALACE_WORD: Record<Palace, { ko: string; en: string }> = {
  year: { ko: '연주', en: 'year' },
  month: { ko: '월주', en: 'month' },
  dayStem: { ko: '일간', en: 'day stem' },
  dayBranch: { ko: '일지', en: 'day branch' },
  hour: { ko: '시주', en: 'hour' },
}
const SAJU_TEXTURE: Record<string, { ko: string; en: string }> = {
  pullsTogether: { ko: '끌어당김', en: 'pulls-together' },
  rubs: { ko: '마찰', en: 'rubs' },
  lighter: { ko: '가벼움', en: 'lighter' },
  mixed: { ko: '섞임', en: 'mixed' },
}
const SKY_TEXTURE: Record<SkyTexture, { ko: string; en: string }> = {
  flowing: { ko: '흐름', en: 'flowing' },
  tense: { ko: '긴장', en: 'tense' },
  fusion: { ko: '겹침', en: 'fusion' },
  eclipse: { ko: '식', en: 'eclipse' },
}
const ROLE: Record<ElementRole, { ko: string; en: string }> = {
  helpful: { ko: '용신(도움)', en: 'helpful' },
  favorable: { ko: '희신(도움)', en: 'favorable' },
  demanding: { ko: '기신(부담)', en: 'demanding (foe)' },
  rival: { ko: '구신(부담)', en: 'demanding (rival)' },
  none: { ko: '용신 줄에 없음(역할 없음)', en: 'no listed role' },
}
const ELEMENT: Record<string, { ko: string; en: string }> = {
  wood: { ko: '목', en: 'Wood' },
  fire: { ko: '화', en: 'Fire' },
  earth: { ko: '토', en: 'Earth' },
  metal: { ko: '금', en: 'Metal' },
  water: { ko: '수', en: 'Water' },
  air: { ko: '공기', en: 'air' },
}
const LOST: Record<CrossTimeline['lost'][number], { ko: string; en: string }> = {
  hourPillar: { ko: '시주', en: 'hour pillar' },
  ascendant: { ko: '상승점', en: 'rising sign (ASC)' },
  mc: { ko: 'MC', en: 'MC' },
  houses: { ko: '하우스', en: 'houses' },
  profection: { ko: '프로펙션(그 해의 주인 행성)', en: 'profection (lord of the year)' },
  solarReturnMoment: { ko: '솔라 리턴 순간', en: 'solar-return moment' },
  moonExact: { ko: '달의 정확한 위치(날짜는 무렵)', en: 'exact Moon (its dates are "around")' },
  dayPillarCertain: {
    ko: '일주 확정(출생 시각에 따라 바뀜)',
    en: 'a certain day pillar (it depends on the birth time)',
  },
  luckCycle: { ko: '대운(성별 규약에 달림)', en: 'luck cycle (depends on a gender convention)' },
  sky: { ko: '점성 전체', en: 'the whole sky side' },
}

const TEN_GOD_KO: Record<TenGodKey, string> = Object.fromEntries(
  Object.entries(TEN_GOD_KEY).map(([ko, k]) => [k, ko])
) as Record<TenGodKey, string>

function tenGodLabel(k: TenGodKey | null, locale: Locale): string {
  if (!k) return '-'
  const ko = TEN_GOD_KO[k]
  return locale === 'en' ? (SIBSIN_EN[ko] ?? k) : ko
}

const areaWord = (a: Area | null, locale: Locale) => (a ? AREA_TABLE[a][locale] : '-')

function touchToken(t: Touch, locale: Locale): string {
  if (t.kind === '공망') return `${locale === 'en' ? 'void' : '공망'} ${t.luckChar}`
  const rel = (locale === 'en' ? REL_EN : REL_KO)[t.kind] ?? t.kind
  const missing =
    t.kind === '반합' && t.extra?.missing
      ? locale === 'en'
        ? ` (${t.extra.missing} absent)`
        : ` (${t.extra.missing} 없음)`
      : ''
  return `${t.luckChar}${t.natalChar} ${rel} ${PALACE_WORD[t.pillar][locale]}${missing}`
}

/** 영역별로 묶은 관계: 'you pulls-together (壬丁 combine day stem)'. */
function touchesByArea(ts: Touch[], locale: Locale): string {
  const parts: string[] = []
  for (const a of AREAS) {
    const here = ts.filter((t) => t.area === a)
    if (!here.length) continue
    const counted = here.filter((t) => t.texture !== 'lighter')
    const tex = counted.length
      ? counted.every((t) => t.texture === 'pullsTogether')
        ? 'pullsTogether'
        : counted.every((t) => t.texture === 'rubs')
          ? 'rubs'
          : 'mixed'
      : 'lighter'
    parts.push(
      `${areaWord(a, locale)} ${SAJU_TEXTURE[tex][locale]} (${here.map((t) => touchToken(t, locale)).join(', ')})`
    )
  }
  return parts.length ? parts.join(' · ') : locale === 'en' ? 'no natal relation' : '원국 관계 없음'
}

const pt = (n: string, locale: Locale) =>
  timingLabels.point(n === 'True Node' || n === 'Mean Node' ? 'Node' : n, locale)

function eventName(e: SkyEvent, locale: Locale): string {
  if (e.kind === 'eclipse')
    return `${locale === 'en' ? e.body : e.body.includes('solar') ? '일식' : '월식'} ${timingLabels.aspect(e.aspect, locale)} ${e.approx ? '~' : ''}${pt(e.target, locale)}`
  return `${pt(e.body, locale)}(t) ${timingLabels.aspect(e.aspect, locale)} ${e.approx ? '~' : ''}${pt(e.target, locale)}`
}

function eventLine(e: SkyEvent, locale: Locale, asOf: string): string {
  const L = (ko: string, en: string) => (locale === 'ko' ? ko : en)
  const ex = e.exacts
    .map(
      (x) =>
        `${x.around ? '≈' : ''}${x.date}${x.retro ? ' R' : ''}${x.date < asOf ? L(' (지남)', ' (past)') : ''}`
    )
    .join(', ')
  const flags = [
    e.top ? '[top]' : '',
    e.lordOfYear ? L('[그 해의 주인]', '[lord of the year]') : '',
  ]
    .filter(Boolean)
    .join(' ')
  const span = e.kind === 'eclipse' ? '' : ` · ${L('오브', 'orb')} ${e.from}→${e.to}`
  return `  [${e.id}] ${eventName(e, locale)} · ${areaWord(e.area, locale)} · ${SKY_TEXTURE[e.texture][locale]}${span} · ${L('정확', 'exact')} ${ex}${flags ? ` ${flags}` : ''}`
}

function reasonText(
  r: KeyDateReason,
  c: CrossTimeline,
  ev: Map<string, SkyEvent>,
  locale: Locale
): string {
  const L = (ko: string, en: string) => (locale === 'ko' ? ko : en)
  switch (r.what) {
    case 'ipchun':
      return L(
        '입춘 — 사주의 새해(태양 물병자리 15°)',
        'Ipchun — the saju year turns (Sun 15° Aquarius)'
      )
    case 'lunarNewYear':
      return L('음력설(미국 달력 대부분)', 'Lunar New Year on most US calendars')
    case 'exact': {
      const e = r.ref ? ev.get(r.ref) : undefined
      return e ? `${eventName(e, locale)} ${L('정확', 'exact')} [${e.id}]` : (r.ref ?? '')
    }
    case 'eclipse': {
      const e = c.sky.background.eclipses.find((x) => x.id === r.ref)
      const touching = [...ev.values()].filter(
        (x) => x.kind === 'eclipse' && e && x.from === e.date
      )
      if (!e) return r.ref ?? ''
      const kind =
        locale === 'en' ? `${e.kind} ${e.type} eclipse` : e.type === 'solar' ? '일식' : '월식'
      const on = touching.length
        ? touching
            .map((x) => `${timingLabels.aspect(x.aspect, locale)} ${pt(x.target, locale)}`)
            .join(', ')
        : L('본명 접촉 없음', 'no natal contact')
      return `${kind} ${timingLabels.sign(e.sign, locale)} ${e.degree}° (${on})`
    }
    case 'mercuryRx': {
      const rx = c.sky.background.mercuryRx.find((x) => `mercuryRx:${x.from}` === r.ref)
      if (!rx) return r.ref ?? ''
      return rx.openEnd
        ? L(
            '수성 역행 시작(창 끝까지 역행)',
            'Mercury turns retrograde (still retrograde at the window end)'
          )
        : L(`수성 역행 시작(→ ${rx.to} 순행)`, `Mercury turns retrograde (direct again ${rx.to})`)
    }
    case 'solarReturn':
      return L('솔라 리턴(태양이 출생 위치로)', 'solar return (the Sun back at its birth position)')
    case 'profection': {
      const age = Number(r.ref?.split(':')[1])
      const p = c.sky.profection?.find((x) => x.age === age)
      return p
        ? L(
            `생일 — 프로펙션이 ${p.house}하우스 ${timingLabels.sign(p.sign, 'ko')}로(주인 ${pt(p.lord, 'ko')}, ${areaWord(p.area, 'ko')})`,
            `birthday — the profection moves to house ${p.house} ${p.sign} (lord ${p.lord}, ${areaWord(p.area, 'en')})`
          )
        : (r.ref ?? '')
    }
    case 'convergence':
      return L(
        `M${r.month} 도 같은 영역(${(r.areas ?? []).map((a) => areaWord(a, 'ko')).join(', ')})`,
        `M${r.month} lands on the same area (${(r.areas ?? []).map((a) => areaWord(a, 'en')).join(', ')})`
      )
  }
}

const round2 = (n: number) => n.toFixed(2)

/** "## CROSS-TIMELINE" 절(줄 배열). */
export function formatCrossTimeline(c: CrossTimeline, locale: Locale = 'en'): string[] {
  const L = (ko: string, en: string) => (locale === 'ko' ? ko : en)
  const out: string[] = []
  const ev = new Map(c.sky.events.map((e) => [e.id, e]))
  const yp = `${c.saju.year.stem}${c.saju.year.branch}`
  const monthRow = (n: number) => c.saju.months.find((m) => m.n === n)

  out.push(
    L(
      '## 두 시계 한 줄 (CROSS-TIMELINE) — 리포트의 뼈대. [대괄호] = 리포트 JSON 이 가리키는 id',
      '## CROSS-TIMELINE — two clocks, one Sun: the spine of the report. [brackets] = ids the report JSON refers to'
    )
  )
  // 출생 시각을 모르면 각(ASC/MC)·하우스·시주는 범례에서도 뺀다 — 모델이 없는 점을 쓰지 않게
  const noAsc = c.lost.includes('ascendant')
  const noMc = c.lost.includes('mc')
  const noHouses = c.lost.includes('houses')
  const noHour = c.lost.includes('hourPillar')
  const noSky = c.lost.includes('sky')
  const areaRows = AREAS.map((a) => {
    const r = AREA_TABLE[a]
    const pts = (noSky ? [] : r.skyPoints)
      .filter((p) => !(noAsc && p === 'Ascendant') && !(noMc && p === 'MC'))
      .map((p) => pt(p, locale))
    if (a === 'people' && !noAsc && !noSky)
      pts.push(L('하강점(ASC 정반대)', 'DSC (opposite the ASC)'))
    if (a === 'home' && !noMc && !noSky) pts.push(L('IC(MC 정반대)', 'IC (opposite the MC)'))
    const palace =
      r.palace === 'hour' && noHour
        ? L('시주(모름)', 'hour (unknown)')
        : PALACE_WORD[r.palace][locale]
    const houses = noHouses || noSky ? '' : ` · ${L('하우스', 'houses')} ${r.houses.join(', ')}`
    return `${r[locale]} = ${palace}${pts.length ? ` · ${pts.join(', ')}` : ''}${houses}`
  })
  out.push(
    L(
      `# 다섯 영역(두 체계의 공용 어휘 — 무엇이냐가 아니라 어디에 닿느냐로 비교): ${areaRows.join(' | ')}`,
      `# five life areas (one shared vocabulary — compare where things land, not what they are): ${areaRows.join(' | ')}`
    )
  )
  out.push(
    L(
      '# 결: 사주 끌어당김(합·육합·반합·삼합) · 마찰(충·형·파·해·원진) · 가벼움(공망, 세지 않음) / 하늘 흐름(삼분·육분) · 긴장(사각·대립) · 겹침(합) · 식. 결은 좋고 나쁨이 아니다.',
      '# textures: saju pulls-together (combine, union, alliance) · rubs (clash and the other frictions) · lighter (void, not counted) / sky flowing (trine, sextile) · tense (square, opposition) · fusion (conjunction) · eclipse. A texture is never good or bad.'
    )
  )
  out.push(
    L(
      `# 사주의 달은 태양이 각 사인의 15°에 닿을 때 열린다(입춘 = 물병자리 15°) — 두 달력은 같은 태양을 본다.${noHouses || noSky ? '' : ' 하우스는 홀사인.'}`,
      `# each saju month opens when the Sun reaches 15° of a sign (Ipchun = 15° Aquarius) — both calendars follow the same Sun.${noHouses || noSky ? '' : ' Houses here are whole-sign.'}`
    )
  )

  // ── 시계 ──
  const k = c.clocks
  const clockBits = [
    `${L('입춘', 'Ipchun')} ${k.ipchun.date} ${k.ipchun.time} (${L('태양 물병자리 15°', 'Sun 15° Aquarius')})`,
    k.lunarNewYearUs
      ? `${L('음력설(미국 달력)', 'Lunar New Year on US calendars')} ${k.lunarNewYearUs}`
      : '',
    k.seollal ? `${L('설날(한국)', 'Seollal in Korea')} ${k.seollal}` : '',
    `${L('다음 입춘', 'next Ipchun')} ${k.nextIpchun.date} ${k.nextIpchun.time}`,
    `${L('생일', 'birthday')} ${k.birthday}`,
    k.solarReturn
      ? `${L('솔라 리턴', 'solar return')} ${k.solarReturn.date} ${k.solarReturn.time}`
      : '',
  ].filter(Boolean)
  out.push(`${L('시계', 'clocks')}: ${clockBits.join(' · ')}`)
  const flagBits: string[] = []
  if (k.flags.lnyNewMoonIsEclipse)
    flagBits.push(
      L(
        `음력설의 삭이 일식이다(${c.sky.background.eclipses.find((e) => e.type === 'solar' && (e.date === k.lunarNewYearUs || e.date === k.seollal))?.date ?? ''}) — 모두에게 같은 하늘(개인 주장 아님)`,
        `the Lunar New Year new moon is itself a solar eclipse (${c.sky.background.eclipses.find((e) => e.type === 'solar' && (e.date === k.lunarNewYearUs || e.date === k.seollal))?.date ?? ''}) — collective, not a personal claim`
      )
    )
  if (k.flags.eclipseInYearPillarMonth.length) {
    const m = c.saju.months.find(
      (x) => x.stem === c.saju.year.stem && x.branch === c.saju.year.branch
    )
    flagBits.push(
      L(
        `세운과 같은 간지의 달(M${m?.n} ${yp}) 안의 식: ${k.flags.eclipseInYearPillarMonth.join(', ')} — 모두에게 같은 하늘`,
        `eclipses inside the month that repeats the year pillar (M${m?.n} ${yp}): ${k.flags.eclipseInYearPillarMonth.join(', ')} — collective`
      )
    )
  }
  if (flagBits.length) out.push(`${L('깃발', 'flags')}: ${flagBits.join(' · ')}`)

  // ── 해의 틀 ──
  const y = c.saju.year
  out.push(L('해의 틀:', 'YEAR FRAME:'))
  out.push(
    `  ${L('사주', 'saju')}: ${yp} = ${tenGodLabel(y.tenGods.outer, locale)}/${tenGodLabel(y.tenGods.inner, locale)} → ${L('결', 'flavor')} ${areaWord(y.flavorAreas.outer, locale)} / ${areaWord(y.flavorAreas.inner, locale)} · ${L('원국에 닿음', 'touches')}: ${touchesByArea(y.touches, locale)} · ${L('오행', 'elements')}: ${y.stem} ${ELEMENT[c.signature.yearAdds[0]?.element ?? '']?.[locale] ?? ''} → ${ROLE[y.elementRoles.stem][locale]} · ${y.branch} ${ELEMENT[c.signature.yearAdds[1]?.element ?? '']?.[locale] ?? ''} → ${ROLE[y.elementRoles.branch][locale]}`
  )
  const skyBits: string[] = []
  for (const p of c.sky.profection ?? [])
    skyBits.push(
      L(
        `프로펙션 ${p.from}→${p.to} 만 ${p.age}세 = ${p.house}하우스 ${timingLabels.sign(p.sign, 'ko')}, 주인 ${pt(p.lord, 'ko')} (${areaWord(p.area, 'ko')})`,
        `profection ${p.from}→${p.to} age ${p.age} = house ${p.house} ${p.sign}, lord ${p.lord} (${areaWord(p.area, 'en')})`
      )
    )
  for (const s of c.sky.slowHouses ?? [])
    skyBits.push(
      `${pt(s.body, locale)} ${L(`${s.house}하우스`, `house ${s.house}`)} ${timingLabels.sign(s.sign, locale)} (${areaWord(s.area, locale)}) ${s.from}→${s.to}`
    )
  const tops = c.sky.events.filter((e) => e.top)
  if (tops.length)
    skyBits.push(
      `${L('주요 접촉', 'main contacts')}: ${tops.map((e) => `[${e.id}] ${areaWord(e.area, locale)}`).join(', ')}`
    )
  if (noSky)
    skyBits.push(
      L(
        '이번에는 하늘 계산을 하지 못했다 — 사주만으로 쓰고, 그 점을 한 번 밝힌다',
        'the sky side could not be calculated this time — write from saju alone and say so once'
      )
    )
  else if (!c.sky.profection)
    skyBits.push(
      L(
        '프로펙션·하우스 없음(출생 시각 또는 출생지 미상) — 하늘 쪽은 주요 접촉만',
        'no profection or houses (birth time or place unknown) — the sky side is the main contacts only'
      )
    )
  out.push(`  ${L('하늘', 'sky')}: ${skyBits.join(' · ')}`)
  const ym = c.yearMeet
  const list = (xs: Area[]) =>
    xs.length ? xs.map((a) => areaWord(a, locale)).join(', ') : L('없음', 'none')
  if (!noSky)
    out.push(
      `  ${L('만나는 곳', 'meet')}: ${L('둘 다', 'shared')} ${list(ym.shared)} · ${L('사주만', 'saju only')} ${list(ym.sajuOnly)} · ${L('하늘만', 'sky only')} ${list(ym.skyOnly)} · ${L('점수(사주/하늘, 각 체계 안 0–1)', 'scores (saju/sky, 0–1 within each system)')}: ${AREAS.map((a) => `${areaWord(a, locale)} ${round2(ym.scores[a].saju)}/${round2(ym.scores[a].sky)}`).join(' · ')}`
    )
  if (c.saju.decade)
    out.push(
      L(
        `  대운(배경 — 장·수렴·주요 날짜에 쓰지 않음): ${c.saju.decade.stem}${c.saju.decade.branch} 만 ${c.saju.decade.ageFrom}~${c.saju.decade.ageTo}세 · ${touchesByArea(c.saju.decade.touches, 'ko')}`,
        `  luck cycle (background — never in chapters, meetings or key dates): ${c.saju.decade.stem}${c.saju.decade.branch} ages ${c.saju.decade.ageFrom}~${c.saju.decade.ageTo} · ${touchesByArea(c.saju.decade.touches, 'en')}`
      )
    )

  // ── 서명 ──
  const sg = c.signature
  const sajuCounts = (['wood', 'fire', 'earth', 'metal', 'water'] as const)
    .map((e) => `${ELEMENT[e][locale]} ${sg.saju.counts[e]}`)
    .join(' · ')
  const dm = sg.saju.dayMaster
  // 차트 원소는 소문자(사주 오행 Wood·Fire … 와 구별).
  const skyCounts = sg.sky
    ? (['fire', 'earth', 'air', 'water'] as const)
        .map((e) => `${locale === 'en' ? e : ELEMENT[e].ko} ${sg.sky!.counts[e]}`)
        .join(' · ')
    : L('계산 못 함', 'not available')
  out.push(
    L(
      `서명: 사주(${sg.saju.total}글자) ${sajuCounts}; 일간 ${dm.stem} ${dm.yinYang === 'yin' ? '음' : '양'}${ELEMENT[dm.element ?? '']?.ko ?? ''} ${dm.strength5 ?? ''} | 차트(${sg.sky?.counted.map((p) => pt(p.replace('~', ''), 'ko')).join('·') ?? '-'}) ${skyCounts} | 가장 강한 쪽: 사주 ${ELEMENT[sg.dominant.saju ?? '']?.ko ?? '-'}, 차트 ${ELEMENT[sg.dominant.sky ?? '']?.ko ?? '-'} — ${sg.shared ? `둘 다 ${ELEMENT[sg.shared].ko}` : '같은 원소 없음'} | ${yp}가 더하는 것: ${sg.yearAdds.map((x) => `${x.char} ${ELEMENT[x.element ?? '']?.ko ?? ''}(${ROLE[x.role].ko})`).join(', ')} | 다리: 화·토·수는 정확히 맞고, 목·금 ↔ 공기는 느슨할 뿐(일치라 하지 않음)`,
      `SIGNATURE: saju (${sg.saju.total} characters) ${sajuCounts}; day master ${dm.stem} ${dm.yinYang ?? ''} ${ELEMENT[dm.element ?? '']?.en ?? ''}, ${dm.strength5 ?? ''} | chart (${sg.sky?.counted.map((p) => pt(p, 'en')).join(', ') ?? '-'}) ${skyCounts} | strongest: saju ${ELEMENT[sg.dominant.saju ?? '']?.en ?? '-'}, chart ${sg.dominant.sky ?? '-'} — ${sg.shared ? `shared ${sg.shared}` : 'no shared element'} | ${yp} adds ${sg.yearAdds.map((x) => `${x.char} ${ELEMENT[x.element ?? '']?.en ?? ''} (${ROLE[x.role].en})`).join(', ')} | bridge: fire, earth and water match exactly; wood and metal map to air only loosely (never call that agreement)`
    )
  )

  // ── 쓰이는 하늘 사건 ──
  const used = new Set<string>()
  for (const s of c.seasons) for (const id of s.skyIds) used.add(id)
  for (const cv of c.meetings.convergences) used.add(cv.sky.eventId)
  for (const d of c.meetings.divergences) if (d.skyEventId) used.add(d.skyEventId)
  for (const kd of c.keyDates)
    for (const r of kd.reasons) if (r.what === 'exact' && r.ref) used.add(r.ref)
  if (!noSky)
    out.push(
      L(
        '개인 하늘 사건(아래에서 쓰는 것; ≈ = 며칠 번지는 날짜, ~ = 출생시각 미상의 근사):',
        'PERSONAL SKY EVENTS (the ones used below; ≈ = a date that spreads over several days, ~ = approximate, birth time unknown):'
      )
    )
  for (const e of c.sky.events) if (used.has(e.id)) out.push(eventLine(e, locale, c.asOf))

  // ── 계절 ──
  out.push(L('계절(장):', 'SEASONS (the chapters):'))
  for (const s of c.seasons) {
    const head =
      s.key === 'threshold'
        ? L(
            `  문턱 ${s.from}→${s.to} · 앞 사주년 ${c.saju.year.previous.stem}${c.saju.year.previous.branch} 이 아직 흐름(이 해의 사주 달 없음) · 태양 → ${s.sunTo}`,
            `  threshold ${s.from}→${s.to} · the previous saju year ${c.saju.year.previous.stem}${c.saju.year.previous.branch} still runs (no saju months of this year yet) · Sun → ${s.sunTo}`
          )
        : `  ${L({ spring: '봄', summer: '여름', autumn: '가을', winter: '겨울' }[s.key], s.key)} ${s.from}→${s.to} · M${s.months[0]}–M${s.months[2]} · ${L('태양', 'Sun')} ${s.sunFrom} → ${s.sunTo}`
    out.push(head)
    if (s.months.length) {
      const rows = s.months
        .map((n) => monthRow(n))
        .filter((m): m is NonNullable<typeof m> => !!m)
        .map(
          (m) =>
            `M${m.n} ${m.stem}${m.branch} ${m.from}→${m.to} (${tenGodLabel(m.tenGods.outer, locale)}/${tenGodLabel(m.tenGods.inner, locale)}): ${touchesByArea(m.touches, locale)}`
        )
      out.push(`    ${L('사주', 'saju')}: ${rows.join(' | ')}`)
    }
    out.push(
      `    ${L('하늘', 'sky')}: ${noSky ? L('계산 못 함', 'not available') : s.skyIds.length ? s.skyIds.map((id) => `[${id}]`).join(' ') : L('이 계절 개인 정확 없음', 'no personal exact this season')}`
    )
    if (s.background) {
      if (s.background.kind === 'mercuryRx') {
        const rx = c.sky.background.mercuryRx.find(
          (r) => `mercuryRx:${r.from}` === s.background!.ref
        )
        if (rx)
          out.push(
            `    ${L('배경', 'background')}: ${
              rx.openEnd
                ? L(
                    `수성 역행 ${rx.from}부터(창 끝까지)`,
                    `Mercury retrograde from ${rx.from} (to the window end)`
                  )
                : L(`수성 역행 ${rx.from} → ${rx.to}`, `Mercury retrograde ${rx.from} → ${rx.to}`)
            }`
          )
      } else {
        const [, body, date] = s.background.ref.split(':')
        const ing = c.sky.background.ingresses.find((x) => x.body === body && x.date === date)
        if (ing)
          out.push(
            `    ${L('배경', 'background')}: ${pt(ing.body, locale)} → ${timingLabels.sign(ing.sign, locale)} ${ing.date}`
          )
      }
    }
    if (s.key !== 'threshold' && !noSky)
      out.push(
        `    ${L('만남', 'meetings')}: ${s.meetingIds.length ? s.meetingIds.map((id) => `[${id}]`).join(' ') : L('없음 — 이 계절엔 두 시계가 따로 간다', 'none — the two clocks run separately this season')}`
      )
  }

  // ── 수렴 ──
  out.push(
    L(
      '수렴(같은 영역 · 같은 주 — 뼈대, 날짜 순; "같은 방향"은 sameTexture yes 일 때만):',
      'CONVERGENCES (same area, same weeks — the spine, date order; "same direction" only when sameTexture is yes):'
    )
  )
  if (!c.meetings.convergences.length)
    out.push(
      noSky
        ? L(
            '  없음 — 하늘 쪽을 계산하지 못했다',
            '  none — the sky side is not available this time'
          )
        : L(
            '  없음 — 올해 두 시계는 각자의 길을 간다(그렇게 솔직히 쓴다)',
            '  none — this year your two clocks keep separate tracks (say so plainly)'
          )
    )
  for (const cv of c.meetings.convergences) {
    const e = ev.get(cv.sky.eventId)
    const m = monthRow(cv.saju.month)
    out.push(
      `  [${cv.id}] ${areaWord(cv.area, locale)} · ${cv.from}→${cv.to} · ${L('기준일', 'anchor')} ${cv.anchorDate} · ${cv.season} · ${L('사주', 'saju')} M${cv.saju.month}${m ? ` ${m.stem}${m.branch}` : ''} ${SAJU_TEXTURE[cv.saju.texture][locale]}: ${cv.saju.touches.map((t) => touchToken(t, locale)).join(', ')} · ${L('하늘', 'sky')} [${cv.sky.eventId}]${e ? ` ${eventName(e, locale)}` : ''} ${SKY_TEXTURE[cv.sky.texture][locale]} · sameTexture ${cv.sameTexture === true ? 'yes' : cv.sameTexture === false ? L('no(반대 결)', 'no (opposite textures)') : L('n/a(비교 안 됨)', 'n/a (not comparable)')}`
    )
  }

  // ── 분기 ──
  out.push(
    L(
      '분기(선택의 틀 — 좋고 나쁨 아님; 글에는 rank 1–2):',
      'DIVERGENCES (framed as a choice, never good or bad; prose uses rank 1–2):'
    )
  )
  if (!c.meetings.divergences.length) out.push(`  ${L('없음', 'none')}`)
  for (const d of [...c.meetings.divergences].sort((x, y) => x.rank - y.rank)) {
    const desc =
      d.kind === 'split'
        ? L(
            `갈림: 사주는 ${areaWord(d.sajuArea, 'ko')} 쪽, 하늘의 주요 접촉 [${d.skyEventId}] 는 ${areaWord(d.skyArea, 'ko')} 쪽 — 서로의 영역을 건드리지 않음`,
            `split: saju leans on ${areaWord(d.sajuArea, 'en')} while the sky's main contact [${d.skyEventId}] lands on ${areaWord(d.skyArea, 'en')} — neither touches the other's area`
          )
        : d.kind === 'sajuCalm'
          ? L(
              `사주 잔잔(마찰 0) · 하늘 바쁨: [${d.skyEventId}] (${areaWord(d.skyArea, 'ko')}) — 쉬어 가는 창이라 하지 않는다`,
              `saju calm (no friction) while the sky is busy: [${d.skyEventId}] (${areaWord(d.skyArea, 'en')}) — never call it a rest window`
            )
          : L(
              `사주 바쁨(관계 ${d.strength}, 가장 많은 곳 ${areaWord(d.sajuArea, 'ko')}) · 이 달에 정확해지는 개인 하늘 접촉 없음`,
              `saju busy (${d.strength} relations, most in ${areaWord(d.sajuArea, 'en')}) while no personal sky contact turns exact this month`
            )
    out.push(`  [${d.id}] rank ${d.rank} · M${d.month} ${d.from}→${d.to} · ${d.season} · ${desc}`)
  }

  // ── 주요 날짜 후보 ──
  out.push(
    L(
      '주요 날짜 후보(id 로 6–9개를 고른다; 지난 날짜는 없음):',
      'KEY-DATE CANDIDATES (choose 6–9 by id; past dates are already left out):'
    )
  )
  for (const kd of c.keyDates) {
    const when = `${kd.date}${kd.time ? ` ${kd.time}` : ''}`
    const also = kd.alsoDate
      ? L(` (한국 설날 ${kd.alsoDate})`, ` (Seollal in Korea ${kd.alsoDate})`)
      : ''
    const month = kd.sajuMonth ? ` · ${L('사주', 'saju')} M${kd.sajuMonth}` : ''
    out.push(
      `  [${kd.id}] ${when}${also}${month} · ${kd.reasons.map((r) => `${r.system}: ${reasonText(r, c, ev, locale)}`).join(' · ')}${kd.convergenceId ? ` · [${kd.convergenceId}]` : ''}`
    )
  }

  // ── 영역 ──
  out.push(
    L('영역(덮는 정도 · 사주 닻 | 하늘 닻):', 'AREAS (coverage · saju anchors | sky anchors):')
  )
  for (const a of AREAS) {
    const r = c.areas[a]
    out.push(
      `  ${areaWord(a, locale)}: ${r.coverage} · ${r.sajuAnchors.join(', ') || '-'} | ${r.skyAnchors.join(', ') || '-'}`
    )
  }
  out.push(
    `${L('이 읽기가 못 보는 것', 'CANNOT SEE')}: ${c.lost.length ? c.lost.map((x) => LOST[x][locale]).join(', ') : L('없음', 'nothing listed')}`
  )
  return out
}

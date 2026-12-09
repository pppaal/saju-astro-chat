/**
 * Slim the astrology self-block (formatAstroSelf) down to the "current" timing
 * signals only — transits, eclipses, solar return, secondary progression — in
 * the compact v2 format. Natal positions / aspects / profection are built
 * separately in counselorContext (directly from the chart). Only filters /
 * drops / reformats — never alters a computed number, and adds no verdict words.
 *
 * Every date is a full YYYY-MM-DD (year-less MM-DD dates were misread by the model).
 * The solar-return line puts the chart in force BEFORE the next return date.
 */

import { PLANET_KO as PLANET_KO_BASE } from '@/lib/calendar-engine/data/planetNames'

export type SlimLocale = 'ko' | 'en'

// 10행성 + 앵글(ASC/Asc/MC) 은 캘린더 엔진 공용 정본(PLANET_KO) 재사용.
// Node(북교점) 는 이 소비처 고유 키라 spread 후 추가.
const PLANET_KO: Record<string, string> = {
  ...PLANET_KO_BASE,
  Node: '북교점',
  // 본명 추가점(B1) — 일·월식 접촉 대상으로 온다. 이름은 캘린더 KO 칩(evidenceLadder)과 같게.
  Chiron: '카이런',
  Lilith: '릴리스',
  Fortune: '포르투나',
  Vertex: '버텍스',
}
const SIGN_KO: Record<string, string> = {
  Aries: '양',
  Taurus: '황소',
  Gemini: '쌍둥이',
  Cancer: '게',
  Leo: '사자',
  Virgo: '처녀',
  Libra: '천칭',
  Scorpio: '전갈',
  Sagittarius: '사수',
  Capricorn: '염소',
  Aquarius: '물병',
  Pisces: '물고기',
}
// aspect → 한국어 뜻 (깨진 □ 박스 + LLM 디코드 오역 방지; 궁합과 동일 정책)
const ASP_SYM: Record<string, string> = {
  conjunction: '[결합]',
  opposition: '[대립]',
  trine: '[조화]',
  square: '[긴장]',
  sextile: '[협력]',
}
// EN locale 은 영어 관계어로 — 한국어 라벨이 영어 응답에 새지 않게.
const ASP_EN: Record<string, string> = {
  conjunction: '[conjunction]',
  opposition: '[opposition]',
  trine: '[trine]',
  square: '[square]',
  sextile: '[sextile]',
}

const MAJOR = /(?<![A-Za-z])(?:Conjunction|Opposition|Trine|Square|Sextile)(?![a-z])/
const ORB = /Orb:\s*(\d+)°(\d+)'/
const TRN =
  /^([A-Za-z]+) \(transit\) in [A-Za-z]+ (Conjunction|Opposition|Trine|Square|Sextile) natal ([A-Za-z]+) in /
const POS = /^([A-Za-z]+) in ([A-Za-z]+) (\d+)°(?:\d+')?(?:, House (\d+))?( R)?$/
// 일·월식 한 줄 = 한 사건: '일식 2027-02-06 annular Aquarius 17° (House 5): square Pluto 1.45°; …'
// 접촉이 없으면 ': none'. 식점 하우스는 선택 — placeUnreliable(출생시각·출생지 미상)이면
// formatAstroSelf 가 하우스를 적지 않는다. 하우스 없이 온 줄도 태그만 빼고 싣는다(재감사 AC-2·CNS-2).
const ECL =
  /^(일식|월식) (\d{4}-\d{2}-\d{2}) ([a-z]+) ([A-Za-z]+) (\d+)°(?: \(House (\d+)\))?: (.+)$/
const ECL_CONTACT = /^([a-z]+) (.+) ([\d.]+)°$/
// 종류 — 엔진 Eclipse.kind 그대로(EN) / 국문 관용 이름(KO).
const ECL_KIND_KO: Record<string, string> = {
  'solar|total': '개기일식',
  'solar|annular': '금환일식',
  'solar|partial': '부분일식',
  'solar|hybrid': '혼성일식',
  'lunar|total': '개기월식',
  'lunar|partial': '부분월식',
  'lunar|penumbral': '반영월식',
}
const SR_DATES = /in force since (\d{4}-\d{2}-\d{2}), next (\d{4}-\d{2}-\d{2})/

const TRANSIT_LIMIT = 3.0
const TRANSIT_TOP = 10

const pko = (p: string, l: SlimLocale) =>
  l === 'ko' ? (PLANET_KO[p] ?? p) : p === 'Ascendant' ? 'ASC' : p
const sko = (s: string, l: SlimLocale) => (l === 'ko' ? (SIGN_KO[s] ?? s) : s)
const sym = (a: string, l: SlimLocale) => (l === 'ko' ? ASP_SYM : ASP_EN)[a.toLowerCase()] ?? a

/**
 * 같은 표기를 쓰는 다른 타이밍 줄(counselorTiming — 트랜짓·ZR)용 라벨 — 점(행성·앵글·추가점,
 * 짧은 이름: Node / Fortune / ASC), 사인, 관계([square] / [긴장]).
 */
export const timingLabels = { point: pko, sign: sko, aspect: sym } as const

function orbDeg(line: string): number | null {
  const m = ORB.exec(line)
  return m ? Number(m[1]) + Number(m[2]) / 60 : null
}
function orbStr(line: string): string {
  const d = orbDeg(line)
  return d === null ? '' : `${d.toFixed(1)}°`
}
const isHeader = (s: string) => /^\[.*\]$/.test(s)

export function slimAstroSelf(
  block: string,
  // year 는 예전 MM-DD 규칙용 — 이제 날짜는 늘 YYYY-MM-DD 라 읽지 않는다(호출부 호환).
  opts: { locale: SlimLocale; year?: number }
): string {
  const { locale: l } = opts
  const lines = block.split('\n')
  const out: string[] = []
  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    if (!isHeader(line)) {
      i++
      continue
    }
    const header = line
    let j = i + 1
    const body: string[] = []
    while (j < lines.length && !isHeader(lines[j])) {
      body.push(lines[j])
      j++
    }
    const name = header.replace(/^\[|\]$/g, '')

    // ── Current transits ──────────────────────────────────────────────
    if (name.includes('Current transits')) {
      const kept = body
        .filter((b) => b.trim() && MAJOR.test(b))
        .map((b) => ({ o: orbDeg(b), m: TRN.exec(b), b }))
        .filter(
          (x): x is { o: number; m: RegExpExecArray; b: string } =>
            x.o !== null && x.o <= TRANSIT_LIMIT && !!x.m
        )
        .sort((a, b) => a.o - b.o)
        .slice(0, TRANSIT_TOP)
        .map(({ m, b }) => `  ${pko(m[1], l)}(t) ${sym(m[2], l)} ${pko(m[3], l)} ${orbStr(b)}`)
      // 머리말은 오브 구간 이름만 — '강한' 같은 판정어 없이(V1).
      if (kept.length) out.push(l === 'ko' ? '트랜짓 (오브≤3°):' : 'transits (orb≤3°):', ...kept)
      i = j
      continue
    }

    // ── Eclipses (next 12 months), one line per event ─────────────────
    if (name.includes('Upcoming Eclipses')) {
      const rows = body.map((b) => ECL.exec(b)).filter((m): m is RegExpExecArray => !!m)
      if (rows.length) {
        out.push(
          l === 'ko'
            ? '일·월식 (향후 12개월, 출생 접촉 ≤3°):'
            : 'eclipses (next 12 months, natal contacts ≤3°):'
        )
        for (const [, kindKo, date, kind, sign, deg, house, rest] of rows) {
          const type = kindKo === '일식' ? 'solar' : 'lunar'
          const kindL = l === 'ko' ? (ECL_KIND_KO[`${type}|${kind}`] ?? kindKo) : `${kind} ${type}`
          const contacts =
            rest === 'none'
              ? []
              : rest
                  .split('; ')
                  .map((c) => ECL_CONTACT.exec(c))
                  .filter((m): m is RegExpExecArray => !!m)
                  // '~점'(출생시각 미상, 출생일 중 변동)은 표지를 살려 이름만 로케일로.
                  .map(([, asp, tgt, orb]) => {
                    const v = tgt.startsWith('~')
                    return `${v ? '~' : ''}${pko(v ? tgt.slice(1) : tgt, l)} ${sym(asp, l)} ${orb}°`
                  })
          // (H{n}) 는 *일·월식이 떨어지는 본인 하우스* — 본명 행성 자체의 하우스와 다를 수 있어
          // 라벨로 구분. 하우스가 없으면(placeUnreliable) 태그 자체를 붙이지 않는다.
          const houseTag = house ? ` (${l === 'ko' ? `식점 H${house}` : `eclipse@H${house}`})` : ''
          out.push(
            `  ${date} ${kindL} ${sko(sign, l)} ${deg}°: ${contacts.length ? contacts.join(', ') : l === 'ko' ? '없음' : 'none'}${houseTag}`
          )
        }
      }
      i = j
      continue
    }

    // ── Solar Return → one line ───────────────────────────────────────
    if (name.includes('Solar Return')) {
      const parts: string[] = []
      const asc = body.find((b) => b.startsWith('Asc:'))?.match(/Asc:\s*([A-Za-z]+)/)
      if (asc) parts.push(`${pko('Ascendant', l)} ${sko(asc[1], l)}`)
      const sun = body.find((b) => b.startsWith('Sun '))
      const sm = sun && POS.exec(sun.replace(/(\d+)°\d+'/, '$1°'))
      if (sm && sm[4]) parts.push(`${pko('Sun', l)} H${sm[4]}`)
      const byHouse: Record<string, string[]> = {}
      for (const b of body) {
        const pm = b.match(/^([A-Za-z]+) in [A-Za-z]+ \d+°(?:\d+')?, House (\d+)/)
        if (pm) (byHouse[pm[2]] ||= []).push(pm[1])
      }
      let topH = '',
        topN = 0
      for (const [hh, ps] of Object.entries(byHouse))
        if (ps.length > topN) {
          topN = ps.length
          topH = hh
        }
      if (topN >= 3)
        parts.push(
          `${l === 'ko' ? '스텔리움' : 'stellium'} H${topH} (${byHouse[topH].map((p) => pko(p, l)).join('·')})`
        )
      const sat = body.find((b) => b.startsWith('Saturn '))
      const stm = sat && POS.exec(sat.replace(/(\d+)°\d+'/, '$1°'))
      if (stm && stm[4]) parts.push(`${pko('Saturn', l)} H${stm[4]}`)
      // SR 은 지금 적용 중인 회귀의 시작일과 다음 회귀일을 명시(B3) — 달력 연도가 아니라
      // 정확 순간 기준이라 생일 전엔 작년 SR 이 적용 중이다.
      // 라벨에 "H#=SR차트 하우스" 명시 — natal H1 vs SR H6 같은 동일 행성
      // 다른 H 번호 (SR 차트가 별개라) 가 LLM 한테 모순처럼 보이는 위험 방지.
      // 출생지 미상(시각은 앎)이면 차트 부분은 비고 날짜만 싣는다 — SR 순간은 장소와 무관.
      // 지금 적용 중인 차트를 먼저, 다음 회귀 날짜는 끝에(L3) — 예전엔 'next 12-31' 뒤에 차트가
      // 와서 모델이 그 차트를 다음 회귀로 읽었다.
      const dates = SR_DATES.exec(name)
      if (dates) {
        const head =
          l === 'ko'
            ? `태양회귀 ${dates[1]} (적용 중${parts.length ? '; H#=회귀차트 하우스' : ''})`
            : `solar return ${dates[1]} (in force${parts.length ? '; H#=SR-chart house' : ''})`
        const tail = l === 'ko' ? ` · 다음 회귀 ${dates[2]}` : ` · next return ${dates[2]}`
        out.push(`${head}${parts.length ? `: ${parts.join(', ')}` : ''}${tail}`)
      }
      i = j
      continue
    }

    // ── Secondary Progression → one line ──────────────────────────────
    if (name.includes('Secondary Progression')) {
      const parts: string[] = []
      const pName = (p: string) => (l === 'ko' ? (p === 'Sun' ? '진행 태양' : '진행 달') : `P-${p}`)
      for (const b of body) {
        const m = b.match(/^Progressed (Sun|Moon):\s*([A-Za-z]+)\s*(\d+)/)
        if (m) {
          parts.push(`${pName(m[1])} ${sko(m[2], l)} ${m[3]}°`)
          continue
        }
        // 출생시각 미상 — 출생일 00:00~23:59 로 진행한 범위('~' = 출생일 중 변동). 같은 사인이면
        // 사인은 한 번만(전갈 3°–15°), 넘어가면 둘 다(전갈 27°–사수 9°).
        const r = b.match(
          /^Progressed (Sun|Moon) range:\s*([A-Za-z]+) (\d+)°\d+' – ([A-Za-z]+) (\d+)°\d+'$/
        )
        if (r) {
          const end = r[4] === r[2] ? `${r[5]}°` : `${sko(r[4], l)} ${r[5]}°`
          parts.push(`${pName(r[1])}~ ${sko(r[2], l)} ${r[3]}°–${end}`)
        }
      }
      if (parts.length) out.push(`${l === 'ko' ? '2차진행' : 'progression'}: ${parts.join(' / ')}`)
      i = j
      continue
    }

    // everything else (positions, natal aspects, fixed stars, profection…) dropped
    i = j
  }

  return (
    out
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/\s+$/, '') + '\n'
  )
}

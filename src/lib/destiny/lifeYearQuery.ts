/**
 * 질문 속 해·나이·나이대 → 그해 달마다(YEAR DETAIL)를 붙일 해(순수·결정론, 시계 없음).
 *
 * 상담 데이터의 ## MONTHS AHEAD 는 오늘부터 12개월만 달마다 한 줄씩 싣는다. 질문이 그 밖의 해를
 * 짚으면('2031', 'at 45', 'in my 40s', '40대', '45살', '2031년') 그해의 달 12줄을 이번 턴 데이터에
 * 붙인다. 여기서는 글에서 해 후보만 뽑는다 — 12개월 창에 이미 든 해를 거르는 건 호출자
 * (yearCoveredByMonthsAhead)가 한다. '언제 결혼해요?'처럼 해를 짚지 않는 질문은 아무것도 내지 않는다
 * (평생 지도의 해마다 표가 답한다).
 *
 * 나이는 만 나이 — 그 나이가 되는 해 = 출생 연도 + 나이. 나이대는 그 10년의 해들(지금 그 나이대면
 * 올해부터), early/mid/late · 초반/중반/후반은 그 셋째 몫.
 */

/** 한 질문에서 뽑은 후보 해(글에 나온 순서, 중복 없음). */
export function mentionedYears(text: string, birthYear: number, currentYear: number): number[] {
  if (!text || !Number.isFinite(birthYear)) return []
  const hits: Array<{ at: number; years: number[] }> = []
  const inLife = (y: number) => y >= birthYear && y <= birthYear + 100
  const ageYear = (age: number) => (age >= 0 && age <= 100 ? birthYear + age : NaN)

  // 1) 네 자리 해 — 1900~2199, 앞뒤에 숫자가 없을 때만('2031', '2031년', "in '31" 은 안 봄).
  //    돈·수량('$2000', '2000 dollars', '2000원', '2000명')은 해가 아니다.
  for (const m of text.matchAll(
    /(?<![\d$€£₩.,])((?:19|20|21)\d{2})(?![\d,.]\d|\d|\s*(?:%|원|만|명|개|won|dollars?|bucks|usd|krw|people|words|calories|km|miles?)(?![a-z]))/gi
  )) {
    const y = Number(m[1])
    if (inLife(y)) hits.push({ at: m.index ?? 0, years: [y] })
  }

  // 2) 나이 — 'at 45', 'age 45', 'aged 45', 'turn(ing) 45', "when I'm 45", '45 years old'.
  //    시각('at 5 pm', 'at 5:30')은 나이가 아니다. 맨 'at N' 은 N 이 13 이상일 때만 나이로 본다 —
  //    'meeting at 3' 처럼 시각을 단위 없이 쓴 말이 세 살 해의 달 표를 끌어오지 않게.
  const notClock = (rest: string) => !/^\s*(?:[ap]\.?m\b|o'?clock|:\d)/i.test(rest)
  const ageRes: Array<{ re: RegExp; min: number }> = [
    { re: /\bat\s+(\d{1,3})\b/gi, min: 13 },
    { re: /\b(?:age|aged|turn|turns|turning)\s+(\d{1,3})\b/gi, min: 0 },
    { re: /\bwhen\s+i(?:'m|’m|\s+am|\s+was|\s+turn)\s+(\d{1,3})\b/gi, min: 0 },
    { re: /\b(\d{1,3})\s*(?:years?\s+old|yrs?\s+old|y\/o)\b/gi, min: 0 },
  ]
  for (const { re, min } of ageRes)
    for (const m of text.matchAll(re)) {
      const after = text.slice((m.index ?? 0) + m[0].length)
      if (!notClock(after) || Number(m[1]) < min) continue
      const y = ageYear(Number(m[1]))
      if (inLife(y)) hits.push({ at: m.index ?? 0, years: [y] })
    }
  // KO 나이 — '45살', '45세', '만 45세'(세기·세대는 아님).
  for (const m of text.matchAll(/(?<!\d)(\d{1,3})\s*(?:살|세)(?![기대])/g)) {
    const y = ageYear(Number(m[1]))
    if (inLife(y)) hits.push({ at: m.index ?? 0, years: [y] })
  }

  // 3) 나이대 — 'my 40s', "my 40's", 'my forties', 'my late 30s' / '40대', '사십대', '40대 후반'.
  const decadeYears = (decade: number, part?: string): number[] => {
    let lo = decade
    let hi = decade + 9
    const p = (part ?? '').toLowerCase()
    if (p === 'early' || p === '초반') hi = decade + 3
    else if (p === 'mid' || p === '중반') {
      lo = decade + 3
      hi = decade + 6
    } else if (p === 'late' || p === '후반') lo = decade + 6
    const all: number[] = []
    for (let a = lo; a <= hi; a++) {
      const y = ageYear(a)
      if (inLife(y)) all.push(y)
    }
    // 지금 그 나이대(또는 앞으로)면 올해부터, 통째로 지났으면 처음부터.
    const fromNow = all.filter((y) => y >= currentYear)
    return fromNow.length ? fromNow : all
  }
  const WORD_DECADE: Record<string, number> = {
    twenties: 20,
    thirties: 30,
    forties: 40,
    fifties: 50,
    sixties: 60,
    seventies: 70,
    eighties: 80,
    nineties: 90,
  }
  for (const m of text.matchAll(
    /\bmy\s+(?:(early|mid|late)[\s-]+)?(?:([1-9]0)['’]?s\b|(twenties|thirties|forties|fifties|sixties|seventies|eighties|nineties)\b)/gi
  )) {
    const decade = m[2] ? Number(m[2]) : WORD_DECADE[(m[3] ?? '').toLowerCase()]
    if (decade) hits.push({ at: m.index ?? 0, years: decadeYears(decade, m[1]) })
  }
  const KO_TENS: Record<string, number> = {
    이십: 20,
    삼십: 30,
    사십: 40,
    오십: 50,
    육십: 60,
    칠십: 70,
    팔십: 80,
    구십: 90,
  }
  for (const m of text.matchAll(
    /(?<!\d)([1-9]0|이십|삼십|사십|오십|육십|칠십|팔십|구십)\s*대(?:\s*(초반|중반|후반))?/g
  )) {
    const decade = /\d/.test(m[1]) ? Number(m[1]) : KO_TENS[m[1]]
    if (decade) hits.push({ at: m.index ?? 0, years: decadeYears(decade, m[2]) })
  }

  hits.sort((a, b) => a.at - b.at)
  const seen = new Set<number>()
  const out: number[] = []
  for (const h of hits)
    for (const y of h.years)
      if (!seen.has(y)) {
        seen.add(y)
        out.push(y)
      }
  return out
}

/**
 * 그해 달마다를 붙일 해 — 이번 질문이 짚은 해가 있으면 그것, 없으면 바로 앞 사용자 턴의 것
 * ('그럼 그해 여름은?' 같은 이어 묻기). 12개월 창에 이미 든 해(isCovered)는 건너뛰고, 많아야
 * max 개 — 나이대('my 40s')는 그 나이대의 첫 두 해(지금 그 나이대면 올해부터)가 된다.
 */
export function pickDetailYears(
  texts: readonly string[],
  opts: {
    birthYear: number
    currentYear: number
    isCovered: (year: number) => boolean
    max?: number
  }
): number[] {
  const max = opts.max ?? 2
  for (const t of texts) {
    const named = mentionedYears(t, opts.birthYear, opts.currentYear)
    // 이번 질문이 해를 짚었으면(창 안의 해뿐이어도) 그 질문으로 끝 — 앞 턴의 해를 끌어오지 않는다.
    if (named.length) return named.filter((y) => !opts.isCovered(y)).slice(0, max)
  }
  return []
}

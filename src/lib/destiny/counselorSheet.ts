/**
 * 한 사람 상담의 사실지 — 모델이 읽는 짧은 자료 하나(COUNSELOR_FORM=sheet).
 *
 * 규칙과 표를 길게 주면 답이 굳고 서로 닮았다. 그래서 정확히 계산된 사실만 쉬운 말로 짧게 적고, 그것이 이 사람에게
 * 무슨 뜻인지는 모델이 읽는다. 글자 · 날짜 · 무엇이 돕고 무엇이 부담인지 · 어느 달이 좋고 힘든지는 모두 코드가 정한다.
 *
 * 두 부분 — birth(태어난 글자와 별자리, 10년, 해)는 오래, today(오늘, 달, 느린 행성, 고른 때, 명절)는 하루
 * 저장한다. 순서는 늘 같고, 질문 · 이름 · 분에 따라 달라지는 것은 싣지 않는다(제공자 캐시). 줄은 sheetRows, 낱말은
 * sheetWords 가 적는다.
 */
import {
  hiddenLettersLine,
  astroNatalLines,
  backwardLine,
  houseLines,
  houseTimeWords,
  loadSheetView,
  monthRow,
  pairWords,
  passageWords,
  periodAge,
  periodAges,
  periodRow,
  returnsLine,
  sajuNatalLines,
  SHEET_YEARS,
  sheetLine,
  sheetMonths,
  sheetPeriods,
  sheetYears,
  sheetYoung,
  slowPlanetLines,
  yearRow,
  type SheetOptions,
  type SheetPerson,
  type SheetSource,
  type SheetView,
} from '@/lib/destiny/sheetRows'
import {
  branchWords,
  bornWords,
  clockWords,
  dateWords,
  elementOf,
  elementOfKo,
  elementWords,
  everydayWords,
  groupOf,
  mainStem,
  pillarWords,
  spanWords,
  stemWords,
  upperFirst,
  wordOf,
  type SheetLang,
} from '@/lib/destiny/sheetWords'
import {
  addDaysYmd,
  civilBirthdayIn,
  dayInWords,
  lastAndNextCivilBirthday,
  weekdayOf,
  ymdInTz,
} from '@/lib/destiny/fullDate'
import type { LoveYearSign, RankedLoveYear } from '@/lib/destiny/loveYears'
import { natalBalanceStability, natalPillarStability } from '@/lib/destiny/natalStability'
import {
  GOOD_FROM,
  pickTimes,
  withoutSexFacts,
  type CountedMonth,
  type CountedYear,
  type PeriodCount,
  type Picks,
  type Place,
} from '@/lib/destiny/pickedTimes'
import { HOLIDAY_WORDS } from '@/lib/calendar-engine/plain/plainCalendar'
import { koreanFixedHolidays } from '@/lib/calendar-engine/plain/publicHolidays'
import { lunarToSolar } from '@/lib/saju/lunarDate'
import { josa } from '@/lib/utils/josa'
import { koreanSeollal, usHolidayName } from '@/lib/social/holidays'

export interface CounselorSheet {
  /** 태어난 글자와 별자리, 10년, 해 — sheetBirthStamp 가 같으면 그대로다. */
  birth: string
  /** 오늘과 그 뒤 — 하루 동안 같다. */
  today: string
  unavailable: SheetSource[]
  /** 표 하나가 빠진 글 — 저장소가 잠깐만 둔다(sheetStore). */
  partial?: boolean
}

const L = (lang: SheetLang, en: string, ko: string) => (lang === 'ko' ? ko : en)
const block = (title: string, lines: readonly string[]) =>
  lines.length ? [[title, ...lines].filter(Boolean).join('\n')] : []

/** 저장 키에 드는 값 — birth 부분에서 '지금'에 기대는 둘: 지금 도는 사주 해, 만 18세 미만인지. */
export function sheetBirthStamp(
  person: Pick<SheetPerson, 'birthDate' | 'timeZone'>,
  opts: Pick<SheetOptions, 'now' | 'viewerTimeZone'>
): string {
  const today = ymdInTz(opts.now, opts.viewerTimeZone ?? person.timeZone)
  const [first] = sheetYears(today, person.timeZone)
  return `${first.sajuYear}${sheetYoung(person, opts) ? 'y' : ''}`
}

// ─── 태어난 부분 ───────────────────────────────────────────────────────────────────────

/** 이름과 나이는 턴이 싣는다 — 여기는 태어난 날만. 두 사람 사실지도 쓴다. */
export function headLine(v: SheetView, lang: SheetLang): string {
  const { sex, birthDate, birthTime, birthTimeUnknown, birthCityUnknown } = v.person
  const who =
    sex === 'female'
      ? L(lang, 'Female', '여자')
      : sex === 'male'
        ? L(lang, 'Male', '남자')
        : L(lang, 'Sex not given', '성별 모름')
  const time = birthTimeUnknown ? L(lang, 'time unknown', '시간 모름') : clockWords(birthTime, lang)
  const city = birthCityUnknown ? L(lang, ', city unknown', ', 태어난 곳 모름') : ''
  const day = dayInWords(birthDate, lang, true)
  return L(lang, `${who}, born ${day}, ${time}${city}.`, `${who}, ${day} 출생, ${time}${city}.`)
}

/**
 * 태어난 시간이나 곳을 몰라 알 수 없는 것 — 그날 안에서 바뀌는 것은 시각과 함께, 바뀌지 않으면 바뀌지 않는다고.
 * 두 사람 사실지도 쓴다.
 */
export function missingTimeLines(v: SheetView, lang: SheetLang): string[] {
  const { birthTimeUnknown: noTime, birthCityUnknown: noCity } = v.person
  const { saju, sky } = v
  const hidden = [
    ...(saju && noTime ? [L(lang, 'the two letters of the hour', '시의 두 글자')] : []),
    ...(sky && (noTime || noCity)
      ? [L(lang, 'the rising sign, midheaven and houses', '상승점, 중천점, 하우스')]
      : []),
    ...(sky && noTime ? [L(lang, "the Moon's exact place", '달의 정확한 자리')] : []),
  ]
  if (!hidden.length) return []
  const out = [`${upperFirst(hidden.join(', '))}.`]
  if (!noTime) return out

  if (saju)
    out.push(
      ...sheetLine('hour letters', () => dayEndLines(v, lang)),
      ...sheetLine('hour helps', () => hourHelpsLine(v, lang))
    )
  if (sky && !sky.natal.signChanges)
    out.push(
      L(
        lang,
        'Every sign above, the Moon too, is the same at any hour of that day.',
        '위의 별자리는 달까지 모두 그날 어느 시각에 태어났어도 같아요.'
      )
    )
  const moves = [
    ...(saju && v.person.sex
      ? [L(lang, 'a ten-year period by up to two months', '10년이 바뀌는 날은 두 달까지')]
      : []),
    ...(sky
      ? [L(lang, "a planet's date by days or a few weeks", '행성의 날짜는 며칠에서 몇 주')]
      : []),
  ]
  if (moves.length)
    out.push(
      L(
        lang,
        `"About" on a date: the hour can move ${moves.join(', ')}.`,
        `"대략"이 붙은 날은 시간에 따라 움직여요: ${moves.join(', ')}.`
      )
    )
  return out
}

/** 그날의 이른 끝과 늦은 끝에 태어났으면 글자가 달라지는가. */
function dayEndLines(v: SheetView, lang: SheetLang): string[] {
  const { birthDate, timeZone, longitude, sex } = v.person
  const { pillars } = natalPillarStability({
    birthDate,
    timeZone,
    longitude,
    gender: sex ?? 'male',
  })
  if (!pillars.length)
    return [
      L(
        lang,
        'The letters of the year, month and day are the same at any hour of that day.',
        '연, 월, 일의 글자는 그날 어느 시각에 태어났어도 같아요.'
      ),
    ]
  const pair = (gz: string) => pairWords(gz[0], gz[1], lang)
  return pillars.map((p) => {
    const born = bornWords(p.switchHm, p.altBefore, lang)
    const when = L(lang, `Born ${born}`, `${born} 태어났으면`)
    const name = pillarWords(p.pillar, lang)
    const what = L(
      lang,
      `the letters of the ${name.toLowerCase()} are ${pair(p.alt)}, not ${pair(p.noon)}`,
      `${name}의 글자는 ${pair(p.noon)} 대신 ${pair(p.alt)}`
    )
    // 10년은 월의 글자에서 센다.
    if (p.pillar === 'month' && sex)
      return `${when}${L(lang, ', ', ' ')}${what}. ${L(lang, 'The ten-year periods then have other letters and dates too.', '그러면 10년의 글자와 날짜도 달라져요.')}`
    if (p.pillar !== 'day') return `${when}${L(lang, ', ', ' ')}${what}.`
    const self = stemWords(p.alt[0], lang)
    return `${when}${L(lang, ', ', ' ')}${what}. ${L(
      lang,
      `The self is then ${self}, and what every letter here is for this person changes.`,
      `그러면 본인이 ${josa(self, '이/가')} 되어, 여기 모든 글자가 이 사람에게 뜻하는 것이 달라져요.`
    )}`
  })
}
function hourHelpsLine(v: SheetView, lang: SheetLang): string {
  if (!v.saju?.facts.yongsin?.primaryYongsin) return ''
  const { birthDate, timeZone, longitude, sex } = v.person
  const { stable, elements } = natalBalanceStability({
    birthDate,
    timeZone,
    longitude,
    gender: sex ?? 'male',
  })
  const names = [...new Set(elements)].map((e) => elementWords(elementOfKo(e), lang))
  if (stable)
    return L(
      lang,
      `What helps most is ${names[0]} at any hour.`,
      `가장 도움이 되는 것은 어느 시각이어도 ${names[0]}.`
    )
  if (!v.saju.natal.roles)
    return L(
      lang,
      'What helps most cannot be told without the birth time: it could be any of the five.',
      '가장 도움이 되는 것은 태어난 시간 없이는 알 수 없어요. 다섯 가지 모두 될 수 있어요.'
    )
  const others = names.slice(1)
  return L(
    lang,
    `What helps most is counted without the hour: ${names[0]}. With some hours it would be ${others.join(' or ')}.`,
    `가장 도움이 되는 것은 시간 없이 셌어요: ${names[0]}. 시각에 따라서는 ${others.join(' 또는 ')}일 수 있어요.`
  )
}

function periodLines(v: SheetView, lang: SheetLang): string[] {
  if (!v.person.sex)
    return [
      L(
        lang,
        'Not counted: they run in opposite directions for a woman and a man, and the sex was not given.',
        '계산하지 않음: 여자와 남자가 반대 방향으로 도는데 성별을 몰라요.'
      ),
    ]
  const cycles = v.map?.cycles ?? []
  const all = cycles
    .filter((c) => c.startAge < 90)
    .map((c) => {
      const pair = `${stemWords(c.stem, lang)}${lang === 'ko' ? '+' : ' over '}${branchWords(c.branch, lang)}`
      return L(
        lang,
        `${periodAge(v, c)} (${c.from.slice(0, 4)}) ${pair}`,
        `${periodAge(v, c)}세(${c.from.slice(0, 4)}년) ${pair}`
      )
    })
  return [
    ...sheetPeriods(v).flatMap((c) => sheetLine('period', () => periodRow(v, c, lang))),
    // 사주만 볼 때는 이야기할 별자리가 없으니 10년 전부를 글자로.
    ...(v.sky
      ? []
      : sheetLine('all periods', () =>
          all.length
            ? `${L(lang, 'All of them (starting age and year): ', '전부(시작하는 나이와 해): ')}${all.join(', ')}`
            : ''
        )),
  ]
}

function birthPart(v: SheetView, lang: SheetLang): string {
  const { saju, sky } = v
  const only = (one: unknown, other: unknown) => !!one && !other
  const years = saju ? sheetYears(v.today, v.person.timeZone).slice(0, SHEET_YEARS) : []
  return [
    headLine(v, lang),
    ...block(L(lang, '[SAJU]', '[사주]'), [
      ...sajuNatalLines(v, lang),
      ...(only(saju, sky) ? sheetLine('hidden letters', () => hiddenLettersLine(v, lang)) : []),
    ]),
    ...block(L(lang, '[WESTERN ASTROLOGY]', '[서양 점성술]'), [
      // 두 가지를 함께 볼 때는 가장 가까운 여섯이면 된다.
      ...astroNatalLines(v, lang, { max: saju ? 6 : 8 }),
      ...(only(sky, saju) ? houseLines(v, lang) : []),
    ]),
    ...block(L(lang, '[NOT KNOWN]', '[모르는 것]'), missingTimeLines(v, lang)),
    ...(saju
      ? [
          ...block(L(lang, '[TEN-YEAR PERIODS]', '[10년 단위]'), periodLines(v, lang)),
          ...block(
            L(
              lang,
              '[YEARS] (a saju year starts in early February)',
              '[해] (사주의 해는 2월 초에 바뀌어요)'
            ),
            years.flatMap((w) => sheetLine('year', () => yearRow(v, w, lang)))
          ),
        ]
      : []),
  ].join('\n\n')
}

// ─── 오늘에 기대는 부분 ─────────────────────────────────────────────────────────────────

function todayLine(v: SheetView, lang: SheetLang): string {
  const { last, next } = lastAndNextCivilBirthday(v.person.birthDate, v.today)
  const turns = Number(next.slice(0, 4)) - Number(v.person.birthDate.slice(0, 4))
  const birthday = last === v.today ? L(lang, ', their birthday', ', 생일') : ''
  return L(
    lang,
    `Today is ${dayInWords(v.today, lang, true)}${birthday}. Next birthday: ${dayInWords(next, lang, true)}, turning ${turns}.`,
    `오늘은 ${dayInWords(v.today, lang, true)}${birthday}. 다음 생일은 ${dayInWords(next, lang, true)}, 만 ${turns}세가 돼요.`
  )
}

/** 하루를 더하거나 뺀 해와 달 — 창은 늘 오늘에서 센다. */
const SKY_BACK_DAYS = 180
const SKY_AHEAD_DAYS = 730
const JUPITER_BACK_DAYS = 30
function skyLines(v: SheetView, lang: SheetLang): string[] {
  if (!v.sky) return []
  const from = addDaysYmd(v.today, -SKY_BACK_DAYS)
  const through = addDaysYmd(v.today, SKY_AHEAD_DAYS)
  const ahead = { from: v.today, through }
  const year = { from: v.today, through: addDaysYmd(v.today, 365) }
  const known = !v.sky.natal.placeUnreliable
  const joined = (bodies: readonly string[], range: typeof ahead, sep: string) =>
    bodies
      .map((b) => passageWords(v, b, range, lang))
      .filter(Boolean)
      .join(sep)
  return [
    ...slowPlanetLines(
      v,
      { from, through, jupiterFrom: addDaysYmd(v.today, -JUPITER_BACK_DAYS) },
      lang,
      // 60도는 가장 약하다 — 점성술만 볼 때만 싣는다.
      (h) => !v.saju || h.aspect !== 'sextile'
    ),
    ...sheetLine('returns', () => returnsLine(v, { from, through }, lang)),
    ...sheetLine('passages', () => joined(['Jupiter', 'Saturn'], ahead, L(lang, '. ', ' / '))),
    // 점성술만 볼 때는 달 줄이 없으니 빠른 행성이 드는 하우스를 한 해 치.
    ...(v.saju || !known
      ? []
      : sheetLine('fast passages', () => joined(['Sun', 'Venus', 'Mars'], year, '\n'))),
    ...sheetLine('backward', () => backwardLine(year, v.person.timeZone, lang)),
  ]
}

// ─── 고른 때 ───────────────────────────────────────────────────────────────────────────

const PLACE = {
  home: { en: 'at home', ko: '집' },
  work: { en: 'at work', ko: '일터' },
  people: { en: 'with those closest', ko: '가까운 사람' },
  you: { en: 'with the self', ko: '본인' },
} as const
const LOVE_REASON: Readonly<Record<LoveYearSign, { en: string; ko: string }>> = {
  partner: { en: "a partner's letter", ko: '짝의 글자' },
  tie: { en: "a join with the partner's place", ko: '배우자 자리와 합' },
  shake: { en: "a clash with the partner's place", ko: '배우자 자리와 충' },
  charm: { en: 'peach blossom: being noticed', ko: '도화: 눈에 띔' },
  jupiter7: { en: 'Jupiter in house 7', ko: '목성 7하우스' },
  saturn7: { en: 'Saturn in house 7', ko: '토성 7하우스' },
  jupiter5: { en: 'Jupiter in house 5', ko: '목성 5하우스' },
}
/** 그 까닭의 말. when = 그해 내내가 아니면 있는 동안(sheetRows.houseTimeWords). */
export function loveReason(sign: LoveYearSign, lang: SheetLang, when = ''): string {
  const said = LOVE_REASON[sign][lang]
  if (!when) return said
  return lang === 'ko' ? said.replace(' ', ` ${when} `) : `${said} ${when}`
}

/**
 * 왜 이때인가 — 셈에서 그쪽으로 더해진 것만, 셋까지: 생활의 말, 어디서의 합이나 충, 그것도 없으면 작은 마찰.
 * school = 그때 아직 18세 미만(일터 대신 학교).
 */
function countReason(
  v: SheetView,
  c: PeriodCount,
  side: 1 | -1,
  of: 'money' | 'all',
  lang: SheetLang,
  school = false
): string[] {
  const day = v.saju!.natal.dayStem
  const chars = [c.stem, mainStem(c.branch)]
  const themes = c.gods.flatMap((g, i) => {
    const money = g.group === 'wealth' || g.group === 'output' ? 1 : g.group === 'self' ? -1 : 0
    const adds = g.point + (of === 'money' ? money : 0)
    return adds * side > 0 ? [everydayWords(groupOf(day, chars[i]), v.who, lang)] : []
  })
  const places = (of === 'money' ? ['work'] : ['work', 'people', 'home', 'you']) as Place[]
  const said = (which: Place[], en: string, ko: string) =>
    which.map((p) => {
      const at = p === 'work' && school ? { en: 'at school', ko: '학교' } : PLACE[p]
      return L(lang, `${en} ${at.en}`, `${at.ko} ${ko}`)
    })
  const joins = places.filter((p) => c.joined.includes(p))
  const clashes = places.filter((p) => c.clashes[p])
  const light = places.filter((p) => c.light.includes(p))
  const met = side > 0 ? said(joins, 'a join', '합') : said(clashes, 'a clash', '충')
  const all = [...new Set(themes), ...met]
  return (all.length || side > 0 ? all : said(light, 'small friction', '작은 마찰')).slice(0, 3)
}

/** 10년은 이 나이에 시작하는 것까지만 고른다. */
const LAST_AGE = 80

/** year 를 주면 그 해 열두 달의 일과 돈, 사랑만 — 질문이 사실지에 없는 해를 물을 때(sheetExtras). */
export function pickLines(v: SheetView, lang: SheetLang, year?: number): string[] {
  if (!v.map) return []
  const known = v.person.sex ? v.map : withoutSexFacts(v.map)
  const picked = pickTimes(known, year ? `${year}-01-01` : v.today, v.person.timeZone)
  const span = year ? L(lang, `${year}`, `${year}년`) : L(lang, 'next 12 months', '앞으로 열두 달')
  const { love, money } = v.who.young ? { love: null, money: null } : picked
  const or = L(lang, ' and ', ', ')
  const [by, bm, bd] = v.person.birthDate.split('-').map(Number)
  const grown = civilBirthdayIn(by + 18, bm, bd)
  const paren = (xs: readonly string[]) =>
    xs.length ? `${L(lang, ' ', '')}(${xs.join(', ')})` : ''
  const month = (m: CountedMonth) => spanWords(m.from, m.through, lang)
  const letters = (c: PeriodCount) =>
    `${stemWords(c.stem, lang)}${lang === 'ko' ? '+' : ' over '}${branchWords(c.branch, lang)}`
  /** 문턱을 넘지 못한 때는 '그중'이라고만 말한다. */
  const side = <T extends { from: string; c: PeriodCount }>(
    picks: Picks<T>,
    dir: 1 | -1,
    of: 'money' | 'all',
    say: (t: T, why: string[]) => string
  ) => {
    if (!picks.picks.length) return []
    const word =
      dir > 0
        ? picks.clear
          ? L(lang, 'better', '좋은 때')
          : L(lang, 'none stands out, a little better', '뚜렷한 때는 없고 그중 나은 때')
        : picks.clear
          ? L(lang, 'harder', '힘든 때')
          : L(lang, 'none is really hard, a little harder', '크게 힘든 때는 없고 그중 힘든 때')
    const rows = picks.picks.map((t) => say(t, countReason(v, t.c, dir, of, lang, t.from < grown)))
    return [`${word} ${rows.join(or)}`]
  }
  const monthWhy = (m: CountedMonth, why: string[]) => `${month(m)}${paren(why)}`
  const yearWhy = (y: CountedYear, why: string[]) =>
    `${y.year}${L(lang, '', '년')}${paren([letters(y.c), ...why])}`
  const line = (label: string, parts: readonly string[]) =>
    parts.length ? `- ${label}: ${parts.join('; ')}` : ''
  /** 충은 까닭이 아니라 걸리는 점이다 — '좋은 때' 안에서는 그렇게 말한다. */
  const loveWhy = (signs: readonly LoveYearSign[], y?: { from: string; through: string }) => {
    const say = (s: LoveYearSign) => loveReason(s, lang, y ? houseTimeWords(v, s, y, lang) : '')
    const why = signs.filter((s) => s !== 'shake').slice(0, 3)
    const but = why.length && signs.includes('shake')
    return paren([
      ...why.map(say),
      ...(but ? [L(lang, "but a clash with the partner's place", '다만 배우자 자리와 충')] : []),
      ...(why.length ? [] : signs.map(say)),
    ])
  }
  // 지나간 10년은 고르지 않고, 해와 같은 문턱을 넘은 것만 '가장'이라고 말한다.
  const tens = picked.cycles.filter(
    (c) => c.through >= v.today && c.startAge <= LAST_AGE && (!v.who.young || c.startAge >= 18)
  )
  const cycle = (word: string, dir: 1 | -1) => {
    const top = Math.max(...tens.map((c) => dir * c.c.all))
    const cs = tens.filter((c) => dir * c.c.all === top)
    if (top < GOOD_FROM || cs.length > 2) return []
    const say = (c: (typeof tens)[number]) =>
      `${periodAges(v, c, lang)}${paren(countReason(v, c.c, dir, 'all', lang, c.from < grown))}`
    return [`${word} ${cs.map(say).join(or)}`]
  }

  const months = [
    ...sheetLine('picks money', () =>
      money
        ? line(`${L(lang, 'Work and pay', '일과 돈')}, ${span}`, [
            ...side(money.good, 1, 'money', monthWhy),
            ...side(money.hard, -1, 'money', monthWhy),
          ])
        : ''
    ),
    ...sheetLine('picks love', () => {
      if (!love || !v.saju) return ''
      const good = love.months.picks.map((m) => `${month(m)}${loveWhy(m.c.love)}`)
      const careful = love.goEasy
      return line(`${L(lang, 'Love', '사랑')}, ${span}`, [
        good.length
          ? `${L(lang, 'better', '좋은 때')} ${good.join(or)}`
          : L(lang, 'no month stands out', '뚜렷한 달은 없음'),
        ...(careful
          ? [`${L(lang, 'go easy', '서두르지 않을 때')} ${month(careful)}${loveWhy(['shake'])}`]
          : []),
      ])
    }),
  ]
  if (year) return months
  return [
    ...months,
    ...sheetLine('picks love years', () => {
      // 까닭이 같은 해는 한데 묶는다 — '2028, 2029, 2030 (Saturn in house 7)'.
      const rows = (xs: readonly RankedLoveYear[]) => {
        const by = new Map<string, string[]>()
        for (const { year: y, signs } of xs) {
          const why = loveWhy(signs, y)
          by.set(why, [...(by.get(why) ?? []), `${y.year}${L(lang, '', '년')}`])
        }
        return [...by].map(([why, ys]) => `${ys.join(', ')}${why}`).join(or)
      }
      if (!love?.strongest.length || !love.span) return ''
      const { from, to } = love.span
      return line(L(lang, `Love, years ${from} to ${to}`, `사랑, ${from}~${to}년`), [
        `${L(lang, 'strongest', '가장 뚜렷한 해')} ${rows(love.strongest)}`,
        ...(love.sooner.picks.length
          ? [`${L(lang, 'sooner', '더 가까운 해')} ${rows(love.sooner.picks)}`]
          : []),
      ])
    }),
    ...sheetLine('picks years', () =>
      picked.yearSpan
        ? line(
            L(
              lang,
              `All of life, years ${picked.yearSpan.from} to ${picked.yearSpan.to}`,
              `삶 전체, ${picked.yearSpan.from}~${picked.yearSpan.to}년`
            ),
            [
              ...side(picked.goodYears, 1, 'all', yearWhy),
              ...side(picked.hardYears, -1, 'all', yearWhy),
            ]
          )
        : ''
    ),
    ...sheetLine('picks periods', () => {
      // 고를 것이 하나뿐이면(여든 무렵) 비교할 것이 없다.
      if (tens.length < 2) return ''
      const said = [
        ...cycle(L(lang, 'best', '가장 좋은 때'), 1),
        ...cycle(L(lang, 'hardest', '가장 힘든 때'), -1),
      ]
      return line(
        v.who.young
          ? L(lang, 'Ten-year periods from 18 to about 80', '10년씩, 18세부터 80세쯤까지')
          : L(lang, 'Ten-year periods from now to about 80', '10년씩, 지금부터 80세쯤까지'),
        said.length ? said : [L(lang, 'none stands out', '뚜렷한 때는 없음')]
      )
    }),
  ]
}

// ─── 명절 ───────────────────────────────────────────────────────────────────────────

const HOLIDAY_DAYS = 90
/** 앞으로 석 달의 명절 — 영어는 미국, 한국어는 한국(양력 고정 공휴일 · 설날 · 추석). 쉬는 날이라고는 적지 않는다. */
export function holidayLine(today: string, lang: SheetLang): string {
  const end = addDaysYmd(today, HOLIDAY_DAYS)
  const years = [Number(today.slice(0, 4)), Number(end.slice(0, 4))]
  const korean = new Map<string, string>()
  if (lang === 'ko')
    for (const y of new Set(years)) {
      for (const h of koreanFixedHolidays(y))
        korean.set(h.iso, wordOf(HOLIDAY_WORDS, h.key, 'holiday').full.ko)
      const seollal = koreanSeollal(y)
      if (seollal) korean.set(seollal, '설날')
      const feast = lunarToSolar(y, 8, 15)
      if (feast.ok) {
        const { year, month, day } = feast.solar
        korean.set(new Date(Date.UTC(year, month - 1, day)).toISOString().slice(0, 10), '추석')
      }
    }
  const rows: string[] = []
  for (let d = today; d <= end; d = addDaysYmd(d, 1)) {
    const name = lang === 'ko' ? korean.get(d) : usHolidayName(d)
    if (!name) continue
    const [date, wd] = [dateWords(d, lang, true), weekdayOf(d, lang)]
    rows.push(L(lang, `${name} ${wd} ${date}`, `${name} ${date}(${wd})`))
  }
  return rows.length
    ? `${L(lang, 'Dates people keep in the next three months: ', '앞으로 석 달의 명절과 공휴일: ')}${rows.join(', ')}`
    : ''
}

function todayPart(v: SheetView, lang: SheetLang): string {
  const { saju, sky } = v
  return [
    todayLine(v, lang),
    ...(saju
      ? block(
          L(
            lang,
            '[MONTHS] (the letters, what they do to the birth letters, daily life)',
            '[달] (글자, 태어난 글자와 만나는 일, 생활에서 무엇인지)'
          ),
          sheetMonths(v).flatMap((w) => sheetLine('month', () => monthRow(v, w, lang)))
        )
      : []),
    ...(sky
      ? block(
          L(
            lang,
            '[SLOW PLANETS] (the days they are exact on a birth planet)',
            '[느린 행성] (태어날 때의 행성에 정확히 닿는 날)'
          ),
          skyLines(v, lang)
        )
      : []),
    ...block(
      L(
        lang,
        '[OUR COUNT] (likelier times, not fixed events; the clearest first)',
        '[고른 때] (그러기 쉬운 때이지 정해진 일이 아님. 뚜렷한 것부터)'
      ),
      pickLines(v, lang)
    ),
    ...sheetLine('holidays', () => holidayLine(v.today, lang)),
  ].join('\n\n')
}

/** 이미 모은 재료로 — 두 언어를 함께 만들 때나 시험에서. */
export const writeCounselorSheet = (v: SheetView, lang: SheetLang): CounselorSheet => ({
  birth: birthPart(v, lang),
  today: todayPart(v, lang),
  unavailable: v.unavailable,
  ...(v.partial ? { partial: true } : {}),
})

/** 한 사람의 사실지. 제공자에 보내는 첫 블록은 birth + 빈 줄 + today. */
export async function buildCounselorSheet(
  person: SheetPerson,
  opts: Omit<SheetOptions, 'love'> & { lang: SheetLang }
): Promise<CounselorSheet> {
  return writeCounselorSheet(await loadSheetView(person, opts), opts.lang)
}

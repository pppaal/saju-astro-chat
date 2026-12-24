/** What kind of year it is, the years around it, and the year in five stretches. */
import { calculateSajuData } from '@/lib/saju/saju'
import { signIndex } from '../../facts/context'
import { addDays, dayGap } from '../../facts/dates'
import { HARD } from '../../facts/heavy'
import { yearLink } from '../../compose/reasons'
import { pickOf } from '../../compose/pick'
import { YEAR_KIND, YEAR_LOVE } from '../../text/year'
import { SIGN_IDS, type Bi, type Span } from '../../types'
import { b, BRANCH, ELEMENT, fill, josa, PLANET, SIGN, STEM, type ElementId } from '../../words'
import type { Desk } from './desk'
import { between, HOW_MEANS, HOW_WORDS } from './letters'
import { row, section, withArticle } from './pen'
import { partWords, type SlowMeeting } from './sky'
import { GROUP_MEANS, PART, ROLE_MEANS, STANDS_FOR } from './words'

const COLOUR: Readonly<Record<ElementId, string>> = {
  wood: '푸른',
  fire: '붉은',
  earth: '누런',
  metal: '흰',
  water: '검은',
}
/** "정미년(붉은 양의 해)": the Korean name of a year, without the Chinese letters. */
const koreanYear = (d: Desk): string => {
  const { stem, branch } = d.c.facts.year
  const name = `${STEM[stem].ko.charAt(0)}${BRANCH[branch].ko.charAt(0)}년`
  return `${name}(${COLOUR[d.elementOf.year]} ${d.animal(branch)}의 해)`
}

const WEIGHS = {
  helpful: b('the element you can use most', '가장 도움이 되는 원소'),
  favorable: b('a good second element', '두 번째로 좋은 원소'),
  demanding: b('an element that weighs on you', '부담이 되는 원소'),
  rival: b('an element that makes things heavier, not easier', '일을 더 무겁게 하는 원소'),
} as const
type Weight = keyof typeof WEIGHS

const weightOfElement = (d: Desk, e: ElementId): Weight | undefined =>
  (Object.keys(WEIGHS) as Weight[]).find((k) => d.roles[k] === e)

function easyOrHeavy(d: Desk): string {
  const { t, l } = d.pen
  const { helpful } = d.roles
  const both = [...new Set([d.elementOf.year, d.elementOf.animal])].sort(
    (a, z) =>
      Number(weightOfElement(d, z) === 'demanding') - Number(weightOfElement(d, a) === 'demanding')
  )
  return (
    l('Is it easy or heavy? ', '쉬운 해인가 무거운 해인가: ') +
    (helpful
      ? l(
          `The element that helps your chart most is ${ELEMENT[helpful].en}. In ${d.c.year}: `,
          `내 사주를 가장 돕는 원소는 ${ELEMENT[helpful].ko}. ${d.c.year}년에는: `
        )
      : '') +
    both
      .map((e) => {
        const how = weightOfElement(d, e)
        const means = how ? t(WEIGHS[how]) : l('neither help nor weight', '도움도 부담도 아님')
        return l(`${ELEMENT[e].en} is ${means}`, `${josa(ELEMENT[e].ko, '은')} ${means}`)
      })
      .join('; ')
  )
}

/** Four strongest slow meetings of the year, each planet and point once. */
function bigMeetings(d: Desk): string[] {
  const { sky, words, pen } = d
  const { l, short } = pen
  const seen = new Set<string>()
  const strongest = [...sky.slow].sort(
    (a, z) => z.weight - a.weight || a.date.localeCompare(z.date)
  )
  return strongest
    .filter((x) => {
      const key = x.body + x.target
      return !seen.has(key) && seen.add(key).size <= 4
    })
    .map((x) => {
      const same = (y: SlowMeeting) =>
        y.body === x.body && y.target === x.target && y.aspect === x.aspect
      const days = sky.slow.filter(same).map((y) => short(y.date))
      return l(
        `Big slow meeting: ${words.contact(x)}. Exact on ${days.join(', ')}${words.spread(x)}${words.before(x)}`,
        `큰 만남: ${words.contact(x)}. 정확한 날 ${days.join(', ')}${words.spread(x)}${words.before(x)}`
      )
    })
}

/** Where saju and the Western chart name the same part of life for this year. */
function bothSystems(d: Desk): Array<string | null> {
  const { c, letters, yearGroups, partnerYear, pen } = d
  const { t, l, range } = pen
  const { stem, branch } = c.facts.year
  const year = letters.touches(stem, branch)
  const touching = (area: string) => letters.lines(year.filter((x) => x.area === area))
  const carries = (group: string, words: Bi) =>
    yearGroups.includes(group as never) ? [t(words)] : []
  const west = (houses: readonly number[]) => [
    ...(['Jupiter', 'Saturn'] as const).flatMap((body) =>
      d
        .stays(body)
        .filter((s) => houses.includes(s.house))
        .map((s) =>
          l(
            `${PLANET[body].en} stands there ${range(s)}`,
            `${josa(PLANET[body].ko, '이')} 그 자리에 ${range(s)}`
          )
        )
    ),
    ...birthdayRule(d)
      .filter((s) => houses.includes(s.house))
      .map((s) => l(`birthday rule, ${ruleSpan(d, s)}`, `생일 규칙, ${ruleSpan(d, s)}`)),
  ]
  const y = String(c.year)
  const parts: Array<[Bi, string[], string[]]> = [
    [
      b('a partner', '짝'),
      [
        ...touching('day'),
        ...(partnerYear.upper || partnerYear.lower
          ? [
              l(
                `one letter of ${y} is your partner letter`,
                `${y}년 글자 하나가 배우자를 뜻하는 글자`
              ),
            ]
          : []),
      ],
      west([7]),
    ],
    [
      b('money', '돈'),
      carries('wealth', b(`${y} carries your money letter`, `${y}년에 돈을 뜻하는 글자가 있음`)),
      west([2, 8]),
    ],
    [
      b('work', '일'),
      [
        ...touching('month'),
        ...carries(
          'officer',
          b(`${y} carries your work-and-duty letter`, `${y}년에 일과 책임을 뜻하는 글자가 있음`)
        ),
      ],
      west([6, 10]),
    ],
    [b('home and family', '집과 가족'), touching('year'), west([4])],
    [
      b('learning, rest', '배움, 쉼'),
      carries(
        'resource',
        b(`${y} carries your learning-and-rest letter`, `${y}년에 배움과 쉼을 뜻하는 글자가 있음`)
      ),
      west([9, 12]),
    ],
  ]
  return parts.map(([name, saju, sky]) =>
    saju.length && sky.length
      ? l(
          `BOTH systems point at ${name.en} in ${y}. Saju: ${saju.join('; ')}. Western: ${sky.join('; ')}`,
          `두 점술이 같이 가리키는 곳: ${name.ko}. 사주: ${saju.join('; ')}. 서양: ${sky.join('; ')}`
        )
      : null
  )
}

/** "One part of life per birthday", as far as it reaches into the year. */
export const birthdayRule = (d: Desk) =>
  d.timed ? (d.c.astro.profection ?? []).filter((s) => s.from <= d.c.span.to) : []

/** When a part of life of that rule counts. The day of the birthday itself is not in the sheet. */
export const ruleSpan = (d: Desk, s: Span): string =>
  s.to < d.c.span.to
    ? d.pen.l('until your birthday', '생일까지')
    : d.pen.l('from your birthday on', '생일부터')

export function yearPart(d: Desk): string[] {
  const { c, f, letters, pen, timed, stem, animal, partnerYear } = d
  const { t, l, day, short, range } = pen
  const facts = c.facts.year
  const y = String(c.year)
  const touches = letters.touches(facts.stem, facts.branch)
  const kind = YEAR_KIND[f.year.role]
  const love = YEAR_LOVE[yearLink(f)]?.[d.version]
  const moonYear = l(facts.lunarNewYearUs ?? '', facts.lunarNewYear ?? '')
  const notMoon = moonYear
    ? l(` or Lunar New Year (${short(moonYear)})`, `도 설날(${short(moonYear)})도`)
    : l('', '이')
  return section(l('What kind of year', '어떤 해인가'), [
    l(
      `Saju year: ${stem(facts.stem)} ${animal(facts.branch)} ("${ELEMENT[d.elementOf.year].en.replace(/^./, (x) => x.toUpperCase())} ${animal(facts.branch)}"). It starts ${day(facts.start.date)}, not on New Year's Day${notMoon}`,
      `사주의 해: ${koreanYear(d)}. ${day(facts.start.date)}(입춘)에 시작. 1월 1일${notMoon} 아님`
    ),
    l(
      `You were born on ${withArticle(stem(letters.dayStem))} day. For you ${stem(facts.stem)}, the upper letter of ${y}, stands for: ${t(ROLE_MEANS[letters.role(facts.stem)])}. The ${animal(facts.branch)} stands for: ${t(ROLE_MEANS[letters.lowerRole(facts.branch)])}`,
      `${stem(letters.dayStem)}의 날에 태어남. ${y}년의 윗글자 ${stem(facts.stem)}는 나에게 ${t(ROLE_MEANS[letters.role(facts.stem)])}. 아랫글자 ${josa(animal(facts.branch), '은')} ${t(ROLE_MEANS[letters.lowerRole(facts.branch)])}`
    ),
    l(
      'The year in one sentence, as our free page says it: ',
      '무료 페이지에 있는 올해의 한 문장: '
    ) +
      t(fill(kind[pickOf(f, 'yearKind', 2)], { year: b(y, y) })) +
      (love ? l(` For love: ${love.en}`, ` 사랑은: ${love.ko}`) : ''),
    partnerYear.upper || partnerYear.lower
      ? l(
          `In a ${c.sex === 'female' ? 'woman' : 'man'}'s chart ${partnerYear.upper ? stem(facts.stem) : `the ${animal(facts.branch)}`} is also the letter for a partner = the topic comes up this year`,
          `${y}년 글자 하나가 배우자를 뜻하는 글자 = 올해 그 얘기가 나옴`
        )
      : null,
    ...letters.lines(touches).map((x) => l(`${y} and your chart: ${x}`, `${y}년과 내 사주: ${x}`)),
    touches.length
      ? null
      : l(
          `${y} touches none of your letters directly = the months count more than the year`,
          `${y}년은 내 사주의 어느 글자에도 직접 닿지 않음 = 해보다 달이 중요함`
        ),
    easyOrHeavy(d),
    ...birthdayRule(d).map((s) =>
      l(
        `Western rule "one part of life per birthday": ${ruleSpan(d, s)} it is ${t(PART[s.house])}; its planet is ${t(PLANET[s.lord])}`,
        `서양 점성술의 "생일마다 한 자리" 규칙: ${ruleSpan(d, s)} ${t(PART[s.house])}; 담당 행성은 ${t(PLANET[s.lord])}`
      )
    ),
    ...(['Jupiter', 'Saturn'] as const).flatMap((body) =>
      d
        .stays(body)
        .map((s) =>
          l(
            `${PLANET[body].en} (${t(STANDS_FOR[body])}) is in ${partWords(s.house, pen)}, ${range(s)}`,
            `${PLANET[body].ko}(${t(STANDS_FOR[body])})이 ${partWords(s.house, pen)}에 있음, ${range(s)}`
          )
        )
    ),
    timed
      ? null
      : l(
          `${skyYear(d, 'Jupiter', c.year)}; ${skyYear(d, 'Saturn', c.year)}. Without a ${d.missing.en} we cannot say which part of life they stand in`,
          `${skyYear(d, 'Jupiter', c.year)}; ${skyYear(d, 'Saturn', c.year)}. ${josa(d.missing.ko, '을')} 몰라 어느 자리인지는 말할 수 없음`
        ),
    ...bigMeetings(d),
    ...bothSystems(d),
  ])
}

/** "Jupiter: Leo (until Jul 25), then Virgo (from Jul 26)", or the parts of the chart. */
function skyYear(d: Desk, body: 'Jupiter' | 'Saturn', year: number): string {
  const { pen, c, sky } = d
  const { t, l, short } = pen
  const [first, last] = [`${year}-01-01`, `${year}-12-31`]
  const part = (sign: number) =>
    c.asc === null
      ? t(SIGN[SIGN_IDS[sign]])
      : partWords(((sign - signIndex(c.asc) + 12) % 12) + 1, pen)
  const spans = sky.signs[body].filter((s) => s.from <= last && s.to >= first)
  const list = spans.map((s) => {
    const from = s.from > first ? l(`from ${short(s.from)}`, `${short(s.from)}부터`) : ''
    const to = s.to < last ? l(`until ${short(s.to)}`, `${short(s.to)}까지`) : ''
    const when = row([from, to], ' ')
    return part(s.sign) + (when && ` (${when})`)
  })
  return l(
    `${PLANET[body].en} in ${list.join(', then ')}`,
    `${josa(PLANET[body].ko, '은')} ${list.join(', 그다음 ')}`
  )
}

interface Decade {
  stem: string
  branch: string
  from: string
}

const DAY = 86_400_000
const YEAR_DAYS = 365.24219

/** The ten-year periods with their real first day, counted from the birth and not from whole ages. */
function decadesOf(d: Desk): Decade[] {
  const { c } = d
  const { birthDate, birthTime, birthTz, luckConvention, location } = c.facts.meta
  const { daeWoon } = calculateSajuData(
    birthDate,
    birthTime ?? '12:00',
    luckConvention,
    'solar',
    birthTz,
    undefined,
    location?.longitude,
    new Date(`${c.today}T12:00:00Z`),
    { timeUnknown: !birthTime }
  )
  // Without this date the first period would be guessed: then nothing is said about the ten years.
  const start = daeWoon.startAtMs
  if (typeof start !== 'number') return []
  return c.facts.luck.list.map(({ stem, branch }, k) => ({
    stem,
    branch,
    from: new Date(start + k * 10 * YEAR_DAYS * DAY).toISOString().slice(0, 10),
  }))
}

const NTH = 'first second third fourth fifth sixth seventh eighth ninth tenth'.split(' ')

function tenYears(d: Desk): string[] {
  const { c, letters, pen, stem, animal } = d
  const { t, l, about } = pen
  if (c.sex === 'other')
    return [
      l(
        'The ten-year periods depend on the sex in the old rule and are left out',
        '10년씩 나누는 옛 규칙은 성별에 따라 달라서 뺌'
      ),
    ]
  const all = decadesOf(d)
  const middle = `${c.year}-07-01`
  const at = all.findLastIndex((x) => x.from <= middle)
  const [before, now, next] = [all[at - 1], all[at], all[at + 1]]
  if (!now || !next) return []
  const { stem: yearStem, branch: yearBranch } = c.facts.year
  const nth = Math.min(10, Math.floor(dayGap(now.from, middle) / YEAR_DAYS) + 1)
  const own = new Set(letters.pillars.map((p) => p.branch))
  const trio = letters.trio(now.branch)
  const upper = between(now.stem, yearStem)
  const lower = between(now.branch, yearBranch)
  const inside = [
    upper &&
      l(
        `${stem(yearStem)} ${HOW_WORDS[upper].en} ${stem(now.stem)} = ${HOW_MEANS[upper].en}`,
        `${josa(stem(yearStem), '과')} ${stem(now.stem)}: ${HOW_WORDS[upper].ko} = ${HOW_MEANS[upper].ko}`
      ),
    now.branch === yearBranch
      ? l(
          `the ${animal(yearBranch)} comes twice, in the ten years and in the year = its topic is louder`,
          `10년과 해에 ${josa(animal(yearBranch), '이')} 두 번 = 그 주제가 더 뚜렷함`
        )
      : lower &&
        l(
          `${animal(yearBranch)} ${HOW_WORDS[lower].en} ${animal(now.branch)} = ${HOW_MEANS[lower].en}`,
          `${josa(animal(yearBranch), '과')} ${animal(now.branch)}: ${HOW_WORDS[lower].ko} = ${HOW_MEANS[lower].ko}`
        ),
  ].filter(Boolean)
  const touched = (x: Decade, max: number) =>
    letters
      .lines(letters.touches(x.stem, x.branch), max)
      .map((s) => `; ${s}`)
      .join('')
  const name = (x: Decade) => `${stem(x.stem)} ${animal(x.branch)}`
  const books = c.facts.luck.startsInYear?.startDate.slice(0, 4)
  return [
    before
      ? l(
          `Ten-year period before: ${name(before)}, ${about(before.from)} to ${about(now.from)} = ${letters.means(before.stem, before.branch)}`,
          `그 전의 10년: ${name(before)}, ${about(before.from)}~${about(now.from)} = ${letters.means(before.stem, before.branch)}`
        )
      : '',
    l(
      `Ten-year period now: ${name(now)}, ${about(now.from)} to ${about(next.from)}; ${c.year} is about its ${NTH[nth - 1]} year = ${letters.means(now.stem, now.branch)}`,
      `지금의 10년: ${name(now)}, ${about(now.from)}~${about(next.from)}; ${c.year}년은 그 ${nth}년째쯤 = ${letters.means(now.stem, now.branch)}`
    ) +
      touched(now, 4) +
      (trio && !own.has(now.branch) ? `; ${trio.text}` : ''),
    inside.length
      ? l(
          `${c.year} inside this period: ${inside.join('; ')}`,
          `이 10년 안에서 ${c.year}년: ${inside.join('; ')}`
        )
      : l(
          `${c.year} inside this period: the letters of the year and of the ten years do not touch each other`,
          `이 10년 안에서 ${c.year}년: 해의 글자와 10년의 글자는 서로 닿지 않음`
        ),
    l(
      `Ten-year period next: ${name(next)}, from ${about(next.from)}${books ? ` (books that count whole years of age let it start on your birthday in ${books})` : ''} = ${letters.means(next.stem, next.branch)}`,
      `다음 10년: ${name(next)}, ${about(next.from)}부터${books ? `(만 나이로 세는 책은 ${books}년 생일부터)` : ''} = ${letters.means(next.stem, next.branch)}`
    ) + touched(next, 3),
  ]
}

/** The two strongest slow meetings of a neighbouring year. */
function slowOfYear(d: Desk, year: number): string[] {
  const { sky, words } = d
  const { l } = d.pen
  const seen = new Set<string>()
  const all = sky.around.filter((x) => x.date.startsWith(`${year}-`))
  return all
    .filter((x) => HARD.has(x.aspect) || x.body === 'Jupiter')
    .sort((a, z) => z.weight - a.weight || a.date.localeCompare(z.date))
    .filter((x) => {
      const key = x.body + x.target
      return !seen.has(key) && seen.add(key).size <= 2
    })
    .sort((a, z) => a.date.localeCompare(z.date))
    .map((x) => {
      const dates = all.filter(
        (y) => y.body === x.body && y.target === x.target && y.aspect === x.aspect
      )
      const days = [...new Set(dates.map((y) => words.far(y.date)))]
      return `${words.contact(x)}, ${days.join(l(' and ', ', '))}`
    })
}

export function aroundPart(d: Desk): string[] {
  const { c, letters, pen, timed, stem, animal } = d
  const { t, l } = pen
  const { previous, next } = c.facts.year
  const year = (y: number, s: string, br: string): string[] => {
    const touched = letters.lines(letters.touches(s, br), 3)
    const trio = letters.trio(br)
    const strong = slowOfYear(d, y)
    const rule = ((c.facts.age.turns + y - c.year) % 12) + 1
    return [
      l(
        `${y}, the ${stem(s)} ${animal(br)} year (from early February ${y}) = ${letters.means(s, br)}`,
        `${y}년, ${stem(s)} ${animal(br)}의 해(${y}년 2월 초부터) = ${letters.means(s, br)}`
      ) +
        (touched.length
          ? `. ${touched.join('; ')}`
          : l('. It touches none of your letters directly', '. 내 글자에 직접 닿지 않음')) +
        (trio ? `; ${trio.text}` : ''),
      l(`${y} in the Western chart: `, `${y}년 서양 차트: `) +
        `${skyYear(d, 'Jupiter', y)}; ${skyYear(d, 'Saturn', y)}.` +
        (timed
          ? l(
              ` Birthday rule: from your birthday in ${y} it is ${t(PART[rule])}.`,
              ` 생일 규칙: ${y}년 생일부터 ${t(PART[rule])}.`
            )
          : '') +
        (strong.length
          ? l(' Strongest slow meetings: ', ' 가장 큰 만남: ') + strong.join('; ')
          : ''),
    ]
  }
  return section(l(`The years around ${c.year}`, `${c.year}년 앞뒤의 해`), [
    ...tenYears(d),
    ...year(c.year - 1, previous.stem, previous.branch),
    ...year(c.year + 1, next.stem, next.branch),
  ])
}

const SEASONS: ReadonlyArray<readonly [string, ElementId]> = [
  ['寅卯辰', 'wood'],
  ['巳午未', 'fire'],
  ['申酉戌', 'metal'],
  ['亥子丑', 'water'],
]
const seasonOf = (branch: string): ElementId =>
  SEASONS.find(([all]) => all.includes(branch))?.[1] ?? 'earth'

export function stretchPart(d: Desk): string[] {
  const { c, letters, pen, animal } = d
  const { t, l, range } = pen
  const stretches: Array<{ from: string; to: string; element: ElementId; animals: string[] }> = []
  for (const m of d.months) {
    const element = seasonOf(m.branch)
    const last = stretches[stretches.length - 1]
    if (last && last.element === element) {
      last.to = m.to
      last.animals.push(animal(m.branch))
    } else stretches.push({ from: m.from, to: m.to, element, animals: [animal(m.branch)] })
  }
  const { previous, start } = c.facts.year
  return section(l(`${c.year} in five stretches`, `${c.year}년의 다섯 구간`), [
    ...stretches.map((x) => {
      const how = weightOfElement(d, x.element)
      const weight =
        how === 'helpful'
          ? l('; the element that helps your chart most', '; 내 사주를 가장 돕는 원소')
          : how === 'demanding'
            ? l('; the element that weighs on you', '; 나에게 부담이 되는 원소')
            : ''
      const old =
        x.from < addDays(start.date, -2)
          ? l(
              `; saju still counts these weeks to ${c.year - 1}, the ${animal(previous.branch)} year`,
              `; 사주로는 아직 ${c.year - 1}년 ${animal(previous.branch)}의 해`
            )
          : ''
      const group = t(GROUP_MEANS[letters.groupOfElement(x.element)])
      return (
        l(
          `${range(x)}: ${x.animals.join(', ')} month${x.animals.length > 1 ? 's' : ''}, ${ELEMENT[x.element].en} = ${group}`,
          `${range(x)}: ${x.animals.join(', ')}의 달, ${ELEMENT[x.element].ko} = ${group}`
        ) +
        weight +
        old
      )
    }),
  ])
}

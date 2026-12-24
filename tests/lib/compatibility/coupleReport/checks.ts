/** What every finished report must keep to. Each check gives back what is wrong, best nothing. */
import { FIRST_HOUR, type Animal } from '@/lib/compatibility/coupleReport/facts/letters'
import type { PersonFacts } from '@/lib/compatibility/coupleReport/facts/person'
import {
  elementOfSign,
  SIGNS,
  type Planet,
  type Sign,
} from '@/lib/compatibility/coupleReport/facts/sky'
import type { Bi, CoupleReport, SharedDates, Who } from '@/lib/compatibility/coupleReport/types'
import type { Couple } from '@/lib/compatibility/coupleReport/write/couple'
import { allOf, bodyOf, sentences, words, type ReportText } from './texts'

/** No term of the trade, no he or she, no verdict, nothing a chart may not speak of. */
const NEVER_EN =
  /\b(clash|union|tension|synastry|trine|sextile|conjunction|retrograde|house|houses|ascendant|rising|midheaven|day master|branch|stem|yin|yang|soulmates?|destined|meant to be|karma|horoscope|zodiac|compatib\w*|score|he|she|him|her|his|hers|husband|wife|boyfriend|girlfriend|sex|sexy|body|skin|weight|death|die|dead|sick|doctor|pregnan\w*|children|kids|baby|break up|breakup|divorce|leave (him|her|them)|cheat\w*|affair|never works?|doom\w*|journey|unlock|embrace|navigate|tapestry|delve|testament|isn’t just|not just)\b|!|—|–|%/i
const NEVER_KO =
  /충돌|합충|상극|궁합 점수|(?<!일)일주(?!일)|일간|지지|천간|운명|천생연분|헤어지|이별|이혼|(?<!반)죽|성관계|몸무게|피부(?!터)|임신|자녀|아이들|바람피|그녀|남편|아내(?!\.)|남자친구|여자친구|!|—/
/** Not for friends, family or anybody under 18. */
const ROMANCE_EN =
  /\b(love you|in love|falling for|kiss\w*|romance|romantic|attraction|flirt\w*|valentine\w*|date night|crush|dating|anniversary|wedding|marry|married|engaged|honey|darling|partner in life|hold(ing)? hands|cuddl\w*|snuggl\w*|sexy|hot)\b/i
const ROMANCE_KO = /사랑|키스|데이트|연애|연인|부부|결혼|애인|발렌타인|밸런타인|설레|기념일/
const LEFTOVER = /undefined|\bnull\b|NaN|\[object| {2}|\.\.| ,| \.|the the|[.,?!]”[.,]/

const HOUR = 'one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|noon|midnight'
const CLOCK = new RegExp(
  `\\b\\d{1,2}(:\\d\\d)? ?(am|pm)\\b|\\b(at|by|before|after|until|around|past) (${HOUR})\\b(?! (percent|minutes?|days?|weeks?|of|more|messages?|other|others|people|friends|table|once))`,
  'i'
)
const JUST_NAMES: ReadonlySet<string> = new Set(['picture.names', 'messages.linkTitle'])
const OPENS_SENTENCE = /(?:^|[.?!][”’)]?\s+|[.?!:,]\s*“)$|^“$/
/** The best hours and the messages with which somebody asks a crush out. */
const MAY_NAME_AN_HOUR = /^(week\.clocks|notes|pulls\.note|messages|basis\.dayNote)/

const EXPLAINED = 'saju, Korean birthday reading'

export function faultsInWords(report: CoupleReport): string[] {
  const faults: string[] = []
  const quiet = report.kind === 'friends'
  /** Whoever typed no name is "the Mountain" or "the older one", and that counts as one word. */
  const called = new RegExp(report.people.map(({ label }) => label.en).join('|'), 'gi')
  const count = (sentence: string) => words(sentence.replace(called, 'Name'))
  /** The fold "Where this comes from" says for itself what saju is. */
  const saying = allOf(report).filter(
    ({ part, text }) => !part.startsWith('basis.') && /\bsaju\b/.test(text.en)
  )
  const saju = saying.filter(({ part }) => !part.endsWith('.how'))
  // Who opens a reason above that place reads it there, too.
  if (saying.length && !saying[0].text.en.includes(EXPLAINED)) faults.push('saju is not explained')
  const explained = saju.filter(({ text }) => text.en.includes(EXPLAINED))
  // Not everybody knows the word: said what it is once, where it comes first, never on the picture.
  if (saju[0] !== explained[0] || explained.length > 1) faults.push('saju is not explained first')
  if (saju.some(({ part }) => part.startsWith('picture.'))) faults.push('saju on the picture')
  for (const { part, text } of allOf(report)) {
    const bad = (what: string, words_: string) => faults.push(`${what} | ${part} | ${words_}`)
    const { en, ko } = text
    if (!en.trim() || !ko.trim()) bad('empty', `${en}/${ko}`)
    for (const each of [en, ko]) {
      if (LEFTOVER.test(each)) bad('leftover', each)
      const open = part.startsWith('messages.') ? each.replace(/\{[nm]\}/g, '') : each
      if (/[{}|]/.test(open)) bad('hole', each)
    }
    if (/[가-힣]/.test(en)) bad('Korean in English', en)
    if (!/[가-힣]/.test(ko) && !JUST_NAMES.has(part)) bad('no Korean', ko)
    const term = NEVER_EN.exec(en) ?? NEVER_KO.exec(ko)
    if (term && part !== 'basis.promise') bad(`word "${term[0]}"`, `${en} / ${ko}`)
    const romance = quiet && (ROMANCE_EN.exec(en) ?? ROMANCE_KO.exec(ko))
    if (romance) bad(`romance "${romance[0]}"`, `${en} / ${ko}`)
    for (const sentence of sentences(en)) if (count(sentence) > 24) bad('long', sentence)
    if (CLOCK.test(en) && !MAY_NAME_AN_HOUR.test(part)) bad('clock time', en)
  }
  if (count(report.lead.text.en) > 15) faults.push(`long headline | ${report.lead.text.en}`)
  if (count(report.picture.why.en) > 12) faults.push(`long picture | ${report.picture.why.en}`)
  if (report.ask && report.ask.en.length > 200) faults.push(`long question | ${report.ask.en}`)
  return faults
}

/** "The Mountain says" opens a sentence, "when the Mountain says" goes on with one. */
export function wrongCapitals({ people }: CoupleReport, texts: ReportText[]): string[] {
  const unnamed = people.filter(({ name }) => !name).map(({ label }) => label.en.slice(4))
  const called = new RegExp(`\\b([Tt])he (${unnamed.join('|')})\\b`, 'g')
  return texts
    .filter(({ part }) => !JUST_NAMES.has(part) && !/pairName$/.test(part))
    .flatMap(({ part, text: { en } }) =>
      [...en.matchAll(called)]
        .filter(
          ({ 1: letter, index }) => (letter === 'T') !== OPENS_SENTENCE.test(en.slice(0, index))
        )
        .map(() => `${part} | ${en}`)
    )
}

/** An adult and a child, or two children: no car of their own, no bar, no job, no night alone. */
const GROWN_UP =
  /\b(wine|beers?|bar|drinks?|drunk|cocktails?|hotel|motel|rent|mortgage|boss|office|coworkers?|my place|your place|road trip|keep (it|this) (a )?secret|don’t tell|only one I|come over tonight|pick you up|car keys|start(s|ed)? the engine|get in the car|after work)\b/i

export const notForTheYoung = (report: CoupleReport): string[] =>
  allOf(report).flatMap(({ part, text: { en } }) => (GROWN_UP.test(en) ? [`${part} | ${en}`] : []))

/**
 * A report that says the same sentence twice sounds like a form letter. "Ok." may come back, and
 * "How we know" is folded: each one says for itself whose rule it is.
 */
export function saidTwice(report: CoupleReport): string[] {
  const seen = new Set<string>()
  return bodyOf(report, 'both')
    .filter(({ part }) => !/(title|label|tease|odds|how)$/.test(part))
    .flatMap(({ text }) => sentences(text.en))
    .filter((sentence) => words(sentence) > 1 && seen.size === seen.add(sentence).size)
}

const PLANET_OF: Readonly<Record<string, Planet>> = {
  messages: 'Mercury',
  temper: 'Mars',
  drive: 'Mars',
  affection: 'Venus',
}

/** Every sign, animal and hour that a reason names must be the one of that person. */
export function untrueReasons(couple: Couple, texts: ReportText[]): string[] {
  const faults: string[] = []
  const who = (name: string): PersonFacts => couple.people[couple.names.indexOf(name) as Who]
  const names = couple.names.filter(Boolean).join('|')
  const animals = 'Rat|Ox|Tiger|Rabbit|Dragon|Snake|Horse|Goat|Monkey|Rooster|Dog|Pig'
  for (const {
    part,
    text: { en },
  } of texts) {
    const bad = (what: string) => faults.push(`${what} | ${part} | ${en}`)
    let planet: Planet | null = null
    for (const [found, named, gloss, sign, of] of en.matchAll(
      new RegExp(
        `(Sun|Moon|Mercury|Venus|Mars)|planet of (messages|temper|drive|affection)|` +
          `(${SIGNS.join('|')}) for (${names}|both of you)`,
        'g'
      )
    )) {
      if (named) planet = named as Planet
      else if (gloss) planet = PLANET_OF[gloss]
      else if (!planet) bad(`no planet before "${found}"`)
      else {
        for (const person of of === 'both of you' ? couple.people : [who(of)]) {
          const point = person.sky[planet]
          if (!point.signSure || point.sign !== (sign as Sign)) bad(`${planet} in ${sign}`)
        }
      }
    }
    // "Alma’s Venus, the planet of affection, is in Leo, ... Bruno’s is in Aries"
    planet = /^\S.* has Mars in/.test(en) ? 'Mars' : null
    for (const [found, name, named, sign] of en.matchAll(
      new RegExp(
        `(${names}|[Yy]our?)(?:’s)? (?:(Mercury|Venus|Mars)(?:, the planet of [^,]+,)? )?` +
          `(?:is )?in (${SIGNS.join('|')})\\b`,
        'g'
      )
    )) {
      if (named) planet = named as Planet
      if (!planet) bad(`no planet before "${found}"`)
      else {
        const { sky } = /^your?$/i.test(name) ? couple.people[couple.you ?? 0] : who(name)
        if (!sky[planet].signSure || sky[planet].sign !== sign) bad(`${planet} in ${sign}`)
      }
    }
    // "Alma has Mars in Leo and Mercury in Pisces." and "Alma has Mars in Leo, Bruno in Aries."
    for (const [, one, mars, mercury, other, theirs] of en.matchAll(
      new RegExp(
        `(${names}) has Mars in (\\w+)(?: and Mercury in (\\w+))?(?:, (${names}) in (\\w+))?`,
        'g'
      )
    )) {
      const { Mars, Mercury } = who(one).sky
      if (!Mars.signSure || Mars.sign !== mars) bad(`Mars in ${mars}`)
      if (mercury && (!Mercury.signSure || Mercury.sign !== mercury)) bad(`Mercury in ${mercury}`)
      if (other && who(other).sky.Mars.sign !== theirs) bad(`Mars in ${theirs}`)
    }
    // "Mars, the planet of temper, is in a fire sign for Alma and in an earth sign for Bruno"
    for (const [, kind, of] of en.matchAll(
      new RegExp(`in an? (fire|earth|air|water) sign for (${names}|both of you)`, 'g')
    )) {
      for (const person of of === 'both of you' ? couple.people : [who(of)]) {
        const { sign, signSure } = person.sky.Mars
        if (!signSure || elementOfSign(sign) !== kind) bad(`Mars is not in ${kind}`)
      }
    }
    // "Mars is in a quick sign for Alma and in a slow one for Bruno"
    for (const [, speed, of] of en.matchAll(
      new RegExp(`in a (quick|slow) (?:sign|one) for (${names}|both of you)`, 'g')
    )) {
      for (const person of of === 'both of you' ? couple.people : [who(of)]) {
        const { sign, signSure } = person.sky.Mars
        const quick = ['fire', 'air'].includes(elementOfSign(sign))
        if (!signSure || quick !== (speed === 'quick')) bad(`Mars is not ${speed}`)
      }
    }
    for (const [, animal, name, of] of en.matchAll(
      new RegExp(`(${animals}) of (${names})’s birth (day|year)`, 'g')
    )) {
      const own = of === 'day' ? who(name).animal : who(name).yearAnimal
      if (animal.toLowerCase() !== own) bad(`the ${animal} of the ${of}`)
    }
    // "the opposite of Ethan’s birth year, the Goat", "of the Goat day Ethan was born on"
    for (const [, name, animal] of en.matchAll(
      new RegExp(`(${names})’s birth year, the (${animals})`, 'g')
    )) {
      if (animal.toLowerCase() !== who(name).yearAnimal) bad(`the ${animal} of the year`)
    }
    for (const [, animal, of, name] of en.matchAll(
      new RegExp(`the (${animals}) (day|year) (?:(${names}) was|you were both) born`, 'g')
    )) {
      const owners = name ? [who(name)] : [...couple.people]
      const own = owners.map((person) => (of === 'day' ? person.animal : person.yearAnimal))
      if (own.some((one) => one !== animal.toLowerCase())) bad(`the ${animal} ${of}`)
    }
    if (part === 'week.clocks.why') {
      const twelve = (hour: number) => ((hour + 11) % 12) + 1
      const hours = [
        `the (${animals})’s(?: time is)? (?<a>\\d+)(?: [ap]m)? to (?<b>\\d+)`,
        `(\\d+)(?: [ap]m)? to (\\d+) [ap]m is the (${animals})’s time`,
      ]
      for (const pattern of hours) {
        for (const found of en.matchAll(new RegExp(pattern, 'gi'))) {
          const [from, to] = found.slice(1).filter((word) => /^\d/.test(word))
          const animal = found.slice(1).find((word) => !/^\d/.test(word))!
          const first = FIRST_HOUR[animal.toLowerCase() as Animal]
          if (Number(from) !== twelve(first) || Number(to) !== twelve(first + 2)) bad('hours')
        }
      }
      for (const [, one, name, animal] of en.matchAll(
        new RegExp(`(you were both|(${names})(?: was)?) (?:born )?on an? (${animals}) day`, 'g')
      )) {
        const owners = name ? [who(name)] : one ? [...couple.people] : []
        if (owners.some((person) => person.animal !== animal.toLowerCase())) bad('animal')
      }
    }
  }
  return faults
}

const weekday = (date: string) =>
  new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'UTC' }).format(new Date(date))

/** Labels say the right day, everything stands in order, no day is there twice. */
export function faultsInDates(dates: SharedDates): string[] {
  const faults: string[] = []
  const days = dates.days ?? []
  const good = dates.good?.items ?? []
  for (const { from, to, label } of [...days, ...good]) {
    if (from < dates.from || to > dates.to) faults.push(`outside | ${label.en}`)
    const day = String(Number(from.slice(8)))
    if (!label.en.split(/\D+/).includes(day)) faults.push(`label | ${from} ${label.en}`)
    const named = /^(\w+day), \w+ \d+$/.exec(label.en)
    if (named && named[1] !== weekday(from) && !/^(Christmas|New Year)/.test(label.en)) {
      faults.push(`weekday | ${label.en}`)
    }
  }
  /** The days that are good for both, then for one of them, then the slow one. A Friday to ask first. */
  const rank = ({ mark }: { mark: Bi }) =>
    mark.en === 'Good for both' ? 0 : mark.en.startsWith('Good for') ? 1 : 2
  const inOrder = (groups: Array<{ from: string; group: number }>) =>
    groups.forEach(({ from, group }, i) => {
      const before = groups[i - 1]
      if (before && (group < before.group || (group === before.group && from <= before.from))) {
        faults.push(`order | ${from}`)
      }
    })
  inOrder(days.map((day) => ({ from: day.from, group: rank(day) })))
  inOrder(good.map(({ from }) => ({ from, group: weekday(from) === 'Friday' ? 0 : 1 })))
  if (days.length > 4) faults.push('more than four')
  if (dates.days && dates.good) faults.push('two lists')
  return faults
}

/** What stands on the page without a tap. */
const openOf = (report: CoupleReport) => bodyOf(report).filter(({ part }) => !part.endsWith('.how'))

/** Of all sentences in one report, how many of 100 stand in another one word for word? */
export function sharedSentences(reports: CoupleReport[]): number {
  const lists = reports.map((report) =>
    openOf(report).flatMap(({ text }) => sentences(text.en.replace(/Alma|Bruno/g, 'N')))
  )
  const sets = lists.map((list) => new Set(list))
  let sum = 0
  lists.forEach((list, i) =>
    sets.forEach((other, j) => {
      if (i !== j) sum += list.filter((sentence) => other.has(sentence)).length / list.length
    })
  )
  return (100 * sum) / (lists.length * (lists.length - 1))
}

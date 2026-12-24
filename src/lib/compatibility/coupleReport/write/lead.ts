/**
 * The sentence people quote: the rarest kind fact the two have, else the one thing they do in
 * opposite ways, else who decides. And up to two more rare facts.
 */
import { isRare, oddsOf, percentOf } from '../odds'
import { ANIMAL_NAME, ELEMENT_NAME, SAJU_ELEMENTS } from '../facts/letters'
import { easiestAndHardest, EVERYDAY } from '../facts/easy'
import type { PersonFacts } from '../facts/person'
import {
  MEETINGS,
  ROMANTIC,
  rareFacts,
  SHARED_FACTS,
  skyElements,
  type RareFact,
  type SharedFact,
} from '../facts/rare'
import { elementOfSign, type Planet, type SkyElement } from '../facts/sky'
import { bi, fill, pickRow, rowOf, withArticle, type Holes, type Row } from '../text/fill'
import { KIND_RULE, PLANET_JOB } from '../text/easy'
import { ARGUE_ALIKE, leadRowsOf } from '../text/lead'
import {
  HOW,
  SHORT_CONTRAST,
  SHORT_MEETING,
  WHY_ARGUE_ALIKE,
  WHY_MEETING,
  WHY_SHARED,
  WHY_TWIN_MEETING,
} from '../text/why'
import { NUMBER_WORDS, PLANET_GLOSS, PLANET_NAME, SIGN_NAME, SKY_ELEMENT } from '../text/words'
import type { Bi, Line, Who, Why } from '../types'
import { actorOfFact, fitsDecides } from './acts'
import { hold, versionFor, type Couple } from './couple'
import { contrastOf, type Contrast } from './easy'
import { decidesAsLead, whyDecides } from './decides'
import { reason, wordsIn } from './reason'

export interface Opening {
  line: Line
  /** The reason in at most 12 words, for the picture. */
  short: Bi
  alsoRare: Line[]
  /** The rare facts that were said, so that no later part says them again. */
  facts: RareFact[]
  /** 'contrast': what takes work, as a scene. It is then not said again under "in short". */
  from: 'fact' | 'contrast' | 'alike' | 'decides'
  /** Who acts in it while the other one hesitates. */
  actors: Who[]
  contrast?: Contrast
}

const FROM_SAJU: ReadonlySet<string> = new Set<SharedFact>([
  'same-day-sign',
  'double-match',
  'push-and-pull',
  'in-each-seat',
  'match-each-seat',
  'helper-each',
  'most-helpful-each',
  'helpful-day-each',
  'missing-each',
])
const FROM_BOTH: ReadonlySet<string> = new Set<SharedFact>(['same-date', 'same-birthday'])

/** "The person closest to you" is a sentence about grown-ups. */
const GROWN_UP: ReadonlySet<string> = new Set<SharedFact>(['in-each-seat', 'match-each-seat'])

const EXACT = 0.5
const MOST_WORDS_ON_PICTURE = 12
const MOST_EXTRA_FACTS = 2

const ORDER: readonly string[] = [...SHARED_FACTS, ...MEETINGS]
const placeOf = (id: string) => ORDER.indexOf(id.split('.')[0])

/** Two facts with one theme would say the same thing twice. */
const THEME: Readonly<Record<string, string>> = {
  'in-each-seat': 'seat',
  'match-each-seat': 'seat',
  'most-helpful-each': 'helpful',
  'helpful-day-each': 'helpful',
  'missing-each': 'missing',
  'missing-sky-each': 'missing',
  'four-warm': 'warm',
  'three-warm': 'warm',
  'sun-moon-signs': 'Sun-Moon',
  'moon-venus-signs': 'Moon-Venus',
  'venus-mars-signs': 'Venus-Mars',
  'sun-venus-signs': 'Sun-Venus',
  'both-full-moon': 'full-moon',
  'full-and-new-moon': 'full-moon',
}
const themeOf = (id: string) => THEME[id] ?? id.split('.')[0]

/** The kind meetings that "warm" counts. */
const INSIDE_WARM: ReadonlySet<string> = new Set([
  'Sun-Moon',
  'Venus-Mars',
  'Moon-Venus',
  'Sun-Venus',
  'Venus-Venus',
  'Moon-Moon',
])

/** Everything else follows by itself when two people have one birth date. */
const followsFromSameDate = ({ id }: RareFact) =>
  id === 'same-day-sign' ||
  id === 'three-signs' ||
  id === 'both-full-moon' ||
  /^(\w+)-\1\.same$/.test(id)

const saysTheSame = (a: RareFact, b: RareFact) => {
  const [x, y] = [themeOf(a.id), themeOf(b.id)]
  return (
    x === y ||
    (x === 'warm' && INSIDE_WARM.has(y)) ||
    (y === 'warm' && INSIDE_WARM.has(x)) ||
    (a.id === 'same-date' && followsFromSameDate(b)) ||
    (b.id === 'same-date' && followsFromSameDate(a))
  )
}

/** What Venus stands for depends on who is asking. */
function glossOf(couple: Couple, planet: Planet, met: Planet): Holes[string] {
  if (planet === 'Sun') return { en: '', ko: '' }
  let key: keyof typeof PLANET_GLOSS = planet
  if (planet === 'Venus') {
    if (couple.form === 'friends') key = 'liking'
    else if (met === 'Sun' || met === 'Mars') key = 'attraction'
  }
  return bi(PLANET_GLOSS[key])
}

function whyMeeting(couple: Couple, fact: RareFact): { why: Why; short: Bi } {
  const [pair, kind] = fact.id.split('.') as [string, 'same' | 'easy']
  const [x, y] = pair.split('-') as [Planet, Planet]
  const [glossX, glossY] = [glossOf(couple, x, y), glossOf(couple, y, x)]
  const inBrackets = (gloss: Bi) => (gloss.ko ? `(${gloss.ko})` : '')
  const names = hold(couple, { A: fact.a, B: fact.b })
  const twin = x === y
  const holes: Holes = {
    ...names,
    X: twin && x === 'Moon' ? { en: 'the Moon', ko: '달' } : bi(PLANET_NAME[x]),
    Y: bi(PLANET_NAME[y]),
    x: { en: glossX.en && `, ${glossX.en},`, ko: inBrackets(glossX) },
    y: { en: glossY.en && `, ${glossY.en}`, ko: inBrackets(glossY) },
  }
  const exact = fact.off <= EXACT ? (`${kind}Exact` as const) : kind
  const row = (twin ? WHY_TWIN_MEETING : WHY_MEETING)[exact]

  const plainX = { ...holes, X: bi(PLANET_NAME[x]) }
  const shortRow = SHORT_MEETING[exact === 'easyExact' ? 'easy' : exact]
  const full = fill(shortRow, plainX)
  const fits = wordsIn(full.en) <= MOST_WORDS_ON_PICTURE
  const none = { en: '', ko: '' }
  return {
    why: reason(row, holes, 'sky', { odds: oddsOf(fact.id) }),
    short: fits ? full : fill(shortRow, { ...plainX, y: none }),
  }
}

/** The two elements a shared fact is about: what {A} has or needs from {B}, and the other way round. */
function elementsOf(couple: Couple, { id, a, b }: RareFact): [Row, Row] | null {
  const [p, q] = [couple.people[a], couple.people[b]]
  if (id === 'most-helpful-each' || id === 'helpful-day-each') {
    const [mine, theirs] = [p.helpful, q.helpful]
    return mine && theirs && [rowOf(ELEMENT_NAME[mine]), rowOf(ELEMENT_NAME[theirs])]
  }
  if (id === 'missing-each') {
    const lacks = (x: PersonFacts, y: PersonFacts) =>
      SAJU_ELEMENTS.find((element) => x.elements[element] === 0 && y.elements[element] >= 3)
    const [mine, theirs] = [lacks(p, q), lacks(q, p)]
    return mine && theirs ? [rowOf(ELEMENT_NAME[mine]), rowOf(ELEMENT_NAME[theirs])] : null
  }
  if (id !== 'missing-sky-each') return null
  const [x, y] = [skyElements(p), skyElements(q)]
  if (!x || !y) return null
  const lacks = (one: typeof x, other: typeof x) =>
    (Object.keys(one) as SkyElement[]).find((kind) => one[kind] === 0 && other[kind] >= 3)
  const [mine, theirs] = [lacks(x, y), lacks(y, x)]
  return mine && theirs ? [SKY_ELEMENT[mine].name, SKY_ELEMENT[theirs].name] : null
}

/** How many letters of the element that helps the one the other one has. */
function lettersFor(couple: Couple, giver: Who, taker: Who): Bi {
  const { helpful } = couple.people[taker]
  return NUMBER_WORDS[helpful ? couple.people[giver].elements[helpful] : 0]
}

function whyFact(couple: Couple, fact: RareFact): { why: Why; short: Bi } {
  if (fact.id.includes('.')) return whyMeeting(couple, fact)
  const { alike, ...row } = WHY_SHARED[fact.id as SharedFact]
  const { a, b } = fact
  const elements = elementsOf(couple, fact)
  const [E, F] = (elements ?? []).map(bi)
  const animals = [a, b].map((who) => ANIMAL_NAME[couple.people[who].animal])
  const holes: Holes = {
    ...hold(couple, { A: a, B: b }),
    X: animals[0],
    Y: animals[1],
    x: withArticle(animals[0]),
    ...(elements && { E, F, e: withArticle(E), f: withArticle(F) }),
    C: lettersFor(couple, b, a),
    D: lettersFor(couple, a, b),
  }
  const from = FROM_BOTH.has(fact.id) ? 'both' : FROM_SAJU.has(fact.id) ? 'saju' : 'sky'
  /** Looking for these six is our own idea. The other shared facts are old ones. */
  const ours = themeOf(fact.id) === 'warm'
  const how = ours ? HOW.warm : fact.id === 'most-helpful-each' ? HOW.mostHelpful : undefined
  const same = fact.id === 'helper-each' ? animals[0].en === animals[1].en : E?.en === F?.en
  const { why, short } = (same && alike) || row
  return {
    why: reason(why, holes, from, { odds: oddsOf(fact.id), ours, how }),
    short: fill(short, holes),
  }
}

function lineOf(couple: Couple, fact: RareFact, part: 'lead' | 'also'): Line {
  const { lines: any, friends, young } = leadRowsOf(fact.id)
  const rows = versionFor<readonly Row[]>(couple.voice, { any, friends, young })
  const [row, index] = pickRow(rows, couple.turn)
  return {
    id: `${part}.${fact.id}.${index}`,
    text: fill(row, hold(couple, { A: fact.a, B: fact.b })),
    why: whyFact(couple, fact).why,
  }
}

/**
 * What takes work can't open the report as well: "You two finish each other's sentences" above
 * "Takes work: talking" is one page with two answers, however close the two planets stand.
 */
function takesWork(couple: Couple): (fact: RareFact) => boolean {
  const planets = EVERYDAY.filter((planet) => planet !== 'Venus' || couple.form === 'couple')
  const { work } = easiestAndHardest(planets, ...couple.people)
  if (!work || work.planet === 'Mars') return () => false
  const name = work.planet.toLowerCase()
  return ({ id }) => id.toLowerCase().split(/[-.]/).includes(name)
}

/** The rarest first, then the tighter angle, then a fixed order. */
function factsInOrder(couple: Couple): RareFact[] {
  const hard = takesWork(couple)
  return rareFacts(...couple.people)
    .filter((fact) => !hard(fact))
    .filter(({ id }) => couple.form !== 'friends' || !ROMANTIC.has(id))
    .filter(({ id }) => couple.voice !== 'young' || !GROWN_UP.has(id))
    .filter((fact) => fitsDecides(couple, actorOfFact(fact)))
    .sort(
      (p, q) => percentOf(p.id) - percentOf(q.id) || p.off - q.off || placeOf(p.id) - placeOf(q.id)
    )
}

/** Both argue the same way. Only for "Married", and only when both Mars signs are sure. */
function argueAlike(couple: Couple): Pick<Opening, 'line' | 'short'> | null {
  const [a, b] = couple.people.map((person) => person.sky.Mars)
  const element = elementOfSign(a.sign)
  if (couple.voice !== 'married' || !a.signSure || !b.signSure) return null
  if (elementOfSign(b.sign) !== element) return null
  const [row, index] = pickRow(ARGUE_ALIKE[element], couple.turn)
  const holes = {
    ...hold(couple, { A: 0, B: 1 }),
    E: bi(SKY_ELEMENT[element].name),
    S: bi(SIGN_NAME[a.sign]),
    T: bi(SIGN_NAME[b.sign]),
    r: { en: KIND_RULE.Mars[element].en, ko: KIND_RULE.Mars[element].end },
  }
  return {
    line: {
      id: `lead.alike-${element}.${index}`,
      text: fill(row, hold(couple, { A: 0, B: 1 })),
      why: reason(WHY_ARGUE_ALIKE[a.sign === b.sign ? 'same' : 'two'], holes, 'sky', {
        ours: true,
      }),
    },
    short: fill(WHY_ARGUE_ALIKE.short, holes),
  }
}

export function writeOpening(couple: Couple): Opening {
  const [first, ...rest] = factsInOrder(couple)
  const extra: RareFact[] = []
  for (const fact of rest) {
    if (extra.length === MOST_EXTRA_FACTS || !isRare(fact.id)) break
    if ([first, ...extra].some((said) => saysTheSame(said, fact))) continue
    extra.push(fact)
  }
  const alsoRare = extra.map((fact) => lineOf(couple, fact, 'also'))
  if (first) {
    const line = lineOf(couple, first, 'lead')
    const { short } = whyFact(couple, first)
    const facts = [first, ...extra]
    const actors = facts.map(actorOfFact).filter((who) => who !== null)
    return { line, short, alsoRare, facts, from: 'fact', actors }
  }
  const contrast = contrastOf(couple)
  if (contrast) {
    const { line, actors, planet } = contrast
    const [S, T] = couple.people.map(({ sky }) => bi(SIGN_NAME[sky[planet].sign]))
    const holes = {
      ...hold(couple, { A: 0, B: 1 }),
      ...{ X: bi(PLANET_NAME[planet]), x: bi(PLANET_JOB[planet]), S, T },
    }
    return {
      line: { id: line.id.replace('short.work', 'lead.contrast'), text: line.text, why: line.why! },
      short: fill(SHORT_CONTRAST, holes),
      alsoRare: [],
      facts: [],
      from: 'contrast',
      actors,
      contrast,
    }
  }
  const alike = argueAlike(couple)
  if (alike) return { ...alike, alsoRare: [], facts: [], from: 'alike', actors: [] }
  return {
    line: { ...decidesAsLead(couple), why: whyDecides(couple).why },
    short: whyDecides(couple).short,
    alsoRare: [],
    facts: [],
    from: 'decides',
    actors: [],
  }
}

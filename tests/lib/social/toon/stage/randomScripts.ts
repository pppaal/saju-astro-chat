// Made-up but valid scripts for the stage tests: every scene, every character, short and longest texts.
import {
  TOON_ANIMALS,
  TOON_ARMS,
  TOON_FACES,
  TOON_FORMATS,
  TOON_GROUNDS,
  TOON_LIMITS,
  TOON_PLACES,
  TOON_PROPS,
  TOON_SERIES,
  TOON_WHO,
  type ToonActor,
  type ToonFormat,
  type ToonLine,
  type ToonPanel,
  type ToonScript,
  type ToonTwelve,
  type ToonWho,
} from '@/lib/social/toon/types'

export type Dice = () => number

/** The same row of numbers for the same seed. */
export function diceOf(seed: number): Dice {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const WORDS =
  "I you we it is not a the my your phone called again Tuesday thirteen coupon forever calendar sorry noted later about fine email who said that already awake don't can't kitchen refrigerator responsibilities plan door no yes okay list".split(
    ' '
  )

const pick = <T>(d: Dice, list: readonly T[]): T => list[Math.floor(d() * list.length)]
const maybe = <T>(d: Dice, share: number, make: () => T): T | undefined =>
  d() < share ? make() : undefined

/** Words up to `max` letters; every fifth text uses the whole length. */
export function words(d: Dice, max: number): string {
  const long = d() < 0.2 ? max - 1 : 4 + Math.floor(d() * (max - 5) * 0.75)
  let out = pick(d, WORDS)
  for (let i = 0; i < 40; i++) {
    const next = `${out}${d() < 0.12 ? ',' : ''} ${pick(d, WORDS)}`
    if (next.length > long) break
    out = next
  }
  const s = out.slice(0, max - 1) + pick(d, ['.', '!', '?', ''])
  return s[0].toUpperCase() + s.slice(1)
}

function actor(d: Dice, who: ToonWho): ToonActor {
  const arms = maybe(d, 0.6, () => pick(d, TOON_ARMS))
  return {
    who,
    face: pick(d, TOON_FACES),
    ...(arms ? { arms } : {}),
    ...(arms === 'hold' ? { prop: pick(d, TOON_PROPS) } : {}),
    ...(d() < 0.2 ? { look: pick(d, ['us', 'left', 'right', 'up', 'down'] as const) } : {}),
  }
}

function people(d: Dice, many: number): ToonWho[] {
  const out = new Set<ToonWho>()
  while (out.size < many) out.add(pick(d, TOON_WHO))
  return [...out]
}

const lines = (d: Dice, who: readonly ToonWho[], many: number): ToonLine[] =>
  Array.from({ length: many }, () => ({
    who: d() < 0.1 ? pick(d, ['off', 'box'] as const) : pick(d, who),
    text: words(d, d() < 0.7 ? 34 : TOON_LIMITS.line),
    voice: maybe(d, 0.4, () => pick(d, ['say', 'shout', 'think', 'whisper'] as const)),
  }))

export function randomPanel(d: Dice): ToonPanel {
  const base = { ground: pick(d, TOON_GROUNDS), place: maybe(d, 0.7, () => pick(d, TOON_PLACES)) }
  switch (
    pick(d, ['stage', 'stage', 'stage', 'close', 'chat', 'split', 'card', 'title'] as const)
  ) {
    case 'stage': {
      const who = people(d, 1 + Math.floor(d() * 3))
      return {
        ...base,
        scene: 'stage',
        actors: who.map((w) => actor(d, w)),
        lines: lines(d, who, Math.floor(d() * (TOON_LIMITS.panelLines + 1))),
        sfx: maybe(d, 0.2, () => pick(d, ['DING', 'SLAM', 'BZZT', 'KNOCK KNOCK'])),
      }
    }
    case 'close': {
      const [w] = people(d, 1)
      return {
        ...base,
        scene: 'close',
        actor: actor(d, w),
        lines: lines(d, [w], Math.floor(d() * 3)),
      }
    }
    case 'chat': {
      const who = people(d, 2 + Math.floor(d() * 3))
      const many = 2 + Math.floor(d() * 5)
      return {
        ...base,
        scene: 'chat',
        title: words(d, TOON_LIMITS.chatTitle),
        me: who[0],
        messages: Array.from({ length: many }, () => ({
          who: pick(d, who),
          text: words(d, TOON_LIMITS.chatMessage),
        })),
      }
    }
    case 'split': {
      const half = () => ({
        label: words(d, TOON_LIMITS.splitLabel),
        ground: pick(d, TOON_GROUNDS),
        actor: actor(d, pick(d, TOON_WHO)),
        line: maybe(d, 0.8, () => words(d, TOON_LIMITS.splitLine)),
      })
      return { ...base, scene: 'split', halves: [half(), half()] }
    }
    case 'card': {
      const a = maybe(d, 0.7, () => actor(d, pick(d, TOON_WHO)))
      return {
        ...base,
        scene: 'card',
        card: Math.floor(d() * 22),
        reversed: d() < 0.3,
        actor: a,
        lines: a
          ? lines(d, [a.who], 1 + Math.floor(d() * 2))
          : [{ who: 'box', text: words(d, TOON_LIMITS.line) }],
      }
    }
    case 'title':
      return {
        ...base,
        scene: 'title',
        big: words(d, TOON_LIMITS.big),
        sub: maybe(d, 0.5, () => words(d, TOON_LIMITS.sub)),
        actor: maybe(d, 0.5, () => actor(d, pick(d, TOON_WHO))),
      }
  }
}

export function randomScript(d: Dice, format: ToonFormat = pick(d, TOON_FORMATS)): ToonScript {
  const base = {
    series: pick(d, TOON_SERIES),
    title: words(d, TOON_LIMITS.title),
    hook: words(d, TOON_LIMITS.hook),
  }
  switch (format) {
    case 'strip': {
      const { min, max } = TOON_LIMITS.stripPanels
      const many = min + Math.floor(d() * (max - min + 1))
      return { ...base, format, panels: Array.from({ length: many }, () => randomPanel(d)) }
    }
    case 'spot':
      return { ...base, format, panel: randomPanel(d) }
    case 'twelve':
      return {
        ...base,
        format,
        star: maybe(d, 0.6, () => pick(d, TOON_ANIMALS)),
        lines: Object.fromEntries(
          TOON_ANIMALS.map((a) => [
            a,
            { text: words(d, TOON_LIMITS.twelveLine), face: pick(d, TOON_FACES) },
          ])
        ) as ToonTwelve['lines'],
      }
    case 'pick':
      return {
        ...base,
        format,
        question: words(d, TOON_LIMITS.pickQuestion),
        cards: [0, 1, 2].map(() => ({
          card: Math.floor(d() * 22),
          reversed: d() < 0.3,
          answer: words(d, TOON_LIMITS.pickAnswer),
          actor: actor(d, pick(d, TOON_WHO)),
        })),
      }
  }
}

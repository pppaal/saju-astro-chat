// src/lib/social/toon/types.ts
//
// The contract of the automatic comics ("toons"): what the writer fills in, what the artists draw
// and what the stage composes. The model never sends coordinates, colours or drawing code: it picks names
// from the lists below and writes the words. Everything else (sizes, bubbles, letters) is decided in code.
//
// Flow: writer/ (facts, instruction, checks, best of N) -> ToonScript -> stage/ (layout, letters, PNG/JPEG)
//       art/ (one drawing function per character) is the only place that knows how somebody looks.

/** Three running series. One post a day from each. */
export type ToonSeries = 'tarot' | 'animals' | 'sky'
export const TOON_SERIES: readonly ToonSeries[] = ['tarot', 'animals', 'sky']

export const TOON_ANIMALS = [
  'rat',
  'ox',
  'tiger',
  'rabbit',
  'dragon',
  'snake',
  'horse',
  'goat',
  'monkey',
  'rooster',
  'dog',
  'pig',
] as const
export type ToonAnimal = (typeof TOON_ANIMALS)[number]

/** People of the cards who talk back. */
export const TOON_CARDFOLK = [
  'fool',
  'priestess',
  'empress',
  'hermit',
  'hanged',
  'death',
  'devil',
  'tower',
  'queen', // the Queen of Swords
] as const
export type ToonCardfolk = (typeof TOON_CARDFOLK)[number]

export const TOON_PLANETS = [
  'sun',
  'moon',
  'mercury',
  'venus',
  'mars',
  'jupiter',
  'saturn',
] as const
export type ToonPlanet = (typeof TOON_PLANETS)[number]

/** Two ordinary people: Jess (asks the cards one more time) and Max (blames Mercury). */
export const TOON_PEOPLE = ['jess', 'max'] as const
export type ToonPerson = (typeof TOON_PEOPLE)[number]

export type ToonWho = ToonAnimal | ToonCardfolk | ToonPlanet | ToonPerson
export const TOON_WHO: readonly ToonWho[] = [
  ...TOON_ANIMALS,
  ...TOON_CARDFOLK,
  ...TOON_PLANETS,
  ...TOON_PEOPLE,
]

export const TOON_FACES = [
  'calm',
  'happy',
  'grin',
  'smug',
  'deadpan',
  'suspicious',
  'worried',
  'panic',
  'shock',
  'cry',
  'angry',
  'sleepy',
  'dead_inside',
  'love',
] as const
export type ToonFace = (typeof TOON_FACES)[number]

/** What the arms do. 'rest' = no arms in view. A prop is held only with hold / show / phone / drink. */
export const TOON_ARMS = [
  'rest',
  'point',
  'shrug',
  'hands_up',
  'facepalm',
  'crossed',
  'wave',
  'hold',
  'phone',
  'drink',
] as const
export type ToonArms = (typeof TOON_ARMS)[number]

export const TOON_PROPS = [
  'phone',
  'mug',
  'card',
  'key',
  'list',
  'clock',
  'calendar',
  'suitcase',
  'pizza',
  'laptop',
  'pillow',
  'flowers',
  'megaphone',
  'lantern',
  'box',
  'cake',
  'sandwich',
  'note', // a sheet of paper, held up: a ticket, a sign, a rule
  'medal',
  'thermostat',
  'essay', // a phone with one message that does not end
] as const
export type ToonProp = (typeof TOON_PROPS)[number]

export const TOON_GROUNDS = [
  'cream',
  'sand',
  'yellow',
  'green',
  'blue',
  'pink',
  'red',
  'night',
  'black',
] as const
export type ToonGround = (typeof TOON_GROUNDS)[number]

export const TOON_PLACES = [
  'plain',
  'rays',
  'dots',
  'stars',
  'bed',
  'couch',
  'kitchen',
  'office',
  'street',
  'bus',
  'door',
  'party',
] as const
export type ToonPlace = (typeof TOON_PLACES)[number]

export interface ToonActor {
  who: ToonWho
  face: ToonFace
  arms?: ToonArms
  prop?: ToonProp
  /** words on that thing, large enough to read: the cake, the list, the box, the note, the calendar, the thermostat */
  propText?: string
  /** where they look; default: at the other actor, or at us when alone */
  look?: 'us' | 'left' | 'right' | 'up' | 'down'
}

export type ToonVoice = 'say' | 'shout' | 'think' | 'whisper'

export interface ToonLine {
  /** somebody who is in the panel, 'off' = a voice from outside, 'box' = the narrator */
  who: ToonWho | 'off' | 'box'
  text: string
  voice?: ToonVoice
}

interface PanelBase {
  ground: ToonGround
  place?: ToonPlace
}

/** One to three people, waist up, left to right in the order given; lines are read in the order given. */
export interface ToonStagePanel extends PanelBase {
  scene: 'stage'
  actors: ToonActor[]
  lines: ToonLine[]
  /** one short sound word, drawn large ("DING", "SLAM") */
  sfx?: string
  /** the panel is a photo that somebody took; the text is the stamp on it ("3:12 AM") */
  photo?: string
}

/** One face fills the picture. The strongest reaction shot. */
export interface ToonClosePanel extends PanelBase {
  scene: 'close'
  actor: ToonActor
  lines: ToonLine[]
}

/** A phone with a chat. `me` = the owner of the phone (right side). */
export interface ToonChatPanel extends PanelBase {
  scene: 'chat'
  title: string
  me: ToonWho
  messages: Array<{ who: ToonWho; text: string }>
}

/** Two halves with a label each: "what I said" / "what I meant". */
export interface ToonSplitPanel extends PanelBase {
  scene: 'split'
  halves: [ToonSplitHalf, ToonSplitHalf]
}
export interface ToonSplitHalf {
  label: string
  ground: ToonGround
  actor: ToonActor
  line?: string
}

/** One tarot card, large. `card` = 0-21 (major arcana). */
export interface ToonCardPanel extends PanelBase {
  scene: 'card'
  card: number
  reversed?: boolean
  actor?: ToonActor
  lines: ToonLine[]
}

/** Large letters, with or without somebody in front of them ("3 HOURS LATER"). */
export interface ToonTitlePanel extends PanelBase {
  scene: 'title'
  big: string
  sub?: string
  actor?: ToonActor
}

export type ToonPanel =
  | ToonStagePanel
  | ToonClosePanel
  | ToonChatPanel
  | ToonSplitPanel
  | ToonCardPanel
  | ToonTitlePanel

interface ScriptBase {
  series: ToonSeries
  /** Episode name, used in the admin list and as the spoken description. */
  title: string
  /** The words that stop the thumb. Drawn huge on the first picture. */
  hook: string
}

export interface ToonCover {
  ground: ToonGround
  actors: ToonActor[]
}

/** A story in 3-6 pictures. */
export interface ToonStrip extends ScriptBase {
  format: 'strip'
  /** who stands under the hook, and with which face. Never the same picture as the first panel. */
  cover?: ToonCover
  panels: ToonPanel[]
}

/** One picture with one joke. */
export interface ToonSpot extends ScriptBase {
  format: 'spot'
  panel: ToonPanel
}

/** What the twelve lines are: spoken, typed into a search bar, sent as a message, or told about them. */
export const TOON_TWELVE_KINDS = ['say', 'search', 'text', 'note'] as const
export type ToonTwelveKind = (typeof TOON_TWELVE_KINDS)[number]

/** Twelve animals, one short line each ("How your animal texts back"). Six on a picture. */
export interface ToonTwelve extends ScriptBase {
  format: 'twelve'
  /** one kind for all twelve; default 'say' */
  kind?: ToonTwelveKind
  lines: Record<ToonAnimal, { text: string; face: ToonFace }>
  /** the one with the red ground, alone on the last picture */
  star?: ToonAnimal
  /** what the star says there: the joke behind its line. Without it the line of the grid is repeated. */
  starLine?: string
  starFace?: ToonFace
  /** The first picture shows the title and all twelve heads with their birth years. Set by the writer only, never in the starter pack. */
  allTwelve?: true
}

/** Three cards face down, then one picture per card. */
export interface ToonPick extends ScriptBase {
  format: 'pick'
  question: string
  cards: Array<{ card: number; reversed?: boolean; answer: string; actor: ToonActor }>
}

export type ToonScript = ToonStrip | ToonSpot | ToonTwelve | ToonPick
export type ToonFormat = ToonScript['format']
export const TOON_FORMATS: readonly ToonFormat[] = ['strip', 'spot', 'twelve', 'pick']

/** Longest text per place, in characters. The stage makes letters smaller down to a floor, never below. */
export const TOON_LIMITS = {
  title: 48,
  hook: 34,
  line: 64,
  sfx: 12,
  chatTitle: 26,
  chatMessage: 48,
  splitLabel: 22,
  splitLine: 40,
  big: 34,
  sub: 48,
  twelveLine: 28,
  propText: 18,
  photo: 12,
  pickQuestion: 40,
  pickAnswer: 70,
  stripPanels: { min: 3, max: 6 },
  stageActors: { min: 1, max: 3 },
  panelLines: 3,
  chatMessages: { min: 2, max: 6 },
} as const

/* ------------------------------------------------------------------ art */

export interface Box {
  x: number
  y: number
  w: number
  h: number
}

/**
 * One character, waist up. Origin = the base of the neck, y grows downwards, facing us.
 * The body reaches at least to y = +340 and is drawn wider than the head's neck, so a panel can cut it anywhere.
 */
export interface ToonCharacter {
  /** body only; arms are drawn by the stage on top of it (art/arms.ts) */
  body: () => string
  /** head with the given face; look = -1..1 on both axes */
  head: (face: ToonFace, look: readonly [number, number]) => string
  /** everything that sticks out counts: ears, horns, hat */
  headBox: Box
  /** where a bubble's tail points */
  mouth: readonly [number, number]
  /** the right shoulder as we see it (x > 0); the left one is mirrored */
  shoulder: readonly [number, number]
  /** fill of the sleeve and of the hand; `hand` picks the drawing */
  sleeve: string
  skin: string
  hand: 'hand' | 'paw' | 'hoof' | 'wing' | 'bone' | 'glove'
  /** this side always holds something in `body` (the Queen's sword): the stage draws only the other arm */
  busy?: 'left' | 'right'
  /** things of the body that stand beside it (a flag, a lantern, the sword): a tarot card keeps clear of them */
  aside?: readonly Box[]
  /** arms of its own, drawn on the body when the actor's arms are 'rest' (the Hanged Man: hands behind the back) */
  restArms?: () => string
  /** upside down (the Hanged Man): the stage hangs them from the top edge */
  hangs?: boolean
  /** SVG <defs> the drawing needs (patterns). Ids start with the character's name. */
  defs?: string
}

export type ToonArt = Record<ToonWho, ToonCharacter>

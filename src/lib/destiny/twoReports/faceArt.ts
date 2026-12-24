/**
 * The pictures of the first screen: which file belongs to a fact, and what it shows in words.
 *
 * The files are small static drawings, written by scripts/site/face-art.ts. A face comes from the
 * sign opposite the rising sign, and only the face itself is in the old books: brow, chin, eyes, lips,
 * and whether the hair is full. Haircut, glasses, clothes and the small thing on the chest are our own.
 * Browsers keep the folder for a year: when a drawing changes, raise the version.
 */
import type { Bi, PlaceId, SignId, TopArt } from './types'

export const FACE_ART_VERSION = 'v1'
export const FACE_ART_FOLDER = `/ink/face/${FACE_ART_VERSION}`
/** Every file has this size, so pictures can lie on top of each other. */
export const FACE_ART_SIZE = { width: 720, height: 680 } as const

/** Objects that stand alone when no face may be shown. */
export type ThingName = 'older' | 'friend' | 'self' | 'newer' | 'nobody' | 'cups' | 'desk'
/** Small things on the chest of a portrait. */
export type PropName =
  | 'list'
  | 'pen'
  | 'fork'
  | 'ticket'
  | 'pass'
  | 'flower'
  | 'map'
  | 'nametag'
  | 'pin'
  | 'book'
  | 'handkerchief'
  | 'phone'

/** `koAnd` goes on to the next word, `ko` stands before the person: 또렷하고 / 또렷한. */
interface FaceWords {
  en: string
  ko: string
  koAnd: string
}

export const FACE_WORDS: Readonly<Record<SignId, FaceWords>> = {
  aries: {
    en: 'a strong brow and chin',
    ko: '눈썹뼈와 턱이 또렷한',
    koAnd: '눈썹뼈와 턱이 또렷하고',
  },
  taurus: {
    en: 'a square face, a broad forehead and large, calm eyes',
    ko: '네모진 얼굴에 이마가 넓고 눈이 크고 차분한',
    koAnd: '네모진 얼굴에 이마가 넓고 눈이 크고 차분하고',
  },
  gemini: {
    en: 'a lively, alert face',
    ko: '얼굴에 생기가 있고 반응이 빠른',
    koAnd: '얼굴에 생기가 있고 반응이 빠르고',
  },
  cancer: {
    en: 'a round, soft face and a round chin',
    ko: '얼굴이 둥글고 부드러우며 턱도 둥근',
    koAnd: '얼굴이 둥글고 부드러우며 턱도 둥글고',
  },
  leo: {
    en: 'a wide forehead, a big smile and full hair',
    ko: '이마가 넓고 크게 웃으며 머리숱이 많은',
    koAnd: '이마가 넓고 크게 웃으며 머리숱이 많고',
  },
  virgo: {
    en: 'a neat, understated face and clear, bright eyes',
    ko: '얼굴이 단정하고 수수하며 눈이 맑고 밝은',
    koAnd: '얼굴이 단정하고 수수하며 눈이 맑고 밝고',
  },
  libra: {
    en: 'an oval face and fine, even features',
    ko: '계란형 얼굴에 이목구비가 곱고 고른',
    koAnd: '계란형 얼굴에 이목구비가 곱고 고르고',
  },
  scorpio: {
    en: 'a square, clear-cut face, magnetic eyes and defined lips',
    ko: '네모진 얼굴에 눈이 시선을 끌고 입술이 뚜렷한',
    koAnd: '네모진 얼굴에 눈이 시선을 끌고 입술이 뚜렷하고',
  },
  sagittarius: {
    en: 'an open, smiling oval face and full hair',
    ko: '계란형 얼굴로 시원하게 웃으며 머리숱이 많은',
    koAnd: '계란형 얼굴로 시원하게 웃으며 머리숱이 많고',
  },
  capricorn: {
    en: 'fine, chiseled features and deep-set, serious eyes',
    ko: '이목구비가 섬세하고 눈이 깊고 진지한',
    koAnd: '이목구비가 섬세하고 눈이 깊고 진지하고',
  },
  aquarius: {
    en: 'alert, sparkling eyes and full hair',
    ko: '눈이 반짝이고 머리숱이 많은',
    koAnd: '눈이 반짝이고 머리숱이 많고',
  },
  pisces: {
    en: 'large, dreamy eyes and soft features',
    ko: '눈이 크고 꿈꾸는 듯하며 이목구비가 부드러운',
    koAnd: '눈이 크고 꿈꾸는 듯하며 이목구비가 부드럽고',
  },
}

/** Goes on after the face: "…, wearing a name tag" / "… 이름표를 단 사람". */
export const PROP_WORDS: Readonly<Record<PropName, Bi>> = {
  list: { en: 'a shopping list in the pocket', ko: '주머니에 장 볼 목록을 넣은' },
  pen: { en: 'a pen in the pocket', ko: '주머니에 펜을 꽂은' },
  fork: { en: 'a fork in the pocket', ko: '주머니에 포크를 꽂은' },
  ticket: { en: 'a ticket in the pocket', ko: '주머니에 표를 넣은' },
  pass: { en: 'wearing a gym pass', ko: '헬스장 출입증을 단' },
  flower: { en: 'wearing a flower', ko: '가슴에 꽃을 단' },
  map: { en: 'a map in the pocket', ko: '주머니에 지도를 넣은' },
  nametag: { en: 'wearing a name tag', ko: '이름표를 단' },
  pin: { en: 'wearing a smiley pin', ko: '웃는 얼굴 배지를 단' },
  book: { en: 'a small book in the pocket', ko: '주머니에 작은 책을 넣은' },
  handkerchief: { en: 'a handkerchief in the pocket', ko: '주머니에 손수건을 꽂은' },
  phone: { en: 'a phone in the pocket', ko: '주머니에 휴대폰을 넣은' },
}

/** Our own example for each place. Null: you speak first, anywhere, so nothing is added. */
export const PROP_OF_PLACE: Readonly<Record<PlaceId, PropName | null>> = {
  h2: 'list',
  h3: 'pen',
  h4: 'fork',
  h5: 'ticket',
  h6: 'pass',
  h7: 'flower',
  h9: 'map',
  h10: 'nametag',
  h11: 'pin',
  h12: 'book',
  older: 'handkerchief',
  friend: 'pin',
  self: null,
  newer: 'phone',
  nobody: 'phone',
}

export const THING_WORDS: Readonly<Record<ThingName, Bi>> = {
  older: { en: 'An old telephone.', ko: '옛날 전화기.' },
  friend: { en: 'A cup of coffee and an empty chair.', ko: '커피 한 잔과 빈 의자.' },
  self: { en: 'A dog on a leash.', ko: '목줄을 한 개.' },
  newer: { en: 'A phone with a new message, next to a cup.', ko: '컵 옆의 새 메시지가 온 휴대폰.' },
  nobody: { en: 'An open front door.', ko: '활짝 열린 현관문.' },
  cups: { en: 'Two cups on one table.', ko: '한 탁자 위의 컵 두 개.' },
  desk: { en: 'A letter and a pen on a desk.', ko: '책상 위의 편지와 펜.' },
}

type AnyAlt<Art> = Art extends unknown ? Omit<Art, 'alt'> & { alt?: unknown } : never
/** What to draw, whatever its words are: a page has them in one language only. */
export type Drawn = AnyAlt<TopArt>

const file = (name: string): string => `${FACE_ART_FOLDER}/${name}.svg`
export const faceSrc = (sign: SignId): string => file(sign)
export const propSrc = (prop: PropName): string => file(`prop-${prop}`)
export const thingSrc = (thing: ThingName): string => file(`thing-${thing}`)

const isThing = (place: PlaceId): place is PlaceId & ThingName => place in THING_WORDS

/** A house needs a birth time, and then there is a face. Should one come without, two cups fit it. */
const thingOf = (art: Exclude<Drawn, { kind: 'face' }>): ThingName =>
  art.kind === 'thing' ? (isThing(art.place) ? art.place : 'cups') : art.kind

/** The pictures of a drawing, bottom first. All have FACE_ART_SIZE and lie exactly on each other. */
export function topArtLayers(art: Drawn): string[] {
  if (art.kind !== 'face') return [thingSrc(thingOf(art))]
  const prop = PROP_OF_PLACE[art.prop]
  return prop ? [faceSrc(art.sign), propSrc(prop)] : [faceSrc(art.sign)]
}

/** "A portrait with a strong brow and chin, wearing a name tag." */
export function faceAlt(sign: SignId, place: PlaceId): Bi {
  const face = FACE_WORDS[sign]
  const prop = PROP_OF_PLACE[place]
  if (!prop) return { en: `A portrait with ${face.en}.`, ko: `${face.ko} 사람의 초상.` }
  const words = PROP_WORDS[prop]
  return {
    en: `A portrait with ${face.en}, ${words.en}.`,
    ko: `${face.koAnd} ${words.ko} 사람의 초상.`,
  }
}

export const thingAlt = (place: PlaceId): Bi => THING_WORDS[isThing(place) ? place : 'cups']

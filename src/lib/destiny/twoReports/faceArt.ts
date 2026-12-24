/**
 * The pictures of the first screen: which file belongs to a fact, and what it shows in words.
 *
 * The files are small static drawings, written by scripts/site/face-art.ts. A face comes from the
 * sign opposite the rising sign, and only the face itself is in the old books: brow, chin, eyes, lips,
 * and whether the hair is full. Haircut, glasses, clothes and the small thing on the chest are our own.
 * The free page shows a thing that fits the place, the bought report the work clothes of the one job it names.
 * Browsers keep the folder for a year: when a drawing changes, raise the version.
 */
import type { ClassicPlanet } from './facts/partner'
import type { Bi, PlaceId, SignId, TopArt } from './types'

export const FACE_ART_VERSION = 'v1'
export const FACE_ART_FOLDER = `/ink/face/${FACE_ART_VERSION}`
/** Every file has this size, so pictures can lie on top of each other. */
export const FACE_ART_SIZE = { width: 720, height: 680 } as const

/** Objects that stand alone: when no face may be shown, and over the parts of the report. */
export type ThingName =
  | 'older'
  | 'friend'
  | 'self'
  | 'newer'
  | 'nobody'
  | 'cups'
  | 'desk'
  | 'purse'
  | 'clock'
/** Work clothes and tools of the person, once the report tells the job. All but the first six wear an apron. */
export type JobThing =
  | 'lanyard'
  | 'stethoscope'
  | 'headphones'
  | 'shield'
  | 'wrench'
  | 'tape'
  | 'apron'
  | 'spoon'
  | 'whisk'
  | 'scissors'
  | 'ruler'
  | 'trowel'
  | 'brush'
/** Small things on the chest of a portrait. */
export type PropName =
  | JobThing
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
  lanyard: { en: 'wearing a work pass on a strap', ko: '목에 사원증을 건' },
  stethoscope: { en: 'a stethoscope around the neck', ko: '목에 청진기를 건' },
  headphones: { en: 'headphones around the neck', ko: '목에 헤드폰을 건' },
  shield: { en: 'wearing a fire badge', ko: '가슴에 소방 배지를 단' },
  wrench: { en: 'a wrench in the pocket', ko: '주머니에 렌치를 꽂은' },
  tape: { en: 'a measuring tape around the neck', ko: '목에 줄자를 건' },
  apron: { en: 'wearing a work apron', ko: '작업용 앞치마를 두른' },
  spoon: { en: 'wearing an apron with a spoon', ko: '스푼을 꽂은 앞치마를 두른' },
  whisk: { en: 'wearing an apron with a whisk', ko: '거품기를 꽂은 앞치마를 두른' },
  scissors: { en: 'wearing an apron with scissors', ko: '가위를 꽂은 앞치마를 두른' },
  ruler: { en: 'wearing an apron with a ruler', ko: '자를 꽂은 앞치마를 두른' },
  trowel: { en: 'wearing an apron with a trowel', ko: '모종삽을 꽂은 앞치마를 두른' },
  brush: { en: 'wearing an apron with a brush', ko: '붓을 꽂은 앞치마를 두른' },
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

/** What the person wears for the one job the report names, in the order of WORK_OF_PLANET[…].who. */
export const PROP_OF_JOB: Readonly<
  Record<ClassicPlanet, readonly [PropName, PropName, PropName, PropName]>
> = {
  Sun: ['nametag', 'lanyard', 'lanyard', 'lanyard'],
  Moon: ['stethoscope', 'nametag', 'map', 'spoon'],
  Mercury: ['pen', 'pen', 'pen', 'lanyard'],
  Venus: ['headphones', 'tape', 'scissors', 'apron'],
  Mars: ['whisk', 'whisk', 'shield', 'wrench'],
  Jupiter: ['book', 'pen', 'lanyard', 'lanyard'],
  Saturn: ['ruler', 'pen', 'trowel', 'brush'],
}

export const THING_WORDS: Readonly<Record<ThingName, Bi>> = {
  older: { en: 'An old telephone.', ko: '옛날 전화기.' },
  friend: { en: 'A cup of coffee and an empty chair.', ko: '커피 한 잔과 빈 의자.' },
  self: { en: 'A dog on a leash.', ko: '목줄을 한 개.' },
  newer: { en: 'A phone with a new message, next to a cup.', ko: '컵 옆의 새 메시지가 온 휴대폰.' },
  nobody: { en: 'An open front door.', ko: '활짝 열린 현관문.' },
  cups: { en: 'Two cups on one table.', ko: '한 탁자 위의 컵 두 개.' },
  desk: { en: 'A letter and a pen on a desk.', ko: '책상 위의 편지와 펜.' },
  purse: { en: 'A purse and a pile of coins.', ko: '동전 지갑과 쌓인 동전.' },
  clock: { en: 'An alarm clock next to a pile of paper.', ko: '쌓인 서류 옆의 알람 시계.' },
}

type AnyAlt<Art> = Art extends unknown ? Omit<Art, 'alt'> & { alt?: unknown } : never
/** What to draw, whatever its words are: a page has them in one language only. */
export type Drawn = AnyAlt<TopArt>

const file = (name: string): string => `${FACE_ART_FOLDER}/${name}.svg`
/** `older` has grey hair and a few lines, for a reader over fifty. */
export const faceSrc = (sign: SignId, older = false): string => file(older ? `${sign}-older` : sign)
export const propSrc = (prop: PropName): string => file(`prop-${prop}`)
export const thingSrc = (thing: ThingName): string => file(`thing-${thing}`)

const isThing = (place: PlaceId): place is PlaceId & ThingName => place in THING_WORDS

/** A house needs a birth time, and then there is a face. Should one come without, two cups fit it. */
const thingOf = (art: Exclude<Drawn, { kind: 'face' }>): ThingName =>
  art.kind === 'thing' ? (isThing(art.place) ? art.place : 'cups') : art.kind

/** The pictures of a drawing, bottom first. All have FACE_ART_SIZE and lie exactly on each other. */
export function topArtLayers(art: Drawn): string[] {
  if (art.kind !== 'face') return [thingSrc(thingOf(art))]
  const face = faceSrc(art.sign, art.older)
  return art.prop ? [face, propSrc(art.prop)] : [face]
}

/** "A portrait with a strong brow and chin, wearing a name tag." */
export function faceAlt({
  sign,
  older,
  prop,
}: {
  sign: SignId
  older: boolean
  prop: PropName | null
}): Bi {
  const face = FACE_WORDS[sign]
  const whose = older ? 'A portrait of an older person with' : 'A portrait with'
  const person = older ? '나이 지긋한 사람의 초상' : '사람의 초상'
  if (!prop) return { en: `${whose} ${face.en}.`, ko: `${face.ko} ${person}.` }
  const words = PROP_WORDS[prop]
  return {
    en: `${whose} ${face.en}, ${words.en}.`,
    ko: `${face.koAnd} ${words.ko} ${person}.`,
  }
}

export const thingAlt = (place: PlaceId): Bi => THING_WORDS[isThing(place) ? place : 'cups']

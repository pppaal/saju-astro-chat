// src/lib/tarot/inkDeck/spots.ts
//
// 빨간 연필 동그라미. 리더는 자리 *이름*만 돌려주고(좌표를 지어내지 못하게), 위치는 여기서 찾는다.
// 목록에 없는 이름이면 아무것도 그리지 않는다.

import { smoothLine, type Point } from './path'
import type { InkCard, InkSpot } from './types'

/** "Raised hand" · "raised_hand" → "raised-hand". 모델이 표기를 조금 바꿔도 같은 자리를 찾게. */
export function spotKey(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, '-')
}

export function findSpot(card: Pick<InkCard, 'spots'>, name: string): InkSpot | null {
  const key = spotKey(name)
  return Object.prototype.hasOwnProperty.call(card.spots, key) ? card.spots[key] : null
}

/** 말이 자리를 부르는 낱말이 이름과 다른 것들. "light" 는 그림마다 해 · 달 · 별 · 등불이다. */
const CALLED: Readonly<Record<string, string>> = {
  light: 'suns?|moons?|stars?|lamps?|lanterns?|candles?|lights?',
  face: 'faces?|eyes?|star(?:e|es|ing)|gaz(?:e|es|ing)|smil(?:e|es|ing)|look(?:s|ing)?|grin(?:s|ning)?|heads?|mouths?',
}

/** 이 말이 그 자리를 부르는가. 이름의 끝 낱말만 본다("raised-sword" 는 sword). 영어로 쓴 말에서만 안다. */
function saysSpot(words: string, key: string): boolean {
  const thing = CALLED[key] ?? `${key.split('-').at(-1)?.replace(/s$/, '')}(?:e?s)?`
  return new RegExp(`(^|[^a-z])(?:${thing})(?![a-z])`, 'i').test(words)
}

/** 손님 이야기("your eyes stay on the ground")는 그림을 가리키는 말이 아니다. */
const ABOUT_THE_VISITOR = /(^|[^a-z])you(?:r|rs|rself|[’'][a-z]+)?(?![a-z])|손님/i
/** 어느 그림의 설명에나 있어서 겹쳐도 뜻이 없는 낱말. */
const EVERYWHERE = new Set(
  'the and that this with for from into over out off all both one its his her him has was are but not still there behind close right'.split(
    ' '
  )
)
const SPELLED: Readonly<Record<string, string>> = { feet: 'foot', leaves: 'leaf', held: 'hold' }

/** 견줄 낱말. 영어는 끝(s · ed · ing)을, 한국어는 조사를 떼고 첫 두 글자만 본다("눈을" · "눈은" → "눈"). */
const wordsOf = (text: string): string[] => [
  ...(text.toLowerCase().match(/[a-z]{3,}/g) ?? [])
    .filter((word) => !EVERYWHERE.has(word))
    .map((word) => (SPELLED[word] ?? word).replace(/(?:ing|ed|es|s|e)$/, '')),
  ...(text.match(/[가-힣]+/g) ?? []).map((word) =>
    word.replace(/(?<=.)[은는이가을를의에도로과와]$/, '').slice(0, 2)
  ),
]

/** 이 말에 그림에 있는 것이 하나라도 들어 있는가. "He's close to setting it all down" 에는 없다. */
function showsPicture({ spots, alt }: Pick<InkCard, 'spots' | 'alt'>, words: string): boolean {
  if (ABOUT_THE_VISITOR.test(words)) return false
  if (Object.keys(spots).some((key) => saysSpot(words, key))) return true
  const seen = new Set(wordsOf(`${alt.en} ${alt.ko}`))
  return wordsOf(words).some((word) => seen.has(word))
}

/**
 * 리더가 가리킨 자리. 목록에 없는 이름을 썼거나, 다른 것을 말하면서 얼굴을 골랐으면("a low red sun" 에
 * face) 말이 부르는 자리 하나를 찾아 그쪽으로 옮긴다. 다른 어긋남은 리더의 뜻일 수 있어 그대로 둔다.
 * 아무 데도 없거나 그림을 가리키는 말이 아니면 null — 엉뚱한 동그라미보다 없는 편이 낫다.
 */
export function spotFor(
  card: Pick<InkCard, 'spots' | 'alt'>,
  { spot, words }: { readonly spot: string; readonly words: string }
): string | null {
  if (!showsPicture(card, words)) return null
  const given = findSpot(card, spot) ? spotKey(spot) : null
  if (given && (given !== 'face' || saysSpot(words, given))) return given
  const said = Object.keys(card.spots).filter((key) => key !== given && saysSpot(words, key))
  return said.length === 1 ? said[0] : given
}

/** "your head" · "on the other hand" 는 그림 이야기가 아니다. */
const NOT_THE_PICTURE = /(?:^|[^a-z])(?:your|my|our|other)\s+$/i

/** 글에서 이름을 부른 자리. 여럿이면 먼저 나온 것, 없으면 null. */
export function spotNamedIn(card: Pick<InkCard, 'spots'>, text: string): string | null {
  let first: string | null = null
  let earliest = Infinity
  for (const key of Object.keys(card.spots)) {
    const name = new RegExp(`(^|[^a-z])${key.replace(/-/g, '[\\s-]+')}(?![a-z])`, 'gi')
    for (const found of text.matchAll(name)) {
      const at = found.index + found[1].length
      if (NOT_THE_PICTURE.test(text.slice(0, at))) continue
      if (at < earliest) [first, earliest] = [key, at]
      break
    }
  }
  return first
}

/** 손으로 그린 동그라미의 path(카드 좌표). 시작과 끝이 살짝 어긋나 있다. */
export function circlePath(spot: InkSpot): string {
  const [cx, cy, rx, ry] = spot
  const pts: Point[] = []
  for (let i = 0; i <= 17; i++) {
    const a = -2.2 + i * 0.43
    const k = 1.05 - i * 0.009 + 0.03 * Math.sin(i * 1.7)
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k + i * 0.5])
  }
  return smoothLine(pts)
}

/** 뒤집힌 카드에서 보이는 자리(카드를 180도 돌린 것과 같다). */
export function flipSpot([cx, cy, rx, ry]: InkSpot): InkSpot {
  return [600 - cx, 1000 - cy, rx, ry]
}

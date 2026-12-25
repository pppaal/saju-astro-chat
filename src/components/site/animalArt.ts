import type { InkArtName } from './InkArt'

const ANIMALS = [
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
] as const satisfies readonly InkArtName[]

/** The drawing of a zodiac animal, by its name in our addresses. Two of them say 'sheep' for the goat. */
export function animalArt(slug: string): InkArtName | undefined {
  const name = slug === 'sheep' ? 'goat' : slug
  return ANIMALS.find((animal) => animal === name)
}

/** What stands on the two pictures of a report. The headline can carry the two first names, the argument never. */
import type { CoupleReport } from '../coupleReport/types'
import type { ArgumentPictureText } from './argument'
import type { PictureText } from './layout'
import { reasonWithoutNames, withoutNames } from './withoutNames'

const big = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

export interface PictureWords {
  locale: 'en' | 'ko'
  /** Both people are fine with their names on it. Never for a crush. */
  named: boolean
  /** Above the sentence when there are no names: what this is, for people who see only the picture. */
  kicker: string
  /** The last words: our address. */
  site: string
}

export function pictureText(
  { picture, people, form }: Pick<CoupleReport, 'picture' | 'people' | 'form'>,
  { locale, named, kicker, site }: PictureWords
): PictureText {
  const { pairName, pictures, line, why } = picture
  if (named && form !== 'crush') {
    return {
      kicker: pairName[locale],
      line: line[locale],
      why: why[locale],
      captions: [
        big(people[0].name ?? people[0].pictureName[locale]),
        big(people[1].name ?? people[1].pictureName[locale]),
      ],
      pictures,
      site,
    }
  }
  const nameless = withoutNames(line[locale], people, locale)
  return {
    kicker,
    line: nameless ?? pairName[locale],
    why: nameless && reasonWithoutNames(why[locale], people, locale),
    captions: [big(people[0].pictureName[locale]), big(people[1].pictureName[locale])],
    pictures,
    site,
  }
}

export interface ArgumentWords {
  locale: 'en' | 'ko'
  saying: string
  hearing: string
  question: string
  from: string
  site: string
}

/** What stands on the picture under the argument. Null where nobody may post one. */
export function argumentPictureText(
  { picture: { argument, pictures } }: Pick<CoupleReport, 'picture'>,
  { locale, ...words }: ArgumentWords
): ArgumentPictureText | null {
  // A report stored before this picture existed has none, too.
  if (!argument) return null
  const { speaker, says, hears } = argument
  return {
    ...words,
    says: says[locale],
    hears: hears[locale],
    pictures: [pictures[speaker], pictures[speaker === 0 ? 1 : 0]],
  }
}

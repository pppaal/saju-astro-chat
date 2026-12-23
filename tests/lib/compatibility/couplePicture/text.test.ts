import { describe, expect, it } from 'vitest'
import { pictureText } from '@/lib/compatibility/couplePicture/text'
import { CRUSH, DATING, FRIENDS, MARRIED } from '../../../components/compatibility/couple/fixtures'

const words = { locale: 'en', kicker: 'Korean compatibility', site: 'Free at example.com' } as const

describe('the words on the picture', () => {
  it('names nobody unless both are fine with it', () => {
    const shown = pictureText(DATING, { ...words, named: false })
    expect(shown.line).toBe('The Flower has a type, and it’s the Mountain.')
    expect(shown.captions).toEqual(['The Flower', 'The Mountain'])
    expect(JSON.stringify(shown)).not.toMatch(/Maya|Ethan/)
  })

  it('shows both first names when they are', () => {
    const shown = pictureText(DATING, { ...words, named: true })
    expect(shown.kicker).toBe('The Flower and the Mountain')
    expect(shown.line).toBe('Ethan has a type, and it’s Maya.')
    expect(shown.captions).toEqual(['Ethan', 'Maya'])
  })

  it('never names anybody for a crush', () => {
    const shown = pictureText(CRUSH, { ...words, named: true })
    expect(JSON.stringify(shown)).not.toMatch(/Maya|Ethan/)
  })

  it.each([DATING, MARRIED, FRIENDS, CRUSH])(
    'has no number and no birth data on it (%#)',
    (report) => {
      for (const named of [true, false]) {
        for (const locale of ['en', 'ko'] as const) {
          expect(JSON.stringify(pictureText(report, { ...words, locale, named }))).not.toMatch(/\d/)
        }
      }
    }
  )
})

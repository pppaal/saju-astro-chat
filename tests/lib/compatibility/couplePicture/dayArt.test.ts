import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { dayArtSvg } from '@/lib/compatibility/couplePicture/dayArt'
import { DAY_FIELDS, DAY_PICTURES, dayArtSrc } from '@/lib/compatibility/couplePicture/fields'

const publicFile = (src: string) => path.join(process.cwd(), 'public', src)

/** Contrast as WCAG counts it. */
function contrast(a: string, b: string): number {
  const light = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl
  }
  const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

describe('the ten drawings of a birth day', () => {
  it.each(DAY_PICTURES)('%s: the file is what the drawing code makes', (picture) => {
    expect(readFileSync(publicFile(dayArtSrc(picture)), 'utf8')).toBe(`${dayArtSvg(picture)}\n`)
  })

  it('has no file that nobody draws any more', () => {
    const folder = path.dirname(publicFile(dayArtSrc('tree')))
    expect(readdirSync(folder).sort()).toEqual(DAY_PICTURES.map((p) => `${p}.svg`).sort())
  })

  it.each(DAY_PICTURES)('%s: words on its colour can be read', (picture) => {
    const { field, pen } = DAY_FIELDS[picture]
    expect(contrast(field, pen)).toBeGreaterThanOrEqual(4.5)
  })

  it('fills a frame of any shape: its colour reaches far beyond the drawing', () => {
    expect(dayArtSvg('sun')).toContain('<rect x="-1600" y="-1600" width="3600" height="3600"')
    expect(dayArtSvg('sun', { bare: true })).not.toContain('width="3600"')
    expect(dayArtSvg('sun', { size: 210 })).toContain(
      'width="210" height="210" viewBox="0 0 400 400"'
    )
  })
})

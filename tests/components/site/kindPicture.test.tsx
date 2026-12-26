// The pictures of the thirteen kinds of days: every file is there and light, the ground tells the mark, a
// day to leave something out is crossed out, and rest never is.

import { existsSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { render, screen } from '@testing-library/react'
import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import { KindPicture } from '@/components/site/KindPicture'
import { KIND_ART_FOLDER, kindArtFile } from '@/components/site/kindArtFiles'
import { markInk } from '@/components/calendar/fortune/markInk'
import { KIND_IDS } from '@/lib/calendar-engine/plain/dayKindRules'

const PUBLIC = join(process.cwd(), 'public')
const NAMES = [
  ...KIND_IDS.map((kind) => ({ kind, young: false })),
  { kind: 'date' as const, young: true },
  { kind: 'work' as const, young: true },
]

describe('the picture files', () => {
  it.each(NAMES)('$kind (under 19: $young): three sizes, light and in shape', async (name) => {
    for (const [size, w, h, most] of [
      ['large', 1656, 842, 160],
      ['phone', 828, 421, 90],
      ['small', 288, 288, 16],
    ] as const) {
      const file = join(PUBLIC, kindArtFile(name.kind, size, name.young))
      expect(existsSync(file), file).toBe(true)
      expect(statSync(file).size, file).toBeLessThan(most * 1024)
      expect(await sharp(file).metadata()).toMatchObject({ width: w, height: h, hasAlpha: true })
    }
  })

  it('only a date and work have another picture for somebody under 19', () => {
    for (const kind of KIND_IDS)
      expect(kindArtFile(kind, 'small', true) !== kindArtFile(kind, 'small', false)).toBe(
        kind === 'date' || kind === 'work'
      )
    expect(KIND_ART_FOLDER).toBe('/ink/kinds/v1')
  })
})

describe('KindPicture', () => {
  const draw = (props: Partial<Parameters<typeof KindPicture>[0]> = {}) => {
    const { container } = render(<KindPicture kind="sport" state="good" size="large" {...props} />)
    return {
      img: container.querySelector('img'),
      sign: container.querySelector('[data-sign]')?.getAttribute('data-sign') ?? null,
      box: container.firstElementChild as HTMLElement,
    }
  }

  it('keeps the space free, waits until it is near, and lets a phone take the small file', () => {
    const { img } = draw()
    expect(img).toHaveAttribute('width', '828')
    expect(img).toHaveAttribute('height', '421')
    expect(img).toHaveAttribute('loading', 'lazy')
    expect(img?.getAttribute('srcset')).toBe(
      '/ink/kinds/v1/sport-828.webp 828w, /ink/kinds/v1/sport.webp 1656w'
    )
    expect(draw({ first: true }).img).toHaveAttribute('loading', 'eager')
    expect(draw({ size: 'small' }).img?.getAttribute('src')).toBe('/ink/kinds/v1/sport-small.webp')
    expect(draw({ size: 'round' }).img?.getAttribute('src')).toBe('/ink/kinds/v1/sport-small.webp')
  })

  it('says nothing twice: without its own words it is decoration', () => {
    expect(draw().img).toHaveAttribute('alt', '')
    render(<KindPicture kind="travel" state="none" size="small" alt="Travel" />)
    expect(screen.getByRole('img', { name: 'Travel' })).toBeInTheDocument()
  })

  it('fades the picture of a day that is better for something else, and never rest', () => {
    const css = readFileSync('src/components/site/KindPicture.module.css', 'utf8')
    expect(css).toMatch(/\.picture\[data-sign='cross'\] > \.ground > \* \{[^}]*opacity: 0\.\d/)
    expect(draw({ state: 'easy' }).box).toHaveAttribute('data-sign', 'cross')
    expect(draw({ kind: 'rest', state: 'easy' }).box).toHaveAttribute('data-sign', 'tick')
    expect(draw().box).not.toHaveAttribute('data-sign')
  })

  it('crosses out a day to take it easy, and never rest', () => {
    for (const size of ['large', 'small', 'round'] as const) {
      expect(draw({ state: 'easy', size }).sign).toBe('cross')
      expect(draw({ kind: 'rest', state: 'easy', size }).sign).toBe('tick')
      for (const state of ['good', 'best', 'none'] as const)
        expect(draw({ state, size }).sign).toBeNull()
    }
  })

  it('shows the big mark on a sun day without one kind, and no file', () => {
    const { img, box } = draw({ kind: 'any', state: 'good' })
    expect(img).toBeNull()
    expect(box.querySelectorAll('path').length).toBeGreaterThan(1)
    expect(draw({ kind: 'any', state: 'easy' }).sign).toBeNull()
  })

  it('has another ground for each mark, the colours of the month', () => {
    const css = readFileSync(join(process.cwd(), 'src/components/site/tokens.css'), 'utf8')
    const rgb = (hex: string) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16))
    const token = (name: string) => rgb(css.match(new RegExp(`--site-${name}: (#[0-9a-f]{6})`))![1])
    const sheet = token('sheet')
    const ink = markInk as Record<string, string>
    for (const mark of ['good', 'best', 'easy'] as const) {
      const hex = ink[`--fc-${mark}`]
      const alpha = Number.parseInt(hex.slice(7), 16) / 255
      const seen = rgb(hex).map((c, i) => c * alpha + sheet[i] * (1 - alpha))
      token(`day-${mark}`).forEach((c, i) => expect(Math.abs(c - seen[i])).toBeLessThan(1))
    }
    const grounds = (['good', 'best', 'easy', 'none'] as const).map((state) =>
      draw({ state }).box.getAttribute('data-state')
    )
    expect(new Set(grounds).size).toBe(4)
  })
})

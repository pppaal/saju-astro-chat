import { describe, expect, it } from 'vitest'
import { ANIMALS } from '@/lib/social/toon/art/animals'
import { TOON_ANIMALS, TOON_FACES } from '@/lib/social/toon/types'

const LOOKS = [
  [0, 0],
  [-1, 0],
  [1, 1],
] as const

describe('comic animals', () => {
  it.each(TOON_ANIMALS)('%s has fourteen different, complete faces', (who) => {
    const animal = ANIMALS[who]
    const calmLook = new Set(TOON_FACES.map((face) => animal.head(face, [0, 0])))
    expect(calmLook.size).toBe(TOON_FACES.length)
    for (const face of TOON_FACES) {
      for (const look of LOOKS) {
        const svg = animal.head(face, look)
        expect(svg).not.toMatch(/NaN|undefined|Infinity/)
        // drawn letters only: a font may be missing where the picture is made
        expect(svg).not.toContain('<text')
      }
    }
  })

  it.each(TOON_ANIMALS)('%s has a body whose patterns exist', (who) => {
    const { body, defs = '', sleeve } = ANIMALS[who]
    const svg = body()
    expect(svg).not.toMatch(/NaN|undefined|Infinity|<text/)
    const used = [...`${svg}${sleeve}`.matchAll(/url\(#([^)]+)\)/g)].map((m) => m[1])
    for (const id of used) {
      expect(id.startsWith(`${who}-`)).toBe(true)
      expect(defs).toContain(`id="${id}"`)
    }
  })
})

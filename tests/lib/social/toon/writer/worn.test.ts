// What the last comics had too much of: the writer is told, and the same first picture is refused.
import { describe, expect, it } from 'vitest'
import { STARTER } from '@/lib/social/toon/starter'
import type { ToonStrip } from '@/lib/social/toon/types'
import type { ToonPost } from '@/lib/social/toon/writer'
import { SHAPES, shapeOf, toonUserPrompt } from '@/lib/social/toon/writer/prompt'
import { repeatProblems } from '@/lib/social/toon/writer/repeats'
import { coverKey, lastCovers, wornOut } from '@/lib/social/toon/writer/worn'

const post = (over: Partial<ToonStrip>, n = 0): ToonPost => ({
  script: {
    format: 'strip',
    series: 'sky',
    title: `Number ${n}`,
    hook: `HOOK ${n}`,
    panels: [
      {
        scene: 'close',
        ground: 'red',
        actor: { who: 'max', face: 'calm' },
        lines: [{ who: 'max', text: 'Fine.' }],
      },
    ],
    ...over,
  },
  igCaption: 'A line.\n\nOur line.',
  threadsText: 'a line.',
  tags: [],
  altText: '',
})
const texting = (n: number): ToonPost => post({ hook: `SHE IS TYPING ${n}` }, n)

describe('worn out', () => {
  it('counts over all series and only over the last days', () => {
    expect(wornOut([])).toEqual([])
    expect(wornOut([texting(1), texting(2)])).toEqual([])
    expect(wornOut([texting(1), texting(2), texting(3)])).toEqual([
      expect.stringContaining('phones'),
    ])
    const old = Array.from({ length: 9 }, (_, i) => post({}, i))
    expect(wornOut([...old, texting(1), texting(2), texting(3)])).toEqual([])
  })

  it('stands in the instruction', () => {
    const ask = (recent: ToonPost[]) =>
      toonUserPrompt({ date: '2027-01-12', series: 'sky', format: 'strip', recent, call: 0 })
    expect(ask([])).not.toContain('WORN OUT')
    const long = ask([texting(1), texting(2), texting(3)])
    expect(long).toContain('WORN OUT')
    expect(long).toContain('max:calm')
  })
})

describe('the first picture', () => {
  const cover: ToonStrip['cover'] = {
    ground: 'red',
    actors: [
      { who: 'max', face: 'panic' },
      { who: 'mars', face: 'grin' },
    ],
  }

  it('is known by who is seen with which face, whatever the order', () => {
    const { script } = post({ cover })
    const other = post({ cover: { ground: 'blue', actors: [...cover.actors].reverse() } }).script
    expect(coverKey(script)).toBe('mars:grin+max:panic')
    expect(coverKey(other)).toBe(coverKey(script))
    expect(lastCovers([post({ cover }), post({ cover })])).toEqual(['mars:grin+max:panic'])
  })

  it('does not come back within days under another hook', () => {
    const { script } = post({ cover, hook: 'ANOTHER HOOK', title: 'Another' })
    const c = { script, fact: 'x', threads: 'y' }
    expect(repeatProblems(c, [post({ cover })])).toContain('same_cover')
    const old = Array.from({ length: 9 }, (_, i) => post({}, i))
    expect(repeatProblems(c, [...old, post({ cover })])).not.toContain('same_cover')
  })
})

it('gives a strip another shape every day of a week', () => {
  const week = Array.from({ length: 7 }, (_, i) => shapeOf(`2027-01-1${i + 1}`, 'sky', 0))
  expect(new Set(week).size).toBe(SHAPES.length)
})

it('the first week follows the same rules: no first picture twice, hearts at most once a comic', () => {
  const keys = STARTER.map((s) => coverKey(s.post.script)).filter((k) => k !== null)
  expect(new Set(keys).size).toBe(keys.length)
  for (const s of STARTER)
    expect(JSON.stringify(s.post.script).split('"love"').length, s.post.script.hook).toBeLessThan(3)
})

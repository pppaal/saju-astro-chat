// The rules of the pictures: bubbles never lie on a face or on each other, letters stay large, texts are
// complete, and no script makes the stage fall over.
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

import { logger } from '@/lib/logger'
import { ART } from '@/lib/social/toon/art'
import { toonLayoutProblems, toonPictureCount } from '@/lib/social/toon/stage'
import { asideBoxes, faceOval, headBox, tips } from '@/lib/social/toon/stage/actors'
import { bottom, boxInOval, inside, right, touches } from '@/lib/social/toon/stage/geometry'
import { SIZES, solve } from '@/lib/social/toon/stage/layout'
import { BORN, YEARS, layoutPage, siteLine } from '@/lib/social/toon/stage/pages'
import { peopleSetups } from '@/lib/social/toon/stage/people'
import { blockHeight, breaks, cleanText, textWidth } from '@/lib/social/toon/stage/text'
import { TOON_ANIMALS, TOON_WHO, type ToonStrip } from '@/lib/social/toon/types'
import { animalOfYear } from '@/lib/social/toon/writer/brief'
import { TOON_EXAMPLES } from '@/lib/social/toon/writer/examples'
import { diceOf, randomPanel, randomScript, words } from './randomScripts'

const NOW = new Date('2027-01-05T12:00:00Z')
const AREA = { x: 31, y: 31, w: 738, h: 938 }

describe('characters', () => {
  it('has a drawing for everybody the writer may name', () => {
    expect(Object.keys(ART).sort()).toEqual([...TOON_WHO].sort())
  })
})

describe('bubbles', () => {
  const d = diceOf(11)
  const panels = Array.from({ length: 400 }, () => randomPanel(d)).filter(
    (p) => p.scene === 'stage'
  )

  it('keeps faces, bubbles and the panel apart, in the order of the lines', () => {
    let solved = 0
    for (const p of panels) {
      if (p.scene !== 'stage') continue
      const r = solve({
        lines: p.lines,
        area: AREA,
        setups: peopleSetups(p.actors, AREA, { ceiling: 18 }),
      })
      if (r.problems.length) continue
      solved++
      expect(r.bubbles).toHaveLength(p.lines.length)
      r.bubbles.forEach((b, i) => {
        expect(inside(b.box, { x: 20, y: 20, w: 760, h: 960 })).toBe(true)
        for (const f of r.setup.figures) expect(boxInOval(b.box, faceOval(f))).toBe(false)
        // the words are all there and inside their bubble
        expect(b.block.lines.join(' ').toLowerCase()).toBe(
          cleanText(
            p.lines[i].voice === 'shout' ? 'shout' : 'talk',
            p.lines[i].text
          ).text.toLowerCase()
        )
        expect(b.block.w).toBeLessThan(b.box.w)
        expect(b.block.h).toBeLessThan(b.box.h)
        expect(b.block.size).toBeGreaterThanOrEqual(SIZES[SIZES.length - 1] * 0.88)
        r.bubbles.slice(i + 1).forEach((o) => {
          expect(touches(b.box, o.box)).toBe(false)
          // a later line is lower or further to the right
          expect(bottom(o.box) > b.box.y && (o.box.y > b.box.y || o.box.x > b.box.x)).toBe(true)
        })
      })
    }
    expect(solved).toBeGreaterThan(panels.length * 0.95)
  })

  it('never lets the dog speak for the Fool', () => {
    for (const face of ['grin', 'happy', 'shock'] as const) {
      const r = solve({
        lines: [{ who: 'fool', text: 'I own ONE shoe!' }],
        area: AREA,
        setups: peopleSetups([{ who: 'fool', face }], AREA, { ceiling: 18 }),
      })
      const dog = asideBoxes(r.setup.figures[0])
      expect(dog.length).toBeGreaterThan(0)
      const [x, y] = r.bubbles[0].tail?.to ?? [0, 0]
      for (const b of dog) expect(touches(b, { x, y, w: 1, h: 1 })).toBe(false)
    }
  })

  it('points every tail at the one who speaks', () => {
    const r = solve({
      lines: [
        { who: 'rat', text: 'I have a coupon.' },
        { who: 'ox', text: 'It is from March.' },
      ],
      area: AREA,
      setups: peopleSetups(
        [
          { who: 'rat', face: 'smug' },
          { who: 'ox', face: 'deadpan' },
        ],
        AREA,
        { ceiling: 18 }
      ),
    })
    expect(r.problems).toEqual([])
    r.bubbles.forEach((b, i) => {
      const to = b.tail?.to ?? [0, 0]
      const near = (k: number): number =>
        Math.min(
          ...tips(r.setup.figures[k]).map((t) => Math.hypot(t.at[0] - to[0], t.at[1] - to[1]))
        )
      expect(near(i)).toBeLessThan(near(1 - i))
      expect(near(i)).toBeLessThan(140)
    })
  })
})

describe('people', () => {
  it('hangs the Hanged Man from the top edge', () => {
    const [first] = peopleSetups([{ who: 'hanged', face: 'calm' }], AREA, { ceiling: 18 })
    const f = first.figures[0]
    expect(f.y).toBeLessThan(headBox(f).y + headBox(f).h)
    expect(f.y).toBeLessThan(500)
  })
})

describe('letters', () => {
  it('measures real glyphs and never loses a word at a line break', () => {
    expect(textWidth('talk', 'iiii', 50)).toBeLessThan(textWidth('talk', 'MMMM', 50) / 2)
    expect(textWidth('shout', 'WAVE', 50)).toBeGreaterThan(0)
    expect(blockHeight('talk', 50, 2)).toBeGreaterThan(blockHeight('talk', 50, 1))
    const d = diceOf(3)
    for (let i = 0; i < 60; i++) {
      const text = cleanText('talk', words(d, 64)).text
      for (const lines of breaks('talk', text, 5)) expect(lines.join(' ')).toBe(text)
    }
  })

  it('draws typed quotes and dashes and names what it cannot draw', () => {
    expect(cleanText('talk', 'It’s “fine” …').lost).toEqual([])
    expect(cleanText('talk', 'ok 😀').lost.length).toBe(1)
  })
})

describe('address under the last picture', () => {
  it('follows the series and the calendar', () => {
    expect(siteLine('tarot', NOW)).toBe('destinypal.com/tarot/daily')
    expect(siteLine('sky', NOW)).toBe('destinypal.com/compatibility/free')
    expect(siteLine('animals', new Date('2027-02-06T12:00:00Z'))).toBe('destinypal.com/2027')
    expect(siteLine('animals', new Date('2027-02-08T12:00:00Z'))).toBe('destinypal.com/calendar')
  })
})

describe('birth years on the twelve', () => {
  it('are the years of that animal', () => {
    for (const who of TOON_ANIMALS) {
      const years = `${YEARS[who]}  ${BORN[who]}`.split(/\s+/).map(Number)
      expect(years).toHaveLength(6)
      for (const y of years) expect(animalOfYear(y), String(y)).toBe(who)
    }
  })
})

describe('whole scripts', () => {
  it('has nothing to complain about in the examples of the writer', () => {
    for (const e of TOON_EXAMPLES) expect(toonLayoutProblems(e.script, NOW)).toEqual([])
  })

  it('counts the cover as the first picture', () => {
    const count = (format: string): number[] =>
      TOON_EXAMPLES.filter((e) => e.script.format === format).map((e) => toonPictureCount(e.script))
    for (const e of TOON_EXAMPLES)
      if (e.script.format === 'strip')
        expect(toonPictureCount(e.script)).toBe(e.script.panels.length + 1)
    expect(count('spot').every((n) => n === 1)).toBe(true)
    expect(count('pick').every((n) => n === 4)).toBe(true)
  })

  it('gives the same picture for the same script', () => {
    const s = TOON_EXAMPLES[0].script
    expect(layoutPage(s, 1, { now: NOW })).toEqual(layoutPage(s, 1, { now: NOW }))
  })

  it('never throws: 200 made-up scripts, few of them with a problem', () => {
    const d = diceOf(7)
    let bad = 0
    for (let i = 0; i < 200; i++) {
      const problems = toonLayoutProblems(randomScript(d), NOW)
      expect(problems.every((p) => /^picture \d+: \S/.test(p))).toBe(true)
      if (problems.length) bad++
    }
    expect(logger.error).not.toHaveBeenCalled()
    expect(bad).toBeLessThan(20)
  }, 180_000)

  it('says which picture has a word that cannot fit', () => {
    const s: ToonStrip = {
      format: 'strip',
      series: 'animals',
      title: 'Too long',
      hook: 'HELLO',
      panels: [
        {
          scene: 'stage',
          ground: 'cream',
          actors: [{ who: 'pig', face: 'happy' }],
          lines: [{ who: 'pig', text: 'Donau'.repeat(12) }],
        },
      ],
    }
    expect(toonLayoutProblems(s, NOW).join()).toMatch(/^picture 2: /)
    expect(right(AREA)).toBeLessThan(800)
  })
})

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * The page of the year: a day with something to do keeps its own colour, whatever stretch it lies in.
 * A stretch that outweighs it leaves light numbers on a pale ground, on the days that matter most.
 */

const CSS = readFileSync('src/components/twoReports/report.module.css', 'utf8').replace(
  /\/\*[\s\S]*?\*\//g,
  ''
)

/** Every rule that colours the ground, with the classes and attributes that give it its weight. */
const grounds = (attribute: string) =>
  [...CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .map(([, selector, body]) => ({ selector: selector.trim(), body }))
    .filter(({ selector, body }) => selector.includes(attribute) && /background/.test(body))
    .map(({ selector }) => {
      const counted = selector.replace(/:where\((?:[^()]|\([^()]*\))*\)/g, '')
      const one = counted.replace(/:is\([^()]*\)/g, '.one')
      return { selector, weight: one.match(/\[[^\]]+\]|\.[\w-]+/g)?.length ?? 0 }
    })

describe('the days of the year on one page', () => {
  it('a day with something to do is never paler because of the stretch behind it', () => {
    const days = grounds('[data-tone=').filter(({ selector }) => selector.startsWith('.year span'))
    const stretches = grounds('[data-in~=')
    expect(days.length).toBeGreaterThanOrEqual(2)
    expect(stretches.length).toBeGreaterThanOrEqual(3)
    // Each day rule also names the element (span), so the same count is enough to win.
    const lightest = Math.min(...days.map(({ weight }) => weight))
    expect(stretches.filter(({ weight }) => weight > lightest)).toEqual([])
  })

  it('draws each kind of picked day in its own way, on the months and in the list', () => {
    const look = (kind: string, where: string) =>
      [...CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
        .filter(
          ([, selector]) => selector.includes(`[data-day='${kind}']`) && selector.includes(where)
        )
        .map(([, , body]) => body.trim())
        .join()
    for (const where of ['.year', '.key']) {
      const looks = ['work', 'money', 'talk'].map((kind) => look(kind, where))
      expect(looks.every(Boolean)).toBe(true)
      expect(new Set(looks).size).toBe(3)
    }
  })
})

/**
 * The window for too few credits on a small screen: large letters, a narrow phone, or a phone on its side.
 *
 * The layer behind the window scrolls, and the window is centred by its margins. Centring it with align-items would
 * push its upper end, with the button that closes it, out of reach. In the card of the first-purchase pack the button
 * goes below the text when it does not fit beside the longest word. Real sizes are looked at in a browser; this test
 * only keeps the rules in place.
 */
import fs from 'node:fs'
import path from 'node:path'
import postcss, { type AtRule, type Declaration, type Rule } from 'postcss'
import { describe, expect, it } from 'vitest'

const FILE = 'src/components/ui/CreditDepletedModal.module.css'

interface Found {
  /** The size of screen for which the rule is meant; empty for every size. */
  screen: string
  value: string
}

/** Every value that the stylesheet gives to a property of one class. */
function valuesOf(selector: string, prop: string): Found[] {
  const found: Found[] = []
  const css = postcss.parse(fs.readFileSync(path.resolve(process.cwd(), FILE), 'utf8'))
  css.walkRules((rule: Rule) => {
    if (!rule.selectors.includes(selector)) return
    const screen = rule.parent?.type === 'atrule' ? (rule.parent as AtRule).params : ''
    rule.walkDecls(prop, (decl: Declaration) => {
      found.push({ screen, value: decl.value })
    })
  })
  return found
}

describe('a window that is higher than the screen', () => {
  it('can be scrolled, whatever the size of the screen', () => {
    expect(valuesOf('.overlay', 'overflow-y')).toEqual([{ screen: '', value: 'auto' }])
  })

  it('starts at its upper end: only its margins centre it', () => {
    expect(valuesOf('.overlay', 'align-items')).toEqual([])
    const margins = valuesOf('.modal', 'margin')
    expect(margins.map((m) => m.screen)).toContain('')
    for (const { value } of margins) expect(value.split(' ')[0]).toBe('auto')
  })
})

describe('the card of a pack on a narrow screen', () => {
  it('puts its button below the text when both do not fit side by side', () => {
    expect(valuesOf('.starterBody', 'flex-wrap')).toEqual([{ screen: '', value: 'wrap' }])
  })

  it('never makes the text narrower than its longest word', () => {
    expect(valuesOf('.starterInfo', 'min-width')).toEqual([{ screen: '', value: 'min-content' }])
  })

  it('keeps the label in the middle of the upper edge, so that it stays off the name when the letters grow', () => {
    expect(valuesOf('.starterBadge', 'top')).toEqual([{ screen: '', value: '0' }])
    expect(valuesOf('.starterBadge', 'transform')).toEqual([
      { screen: '', value: 'translateY(-50%)' },
    ])
  })
})

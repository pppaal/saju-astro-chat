/**
 * The window for too few credits on a small screen: large letters, a narrow phone, or a phone on its side.
 *
 * The layer behind the window scrolls, and the window is centred by its margins. Centring it with align-items would
 * push its upper end, with the button that closes it, out of reach. In the card of the first-purchase pack the button
 * stands below the text on a phone, and on any screen when both do not fit side by side. The card of any other pack is
 * a button itself and is as high as the place that is kept for the first-purchase pack, so nothing jumps when that pack
 * comes late. Real sizes are looked at in a browser; this test only keeps the rules in place.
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

/** Every value that a stylesheet gives to a property under one selector. */
function valuesOf(selector: string, prop: string, file = FILE): Found[] {
  const found: Found[] = []
  const css = postcss.parse(fs.readFileSync(path.resolve(process.cwd(), file), 'utf8'))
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

describe('the card of a pack that is a button, on a phone', () => {
  // The rule for all buttons on a phone. It binds as strongly as three classes and one element.
  const TOUCH_RULE = 'button:not(.btn-primary):not(.btn-ghost):not(.btn-soft)'
  const CARD = '.packOffer'.repeat(4)

  it.each([
    ['min-height', 'var(--offer-height, 0)'],
    ['padding', '14px 16px 13px'],
  ])('keeps its own %s', (prop, value) => {
    expect(valuesOf(TOUCH_RULE, prop, 'src/app/globals.css')).toHaveLength(1)
    expect(valuesOf(CARD, prop)).toEqual([{ screen: '', value }])
  })

  it('is as high as the place that is kept for the first-purchase pack', () => {
    expect(valuesOf('.offerPlace', 'min-height')).toEqual([
      { screen: '', value: 'var(--offer-height)' },
    ])
  })

  // One width decides both. A width at which a font happens to fit would differ from font to font.
  it('grows at the width at which the button of the first-purchase pack goes below the text', () => {
    const phone = '(max-width: 480px)'
    expect(valuesOf('.starterButton', 'flex-basis')).toEqual([{ screen: phone, value: '100%' }])
    expect(valuesOf('.offerPlace', '--offer-height')).toEqual([
      { screen: '', value: '89px' },
      { screen: phone, value: '127px' },
    ])
  })
})

// The card at the lower edge (cookie question, "own icon", daily line). How high it stands on which
// screen is measured in a browser (e2e/consent-banner-overlap.spec.ts). Here: whatever the screen,
// its text is never hidden or tiny, and saying no is never harder than saying yes.

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import postcss, { type AtRule, type Rule } from 'postcss'
import { describe, expect, it } from 'vitest'

interface FlatRule {
  selector: string
  media: string
  decls: Record<string, string>
}

const rulesOf = (file: string): FlatRule[] => {
  const rules: FlatRule[] = []
  const css = readFileSync(resolve(process.cwd(), 'src/components/site', file), 'utf8')
  postcss.parse(css).walkRules((rule: Rule) => {
    const decls: Record<string, string> = {}
    rule.walkDecls((decl) => {
      decls[decl.prop] = decl.value
    })
    const parent = rule.parent as AtRule | undefined
    rules.push({
      selector: rule.selector,
      media: parent?.type === 'atrule' ? parent.params : '',
      decls,
    })
  })
  return rules
}

const card = rulesOf('EdgeCard.module.css')
const site = rulesOf('site.module.css')

describe('the card at the lower edge', () => {
  it('stays at the lower edge on phones, against the rule that stretches every dialog', () => {
    const base = card.find((rule) => rule.selector === '.card.card' && !rule.media)
    expect(base?.decls).toMatchObject({ position: 'fixed', top: 'auto', 'overflow-y': 'auto' })
    expect(base?.decls.bottom).toContain('safe-area-inset-bottom')
    expect(base?.decls['max-height']).toBe('calc(100dvh - 24px)')
  })

  it('never hides, clips or shrinks its text, on no screen size', () => {
    for (const { selector, media, decls } of card) {
      const where = `${selector} ${media}`
      expect(decls.display, where).not.toBe('none')
      expect(decls.visibility, where).toBeUndefined()
      expect(decls['-webkit-line-clamp'], where).toBeUndefined()
      expect(decls['text-overflow'], where).toBeUndefined()
      expect(decls.overflow, where).toBeUndefined()
      if (decls['font-size']) {
        // 16 px, or the 14 px of a legal line on a low screen.
        expect(['var(--site-text-small)', 'var(--site-text-legal)'], where).toContain(
          decls['font-size']
        )
      }
    }
  })

  it('draws both answers in the same size, large enough for a thumb', () => {
    // Only .answers itself has rules: nothing in the card speaks to one of the two buttons.
    const answers = card.filter((rule) => rule.selector.includes('answers'))
    expect(answers.length).toBeGreaterThan(1)
    for (const rule of answers) expect(rule.selector).toMatch(/\.answers$/)
    expect(answers.find((rule) => !rule.media)?.decls).toMatchObject({
      display: 'grid',
      'grid-auto-columns': '1fr',
    })
    const compact = site.filter((rule) => rule.selector.startsWith('.buttonCompact'))
    expect(compact).toHaveLength(1)
    expect(parseInt(compact[0].decls['min-height'], 10)).toBeGreaterThanOrEqual(44)
  })
})

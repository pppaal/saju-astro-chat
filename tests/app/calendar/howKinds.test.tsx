/**
 * /calendar/how names all thirteen kinds of days by a small picture each, in the order of the rules, with
 * the names the calendar itself uses.
 */
import { render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { kindName } from '@/lib/calendar-engine/plain/dayKinds'
import { KIND_IDS } from '@/lib/calendar-engine/plain/dayKindRules'
import { KindList } from '@/app/calendar/how/KindList'
import HowPage from '@/app/calendar/how/page'

vi.mock('@/i18n/server', () => ({ detectServerLocale: async () => 'en' }))

describe('the thirteen kinds on the page that explains the calendar', () => {
  it.each(['en', 'ko'] as const)('all of them, once, with their names (%s)', (locale) => {
    render(<KindList locale={locale} />)
    const items = within(screen.getByRole('list')).getAllByRole('listitem')
    expect(items.map((li) => li.textContent)).toEqual(
      KIND_IDS.map((k) => kindName(k, false, locale))
    )
    expect(items.map((li) => li.querySelector('[data-kind]')!.getAttribute('data-kind'))).toEqual([
      ...KIND_IDS,
    ])
    for (const li of items) {
      const img = li.querySelector('img')!
      // The name stands under it. No mark here: a kind is neither good nor hard.
      expect(img.getAttribute('alt')).toBe('')
      expect(img.getAttribute('src')).toMatch(/-small\.webp$/)
      expect(li.querySelector('[data-state="none"]')).toBeTruthy()
    }
  })

  it('stands under its own heading, before the text about the rules', async () => {
    const { container } = render(await HowPage())
    const heading = screen.getByRole('heading', { name: 'What each day is good for' })
    const list = container.querySelector('ul[data-kinds]')!
    expect(heading.nextElementSibling).toBe(list)
    expect(list.children).toHaveLength(13)
  })
})

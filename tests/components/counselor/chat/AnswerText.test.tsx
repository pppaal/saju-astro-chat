import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { AnswerText, langOf } from '@/components/counselor/chat/AnswerText'

const ANSWER = [
  '**You’re deep, fertile ground: quiet on the surface, feeling everything.**',
  '',
  '**How you love**',
  '',
  'You love **generously** and forgive early.',
  '',
  '- **March 2027**: warm',
  '- August 2027: slow',
  '',
  '| When | Love |',
  '| --- | --- |',
  '| Spring | warm |',
].join('\n')

describe('AnswerText', () => {
  it('sets the first line and the titles as headings under the answer', () => {
    render(<AnswerText text={ANSWER} locale="en" />)
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'You’re deep, fertile ground: quiet on the surface, feeling everything.',
      'How you love',
    ])
  })

  it('makes the answer in one line larger, also when a sentence of comfort stands before it', () => {
    const larger = (text: string) => {
      const { container, unmount } = render(<AnswerText text={text} locale="en" />)
      const found = [...container.querySelectorAll('h3')]
        .filter((h) => /opening/.test(h.className))
        .map((h) => h.textContent)
      unmount()
      return found
    }
    const answer = '**Yes, but not before April.**\n\n**Why now feels tight**\n\nYou carry a lot.'
    expect(larger(answer)).toEqual(['Yes, but not before April.'])
    expect(larger(`That sounds tiring, and it makes sense.\n\n${answer}`)).toEqual([
      'Yes, but not before April.',
    ])
    const long =
      'You are deep, fertile ground: quiet on the surface, feeling everything underneath, slow to trust, but once you do, you stay for good.'
    expect(larger(`**${long}**\n\nYou give a lot.`)).toEqual([long])
    expect(larger(`**${long}** You give a lot.`)).toEqual([])
    // A title behind a first paragraph is only a title, and so is a line behind a long one.
    expect(larger('You are patient.\n\n**How you love**\n\nSlowly.')).toEqual([])
    expect(larger(`${'You are patient. '.repeat(20)}\n\n${answer}`)).toEqual([])
  })

  it('draws bold words, a list and a table a screen reader can walk through', () => {
    const { container } = render(<AnswerText text={ANSWER} locale="en" />)
    expect(container.textContent).not.toMatch(/\*\*|\|/)
    expect(screen.getByText('generously').tagName).toBe('STRONG')
    expect(within(screen.getByRole('list')).getAllByRole('listitem')).toHaveLength(2)
    const table = within(screen.getByRole('group', { name: 'Table' })).getByRole('table')
    expect(within(table).getByRole('columnheader', { name: 'Love' })).toBeTruthy()
    expect(within(table).getByRole('rowheader', { name: 'Spring' })).toBeTruthy()
    expect(within(table).getByRole('cell', { name: 'warm' })).toBeTruthy()
  })

  it('tells the browser which language the answer is in, whatever the page is in', () => {
    const { container } = render(
      <AnswerText text="**겉은 고요한 사람이에요.** Venus도 도와줘요." locale="en" />
    )
    expect(container.firstElementChild?.getAttribute('lang')).toBe('ko')
    expect(langOf('You love early.')).toBe('en')
    expect(langOf('2027년 봄에 결혼해요')).toBe('ko')
  })

  it('writes signs of the sky out in words, and leaves the card mark of a tarot result away', () => {
    render(<AnswerText text={'🃏 **타로 리딩 결과** - One card\n\n♀ helps you.'} locale="en" />)
    expect(screen.getByText(/Venus|금성/)).toBeTruthy()
    expect(document.body.textContent).not.toContain('🃏')
  })

  it('opens a link in a new tab and says so, so the conversation stays', () => {
    render(<AnswerText text="See [the calendar](/calendar)." locale="en" />)
    const link = screen.getByRole('link', { name: 'the calendar (opens in a new tab)' })
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toContain('noopener')
  })

  it('waits with half a line while the answer is being written', () => {
    const { container, rerender } = render(
      <AnswerText text={'Calm.\n\n**How you'} locale="en" writing />
    )
    expect(container.textContent).toBe('Calm.')
    rerender(<AnswerText text={'Calm.\n\n**How you love**\n\nWarmly.'} locale="en" />)
    expect(container.textContent).toBe('Calm.How you loveWarmly.')
  })
})

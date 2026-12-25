import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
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

const nameOf = (one: Element, inside: Element) =>
  inside.querySelector(`[id="${one.getAttribute('aria-labelledby')}"]`)?.textContent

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
    const table = screen.getByRole('table', { name: 'How you love' })
    expect(within(table).getByRole('columnheader', { name: 'Love' })).toBeTruthy()
    expect(within(table).getByRole('rowheader', { name: 'Spring' })).toBeTruthy()
    expect(within(table).getByRole('cell', { name: 'warm' })).toBeTruthy()
    // It fits the width, so nobody has to stop at it with the keyboard.
    expect(screen.queryByRole('group')).toBeNull()
  })

  it('lets a table with more than three columns move sideways, with the keyboard too', () => {
    render(
      <AnswerText text={'| A | B | C | D |\n| - | - | - | - |\n| 1 | 2 | 3 | 4 |'} locale="en" />
    )
    expect(screen.getByRole('group', { name: 'Table' }).tabIndex).toBe(0)
  })

  it('calls a table by the title that stands above it, also in another language than the page', () => {
    const table = '| 때 | 일 | 돈 | 할 일 |\n| - | - | - | - |\n| 봄 | 바빠요 | 들어와요 | 쉬기 |'
    const text = `# 네, 봄에 하세요.\n\n${table}\n\n## 2027년 여름\n\n날짜예요.\n\n${table}\n\n### 대출\n\n${table}`
    for (const withParts of [false, true]) {
      const { container, unmount } = render(
        <AnswerText text={text} locale="en" withParts={withParts} />
      )
      const names = ['네, 봄에 하세요.', '2027년 여름', '대출']
      expect(screen.getAllByRole('table').map((one) => nameOf(one, container))).toEqual(names)
      expect(screen.getAllByRole('group').map((one) => nameOf(one, container))).toEqual(names)
      unmount()
    }
    // Without a title above it, it is called what it is, in the language it is written in.
    render(<AnswerText text={table} locale="en" />)
    expect(screen.getByRole('group', { name: '표' })).toBeTruthy()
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

  it('marks the words of the page inside an answer in another language', () => {
    render(<AnswerText text="봄이 좋아요. [달력](/calendar)을 보세요." locale="en" />)
    expect(screen.getByText('(opens in a new tab)').getAttribute('lang')).toBe('en')
    expect(screen.getByRole('link').getAttribute('lang')).toBeNull()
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

describe('the list of the parts of a long answer', () => {
  const part = (n: number) => `## Part ${n}\n\nWords.\n\n### Inside ${n}\n\nMore.\n\n`
  const answer = (parts: number) =>
    `# Yes, in spring.\n\nWell.\n\n${Array.from({ length: parts }, (_, i) => part(i + 1)).join('')}`
  const list = () => screen.queryByRole('navigation', { name: 'In this answer' })
  const draw = (text: string, writing = false) => (
    <AnswerText text={text} locale="en" writing={writing} withParts />
  )

  it('stands folded between the beginning and the first part, with the titles of the parts only', () => {
    const { container } = render(draw(answer(4)))
    const nav = list() as HTMLElement
    expect(nav.querySelector('details')?.open).toBe(false)
    expect([...nav.querySelectorAll('a')].map((a) => a.textContent)).toEqual([
      'Part 1',
      'Part 2',
      'Part 3',
      'Part 4',
    ])
    expect(nav.previousElementSibling?.textContent).toBe('Well.')
    expect(nav.nextElementSibling?.textContent).toBe('Part 1')
    expect(container.querySelectorAll('h4')).toHaveLength(4)
  })

  it('is there from four parts on, and only where it is asked for', () => {
    const { unmount } = render(draw(answer(3)))
    expect(list()).toBeNull()
    unmount()
    render(<AnswerText text={answer(4)} locale="en" />)
    expect(list()).toBeNull()
  })

  it('says in the language of the page what it is, and the titles in that of the answer', () => {
    const korean = Array.from({ length: 4 }, (_, i) => `## ${i + 1}월의 일\n\n천천히 하세요.\n\n`)
    render(draw(`# 네, 봄에 하세요.\n\n${korean.join('')}`))
    const nav = list() as HTMLElement
    const langAt = (element: Element | null) => element?.closest('[lang]')?.getAttribute('lang')
    expect(langAt(nav)).toBe('en')
    expect(langAt(within(nav).getByText('In this answer'))).toBe('en')
    expect(langAt(within(nav).getByText('1월의 일'))).toBe('ko')
  })

  it('goes to a part and leaves the address as it is', () => {
    render(draw(answer(4)))
    const title = screen.getByRole('heading', { name: 'Part 3' })
    title.scrollIntoView = vi.fn()
    fireEvent.click(within(list() as HTMLElement).getByText('Part 3'))
    expect(title.scrollIntoView).toHaveBeenCalledWith({ block: 'start' })
    expect(document.activeElement).toBe(title)
    expect(window.location.hash).toBe('')
  })

  it('comes in together with the first part while the answer is written, and then stays', () => {
    const { rerender } = render(draw('# Yes, in spring.\n\nWell.\n\n## Part', true))
    expect(list()).toBeNull()
    rerender(draw('# Yes, in spring.\n\nWell.\n\n## Part 1\n\nWor', true))
    expect(list()?.nextElementSibling?.textContent).toBe('Part 1')
    rerender(draw(answer(2), true))
    expect(list()?.querySelectorAll('a')).toHaveLength(2)
    rerender(draw(answer(2)))
    expect(list()).toBeTruthy()
  })
})

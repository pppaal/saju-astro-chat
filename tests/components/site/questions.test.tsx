/** The parts of About and the FAQ: questions that fold, points with a drawing, a list of prices. */
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { Points } from '@/components/site/Points'
import { PriceList } from '@/components/site/PriceList'
import { Questions, questionsForSearch, type Question } from '@/components/site/Questions'
import { axe } from '../../a11y/axe-helper'
import { questionsOnPage } from '../../helpers/sitePage'

afterEach(cleanup)

const questions: Question[] = [
  {
    id: 'cost',
    title: 'What does it cost?',
    answer: [
      'Most of it is free. See the [prices](/pricing), or [write to us](mailto:a@example.com).',
      ['A question: 1 credit.', 'A [calendar](/calendar): free', 'Nothing else'],
    ],
  },
  { title: 'Is it (really) free?', answer: ['Yes [no, wait]. It is.'] },
]

describe('Questions', () => {
  it('shows paragraphs, lists and links, closed until someone opens them', async () => {
    const { container } = render(<Questions items={questions} />)
    const [first] = container.querySelectorAll('details')
    expect(first.id).toBe('cost')
    expect(first.open).toBe(false)
    expect(within(first).getByRole('heading', { level: 3 })).toHaveTextContent('What does it cost?')
    expect(screen.getByRole('link', { name: 'prices' })).toHaveAttribute('href', '/pricing')
    expect(screen.getByRole('link', { name: 'write to us' })).toHaveAttribute(
      'href',
      'mailto:a@example.com'
    )
    expect([...first.querySelectorAll('li')].map((li) => li.textContent)).toEqual([
      'A question: 1 credit.',
      'A calendar: free',
      'Nothing else',
    ])
    expect((await axe(container)).violations).toEqual([])
  })

  it('gives search engines exactly the words on the page, in one line that reads well', () => {
    const { container } = render(<Questions items={questions} />)
    expect(questionsForSearch(questions)).toEqual(questionsOnPage(container))
    expect(questionsForSearch(questions)[0].answer).toBe(
      'Most of it is free. See the prices, or write to us. A question: 1 credit. A calendar: free; Nothing else.'
    )
  })
})

describe('PriceList', () => {
  it('is a list of names and prices, and only a row with a page is a link', async () => {
    const { container } = render(
      <PriceList
        items={[
          { href: '/calendar', label: 'Your good days', price: 'Free' },
          { label: 'A question', price: '1 credit' },
        ]}
      />
    )
    expect(screen.getAllByRole('term').map((el) => el.textContent)).toEqual([
      'Your good days',
      'A question',
    ])
    expect(screen.getAllByRole('definition').map((el) => el.textContent)).toEqual([
      'Free',
      '1 credit',
    ])
    expect(screen.getAllByRole('link').map((el) => el.getAttribute('href'))).toEqual(['/calendar'])
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('Points', () => {
  it('is an ordered list with a headline each, and its drawings say nothing to a screen reader', async () => {
    const { container } = render(
      <Points
        items={[
          { art: 'wheel', title: 'First', text: 'One.' },
          { art: 'scales', title: 'Second', text: 'Two.' },
        ]}
      />
    )
    expect(container.querySelectorAll('ol > li')).toHaveLength(2)
    expect(screen.getAllByRole('heading', { level: 3 }).map((el) => el.textContent)).toEqual([
      'First',
      'Second',
    ])
    expect(screen.queryAllByRole('img')).toEqual([])
    expect((await axe(container)).violations).toEqual([])
  })
})

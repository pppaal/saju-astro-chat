/** The parts for pages people come to read, and form fields. */
import { cleanup, render, screen, within } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const yearReport = vi.hoisted(() => ({ on: true }))
vi.mock('@/lib/destiny/yearReport/config', async (original) => ({
  ...(await original<typeof import('@/lib/destiny/yearReport/config')>()),
  isYearReportEnabled: () => yearReport.on,
}))
vi.mock('next/link', async (original) => {
  const { default: Link } = await original<typeof import('next/link')>()
  return {
    default: (props: ComponentProps<typeof Link>) => (
      <Link data-prefetch={String(props.prefetch)} {...props} />
    ),
  }
})

import { animalArt } from '@/components/site/animalArt'
import { Article, Facts, Verdict } from '@/components/site/Article'
import { ButtonLink } from '@/components/site/Button'
import { SelectField, TextField } from '@/components/site/Field'
import { NameList } from '@/components/site/NameList'
import { NextStep } from '@/components/site/NextStep'
import { NEXT_STEPS, type NextStepTopic } from '@/components/site/nextSteps'
import { ReadList } from '@/components/site/ReadList'
import { ANIMAL_SLUG_ORDER } from '@/lib/fortune/findAnimal'

// What /2027 sells while TWO_REPORTS is off, whatever the shell says.
delete process.env.TWO_REPORTS

afterEach(() => {
  cleanup()
  yearReport.on = true
})

describe('NextStep', () => {
  it('is one titled region with one button and what it costs', () => {
    for (const topic of Object.keys(NEXT_STEPS) as NextStepTopic[]) {
      for (const locale of ['en', 'ko'] as const) {
        const { title, button, note } = NEXT_STEPS[topic][locale]
        render(<NextStep topic={topic} locale={locale} />)
        const step = within(screen.getByRole('region', { name: title }))
        expect(step.getByRole('heading', { level: 2 }).textContent).toBe(title)
        expect(step.getAllByRole('link')).toHaveLength(1)
        expect(step.getByRole('link', { name: button }).getAttribute('href')).toBe(
          NEXT_STEPS[topic].href
        )
        expect(step.getByText(note)).toBeTruthy()
        cleanup()
      }
    }
  })

  it('never leads to the page about the year ahead while that is switched off', () => {
    yearReport.on = false
    render(<NextStep topic="year" locale="en" />)
    expect(screen.getByRole('link').getAttribute('href')).toBe('/calendar')
  })

  it('takes the words of the page, and a quieter second way', () => {
    render(
      <NextStep topic="match" locale="en" text="Why here." also={{ href: '/free', label: 'All' }} />
    )
    expect(screen.getByText('Why here.')).toBeTruthy()
    expect(screen.queryByText(NEXT_STEPS.match.en.text)).toBeNull()
    expect(screen.getByRole('link', { name: 'All' }).getAttribute('href')).toBe('/free')
  })
})

describe('Article', () => {
  it('puts the text first, then the next step, then the rest', () => {
    const { container } = render(
      <Article next={<p>next</p>} more={<p>more</p>}>
        <p>text</p>
      </Article>
    )
    expect(container.textContent).toBe('textnextmore')
    expect(container.querySelector('article')?.textContent).toBe('text')
  })

  it('joins small facts, and keeps the dots of a verdict from screen readers', () => {
    const { container } = render(
      <>
        <Facts items={['Blog', 'June 11, 2026', '3 min read']} />
        <Verdict value={4}>Today: Good</Verdict>
      </>
    )
    const line = container.querySelector('p')!
    expect(line.textContent).toBe('Blog · June 11, 2026 · 3 min read')
    // A dot belongs to the fact after it, so a line that wraps never ends with one.
    expect([...line.children].map((fact) => fact.textContent)).toEqual([
      'Blog',
      '· June 11, 2026',
      '· 3 min read',
    ])
    const meter = container.querySelector('[aria-hidden]')!
    expect(meter.children).toHaveLength(5)
    expect(meter.querySelectorAll('[data-full]')).toHaveLength(4)
  })
})

describe('lists', () => {
  it('name what a row leads to, with the heading level of the place they stand in', () => {
    const items = [{ href: '/fortune/rat', title: 'Rat', facts: 'Good', text: 'A day.' }]
    const { rerender } = render(<ReadList items={items} />)
    const row = () => screen.getByRole('link', { name: 'Rat' })
    expect(row().getAttribute('href')).toBe('/fortune/rat')
    expect(row().closest('h3')).toBeTruthy()
    rerender(<ReadList items={items} as="h2" />)
    expect(row().closest('h2')).toBeTruthy()
    rerender(<NameList items={[{ href: '/blog/a', label: 'Gapja', note: 'Wood Rat' }]} />)
    expect(screen.getByRole('link').textContent).toBe('Gapja Wood Rat')
  })

  it('ask the server for nothing before a tap when there are many short names', () => {
    render(<ReadList items={[{ href: '/calendar', title: 'Calendar', text: 'Your days.' }]} />)
    expect(screen.getByRole('link').getAttribute('data-prefetch')).toBe('undefined')
    cleanup()
    render(<NameList items={[{ href: '/blog/a', label: 'Gapja' }]} />)
    expect(screen.getByRole('link').getAttribute('data-prefetch')).toBe('false')
  })

  it('leave the page alone that brings font rules from Google, until somebody opens it', () => {
    render(<ButtonLink href="/integrated-report">See who you are</ButtonLink>)
    expect(screen.getByRole('link').getAttribute('data-prefetch')).toBe('false')
  })
})

describe('animalArt', () => {
  it('has a drawing for each of the twelve, a goat for the sheep, and nothing else', () => {
    expect(ANIMAL_SLUG_ORDER.map(animalArt).every(Boolean)).toBe(true)
    expect(animalArt('sheep')).toBe('goat')
    expect(animalArt('cat')).toBeUndefined()
  })
})

describe('fields', () => {
  it('are named by the label and explained by the hint', () => {
    render(<TextField label="Email" hint="Only for the receipt." />)
    const field = screen.getByRole('textbox', { name: 'Email' })
    expect(field).toHaveAccessibleDescription('Only for the receipt.')
    expect(field.getAttribute('aria-invalid')).toBeNull()
  })

  it('say what is wrong at once, instead of the hint', () => {
    render(<TextField label="Email" hint="Only for the receipt." error="That isn’t an email." />)
    expect(screen.getByRole('alert').textContent).toBe('That isn’t an email.')
    const field = screen.getByRole('textbox', { name: 'Email' })
    expect(field).toHaveAccessibleDescription('That isn’t an email.')
    expect(field.getAttribute('aria-invalid')).toBe('true')
    expect(screen.queryByText('Only for the receipt.')).toBeNull()
  })

  it('keep an id the page gives them', () => {
    render(
      <SelectField id="year" label="Birth year" defaultValue="1990">
        <option value="1990">1990</option>
      </SelectField>
    )
    expect(screen.getByRole('combobox', { name: 'Birth year' }).id).toBe('year')
  })
})

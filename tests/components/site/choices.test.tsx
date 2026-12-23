/** The parts of the price page: packs, a box to tick, folds the page controls itself, the last sheet. */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { usePathname } from 'next/navigation'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AccordionRow, AccordionRows } from '@/components/site/Accordion'
import { Button } from '@/components/site/Button'
import { Dialog } from '@/components/site/Dialog'
import { TickField } from '@/components/site/Field'
import { Pack, PackList } from '@/components/site/PackList'
import { SitePage } from '@/components/site/SitePage'
import { StepSheet } from '@/components/site/StepSheet'
import { axe } from '../../a11y/axe-helper'

vi.mock('next/navigation', () => ({ usePathname: vi.fn(() => '/pricing') }))
vi.mock('next-auth/react', () => ({
  useSession: vi.fn(() => ({ data: null, status: 'unauthenticated', update: vi.fn() })),
}))

afterEach(cleanup)

describe('PackList', () => {
  const list = (
    <PackList>
      <Pack
        id="small"
        name="Small"
        amount={5}
        unit="credits"
        rate="per credit $1.00"
        price="$5.00"
        priceNote="Tax included"
      >
        <Button aria-describedby="small">Buy</Button>
      </Pack>
      <Pack
        id="big"
        name="Big"
        mark="Popular"
        amount={12}
        unit="credits"
        rate="per credit $0.50"
        price="$6.00"
        priceNote="Tax included"
      >
        <Button aria-describedby="big">Buy</Button>
      </Pack>
    </PackList>
  )

  it('is a list with a title, an amount, a price and a button in every row', () => {
    render(list)
    const rows = within(screen.getByRole('list')).getAllByRole('listitem')
    expect(rows.map((row) => row.textContent)).toEqual([
      'Small5 creditsper credit $1.00$5.00Tax includedBuy',
      'BigPopular12 creditsper credit $0.50$6.00Tax includedBuy',
    ])
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Small',
      'Big',
    ])
  })

  it('lets every button say which pack it is for', () => {
    render(list)
    const buttons = screen.getAllByRole('button', { name: 'Buy' })
    expect(buttons[0]).toHaveAccessibleDescription('Small')
    expect(buttons[1]).toHaveAccessibleDescription('Big')
  })

  it('has no accessibility problems', async () => {
    const { container } = render(<main>{list}</main>)
    const { violations } = await axe(container, { rules: { 'heading-order': { enabled: false } } })
    expect(violations).toEqual([])
  })
})

describe('AccordionRow', () => {
  function Rows() {
    const [open, setOpen] = useState<number | null>(null)
    return (
      <AccordionRows>
        {['One', 'Two'].map((title, i) => (
          <AccordionRow
            key={title}
            id={`q${i}`}
            answerId={`a${i}`}
            title={title}
            open={open === i}
            onToggle={() => setOpen(open === i ? null : i)}
          >
            <p>{`Answer ${title}`}</p>
          </AccordionRow>
        ))}
      </AccordionRows>
    )
  }

  it('opens the one that is tapped, closes the other, and says so', () => {
    render(<Rows />)
    const [one, two] = screen.getAllByRole('button')
    const state = () => [one, two].map((b) => b.getAttribute('aria-expanded'))
    expect(state()).toEqual(['false', 'false'])
    expect(screen.queryByRole('region')).toBeNull()

    fireEvent.click(one)
    expect(state()).toEqual(['true', 'false'])
    expect(screen.getByRole('region', { name: 'One' }).textContent).toBe('Answer One')
    expect(one.getAttribute('aria-controls')).toBe('a0')

    fireEvent.click(two)
    expect(state()).toEqual(['false', 'true'])
    fireEvent.click(two)
    expect(state()).toEqual(['false', 'false'])
  })

  it('keeps closed answers in the page for search engines', () => {
    render(<Rows />)
    expect(document.getElementById('a1')?.textContent).toBe('Answer Two')
    expect(document.getElementById('a1')?.hidden).toBe(true)
  })
})

describe('TickField', () => {
  it('is one real box with its words, empty until somebody ticks it', () => {
    const onChange = vi.fn()
    render(<TickField onChange={onChange}>I agree</TickField>)
    const box = screen.getByRole('checkbox', { name: 'I agree' })
    expect(box).not.toBeChecked()
    fireEvent.click(screen.getByText('I agree'))
    expect(box).toBeChecked()
    expect(onChange).toHaveBeenCalledTimes(1)
  })
})

describe('Dialog with a cross', () => {
  it('closes with it, and has none unless a page asks', () => {
    const onClose = vi.fn()
    const { rerender } = render(<Dialog title="Mail" actions={null} onClose={onClose} />)
    expect(screen.queryByRole('button')).toBeNull()
    rerender(<Dialog title="Mail" actions={null} onClose={onClose} cross="Close" />)
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

describe('StepSheet', () => {
  it('is a titled region with one main way and a quieter one', () => {
    render(
      <StepSheet
        title="Start"
        text="Try it."
        button={{ href: '/integrated-report', label: 'Go' }}
        also={{ href: '/about', label: 'More' }}
      />
    )
    const sheet = within(screen.getByRole('region', { name: 'Start' }))
    expect(sheet.getAllByRole('link').map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      ['Go', '/integrated-report'],
      ['More', '/about'],
    ])
  })
})

describe('SitePage title', () => {
  it('keeps a hyphenated word on one line without changing the words', () => {
    vi.mocked(usePathname).mockReturnValue('/pricing')
    render(<SitePage locale="en" title="Simple, Pay-As-You-Go Pricing" action={null} bare />)
    const h1 = screen.getByRole('heading', { level: 1, name: 'Simple, Pay-As-You-Go Pricing' })
    expect(h1.querySelector('span')?.textContent).toBe('Pay-As-You-Go')
    cleanup()
    render(<SitePage locale="en" title="Get in touch" action={null} bare />)
    expect(screen.getByRole('heading', { level: 1 }).innerHTML).toBe('Get in touch')
  })
})

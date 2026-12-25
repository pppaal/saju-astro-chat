import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'

const loaded = vi.hoisted(() => [] as string[])

vi.mock('@/components/destiny-map/InlineTarotModal', () => {
  loaded.push('tarot')
  return {
    default: ({ isOpen, initialConcern }: { isOpen: boolean; initialConcern: string }) => (
      <p data-testid="tarot">{isOpen ? initialConcern : 'closed'}</p>
    ),
  }
})
vi.mock('@/components/tarot/ClarifierCardModal', () => {
  loaded.push('card')
  return {
    default: ({ isOpen }: { isOpen: boolean }) => (
      <p data-testid="card">{isOpen ? 'open' : 'closed'}</p>
    ),
  }
})
vi.mock('@/app/compatibility/counselor/CompatChartModal', () => {
  loaded.push('chart')
  return {
    CompatChartModal: (chart: { open: boolean; cityUnknownB: boolean; timeUnknownB: boolean }) => (
      <p data-testid="chart">
        {chart.open ? `open ${chart.cityUnknownB} ${chart.timeUnknownB}` : 'closed'}
      </p>
    ),
  }
})

import { CompatCounselorModals } from '@/app/compatibility/counselor/CompatCounselorModals'

const PERSONS = [
  {
    name: 'Mia',
    date: '1992-04-08',
    time: '09:30',
    city: 'Austin',
    latitude: 30.2,
    longitude: -97,
  },
  { name: 'Noah', date: '1990-11-02', time: '00:00', city: '' },
]

function windows(open: { tarot?: boolean; card?: boolean; chart?: boolean } = {}) {
  return (
    <CompatCounselorModals
      locale="en"
      persons={PERSONS}
      showTarotModal={open.tarot ?? false}
      onCloseTarot={() => {}}
      onTarotComplete={() => {}}
      clarifierModalProps={{
        isOpen: open.card ?? false,
        onClose: () => {},
        onConfirm: () => {},
        lang: 'en',
      }}
      showChartModal={open.chart ?? false}
      onCloseChart={() => {}}
      person1Saju={null}
      person2Saju={null}
      person1Astro={null}
      person2Astro={null}
    />
  )
}

beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }))
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('the big windows of the couple chat', () => {
  it('come after the page, so the page does not carry them, and then stand ready', async () => {
    const { container } = render(windows())
    await act(() => vi.advanceTimersByTimeAsync(1000))
    expect(loaded).toEqual([])
    expect(container.textContent).toBe('')

    await act(() => vi.advanceTimersByTimeAsync(1500))
    await screen.findByTestId('chart')
    expect([...loaded].sort()).toEqual(['card', 'chart', 'tarot'])
    expect(container.textContent).toBe('closedclosedclosed')
  })

  it('open for a quick finger too, with what is known about the two', async () => {
    const { rerender } = render(windows({ chart: true }))
    // No city and '00:00' without a flag: both are unknown for the second person.
    expect((await screen.findByTestId('chart')).textContent).toBe('open true true')

    rerender(windows({ tarot: true }))
    expect(screen.getByTestId('tarot').textContent).toBe(
      'Mia and Noah — where is our relationship heading?'
    )
    expect(screen.getByTestId('chart').textContent).toBe('closed')

    rerender(windows({ card: true }))
    expect(screen.getByTestId('card').textContent).toBe('open')
    expect(screen.getByTestId('tarot').textContent).toBe('closed')
  })
})

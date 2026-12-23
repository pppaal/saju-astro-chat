/**
 * The page behind a shared life curve. The message asks "What's your life type?", so the page names the sender's type.
 * It never shows the year the sender was born, also when an older link still holds it.
 */
import { render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import type { LifeShareLinkPayload } from '@/lib/tarot/shareLink'

const row = vi.hoisted(() => ({ value: null as unknown }))
vi.mock('@/lib/tarot/shareLink', async (original) => ({
  ...(await original<typeof import('@/lib/tarot/shareLink')>()),
  getShareLink: async () => row.value,
  bumpShareViews: async () => 1,
}))
vi.mock('@/lib/metrics/index', () => ({ recordCounter: vi.fn() }))

import SharedReadingPage from '@/app/r/[token]/page'

const LIFE: LifeShareLinkPayload = {
  v: 1,
  kind: 'life',
  isKo: false,
  typeName: 'Late bloomer',
  headline: 'The real game starts at 58.',
  curve: [42, 48, 61, 66, 81, 66],
  axisLabels: ['0', '28', '56', '84'],
}

it.each([
  ['a new link', LIFE],
  [
    'an older link',
    { ...LIFE, rangeLabel: '1992–2076', axisLabels: ['1992', '2020', '2048', '2076'] },
  ],
])('%s says whose type it is, shows ages, and leads to the own curve', async (_, payload) => {
  row.value = payload
  render(await SharedReadingPage({ params: Promise.resolve({ token: 'made-up' }) }))
  expect(document.body).toHaveTextContent(/life type:?\s*Late bloomer/i)
  for (const mark of ['Birth', 'Age 28', 'Age 56', 'Age 84'])
    expect(screen.getByText(mark)).toBeInTheDocument()
  expect(document.body.textContent).not.toMatch(/1992|2020|2048|2076/)
  for (const way of screen.getAllByRole('link', { name: /^See your life curve free/ }))
    expect(way).toHaveAttribute('href', '/destiny?utm_source=share&utm_medium=life')
})

/**
 * The report's link. Safari allows sharing only right after a tap; when making the link used that tap up, the same link
 * and sentence go out with the next one.
 */
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

const apiFetch = vi.hoisted(() => vi.fn())
vi.mock('@/lib/api', () => ({ apiFetch }))
vi.mock('@/lib/metrics/trackFunnel', () => ({ trackFunnel: vi.fn() }))

import { ShareReportButton } from '@/components/report/integrated/viral/ShareReportButton'
import type { ViralSummary } from '@/components/report/integrated/viral/viralArchetype'

const press = (name: string) =>
  act(async () => {
    fireEvent.click(screen.getByRole('button', { name }))
  })

afterEach(() => {
  Object.defineProperty(navigator, 'share', { value: undefined, configurable: true })
})

it('sends two plain sentences, also when the browser wants a fresh tap', async () => {
  const refused = new DOMException('no user activation', 'NotAllowedError')
  const share = vi.fn().mockRejectedValueOnce(refused).mockResolvedValue(undefined)
  Object.defineProperty(navigator, 'share', { value: share, configurable: true, writable: true })
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: vi.fn().mockRejectedValue(refused) },
    configurable: true,
  })
  const url = 'https://destinypal.com/r/made-up'
  apiFetch.mockResolvedValue({ ok: true, json: async () => ({ data: { url } }) })
  const summary = {
    emoji: '',
    name: 'Slow River',
    oneLiner: 'You think first.',
    edgeLine: 'Then you think again.',
  } as ViralSummary

  render(<ShareReportButton summary={summary} name="" dateLabel="" isKo={false} />)
  await press('Share as link')
  expect(JSON.parse(apiFetch.mock.calls[0][1].body).oneLiner).toBe(
    'You think first. Then you think again.'
  )
  await press('Send the link')
  expect(share).toHaveBeenCalledTimes(2)
  expect(share.mock.calls[1]).toEqual(share.mock.calls[0])
  expect(share.mock.calls[1][0]).toMatchObject({ url })
})

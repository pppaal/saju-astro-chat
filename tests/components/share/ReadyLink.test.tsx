/**
 * Safari allows sharing and copying only right after a tap. When the tap was used up waiting for the link, the life,
 * report and invite buttons show the link and a button for the next tap, not a bare address in tiny letters.
 */
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const apiFetch = vi.hoisted(() => vi.fn())
vi.mock('@/lib/api', () => ({ apiFetch }))
vi.mock('@/lib/metrics/trackFunnel', () => ({ trackFunnel: vi.fn() }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ status: 'authenticated' }) }))
const copyToClipboard = vi.hoisted(() => vi.fn())
vi.mock('@/lib/utils/clipboard', () => ({ copyToClipboard }))

import { ShareLifeButton } from '@/components/calendar/ShareLifeButton'
import { ReferralInviteButton } from '@/components/referral/ReferralInviteButton'
import { ShareReportButton } from '@/components/report/integrated/viral/ShareReportButton'
import type { ViralSummary } from '@/components/report/integrated/viral/viralArchetype'

const refused = () => new DOMException('no user activation', 'NotAllowedError')
const share = vi.fn()
const press = (name: RegExp | string) =>
  act(async () => {
    fireEvent.click(screen.getByRole('button', { name }))
  })

beforeEach(() => {
  apiFetch.mockReset()
  copyToClipboard.mockReset().mockResolvedValue(true)
  share.mockReset().mockRejectedValueOnce(refused()).mockResolvedValue(undefined)
  Object.defineProperty(navigator, 'share', { value: share, configurable: true, writable: true })
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: vi.fn().mockRejectedValue(refused()) },
    configurable: true,
  })
})
afterEach(() => {
  Object.defineProperty(navigator, 'share', { value: undefined, configurable: true })
})

const answer = (data: object) =>
  apiFetch.mockResolvedValue({ ok: true, json: async () => ({ data }) })

describe('the browser refused to send the link', () => {
  it('life curve: the next tap opens the share window with the same link and sentence', async () => {
    answer({ url: 'https://destinypal.com/r/made-up' })
    render(
      <ShareLifeButton data={{ isKo: false, headline: 'A slow start', curve: [40, 60, 80] }} />
    )
    await press('Share link')
    expect(screen.getByRole('status')).toHaveTextContent(
      'Your link is ready.https://destinypal.com/r/made-up'
    )
    await press('Send the link')
    expect(share).toHaveBeenCalledTimes(2)
    expect(share.mock.calls[1]).toEqual(share.mock.calls[0])
    expect(share.mock.calls[1][0]).toMatchObject({
      text: 'A slow start',
      url: 'https://destinypal.com/r/made-up',
    })
  })

  it('report: the same, and the friend reads two plain sentences', async () => {
    answer({ url: 'https://destinypal.com/r/made-up' })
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
    expect(share.mock.calls[1][0]).toMatchObject({ url: 'https://destinypal.com/r/made-up' })
  })

  it('invite: without a share window the button copies and says so', async () => {
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true })
    answer({ referralUrl: 'https://destinypal.com/?ref=MADEUP' })
    render(<ReferralInviteButton isKo={false} />)
    await press(/^Invite a friend/)
    expect(screen.getByRole('status')).toHaveStyle({ fontSize: '16px' })
    await press('Copy link')
    expect(copyToClipboard).toHaveBeenCalledWith('https://destinypal.com/?ref=MADEUP')
    expect(screen.getByRole('button', { name: 'Link copied' })).toBeInTheDocument()
  })
})

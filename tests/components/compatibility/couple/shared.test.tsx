import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({ usePathname: () => '/r/token' }))
vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: null, status: 'unauthenticated' }),
  signIn: vi.fn(),
}))

import { lineAbout } from '@/components/compatibility/couple/lineAbout'
import { tickable } from '@/components/compatibility/couple/ReportBody'
import { asCoupleShare } from '@/components/compatibility/couple/shared'
import { replyFor, SharedCoupleReport } from '@/components/compatibility/couple/SharedCoupleReport'
import { ToastProvider } from '@/components/ui/Toast'
import { I18nProvider } from '@/i18n/I18nProvider'
import type { CoupleSharePayload } from '@/lib/compatibility/coupleReport/types'
import { axe } from '../../../a11y/axe-helper'
import { CRUSH_LINK, DATING_LINK } from './fixtures'

const open = ({ report, from }: CoupleSharePayload, toFriend = false) =>
  render(
    <I18nProvider initialLocale="en">
      <ToastProvider>
        <SharedCoupleReport locale="en" report={report} from={from} toFriend={toFriend} />
      </ToastProvider>
    </I18nProvider>
  ).container

const writeText = vi.fn(async (_text: string) => {})
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 23, 12) })
  writeText.mockClear()
  vi.stubGlobal('navigator', { ...window.navigator, clipboard: { writeText } })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('what goes back into the chat', () => {
  const { report } = DATING_LINK
  const ids = tickable(report).map(({ id }) => id)
  /** Ethan reads what Maya sent. */
  const other = { toFriend: false, reader: 0, theirs: null } as const
  const friend = { ...other, toFriend: true }

  it('has the count as soon as something is ticked', () => {
    expect(replyFor(report, [], other, 'en')).toBe('I read ours. Which ones did you tick?')
    expect(replyFor(report, ids.slice(0, 2), other, 'en')).toBe('I read ours. 2 of 5 are true.')
    expect(replyFor(report, [], friend, 'en')).toBe('I read yours. Now I want one, too.')
    expect(replyFor(report, ids, friend, 'en')).toBe('I read yours. 5 of 5 are true.')
  })

  it('quotes a line about the reader that only the sender ticked, once both have been seen', () => {
    const texting = report.week.findIndex(({ topic }) => topic === 'texting')
    const reply = replyFor(report, [ids[0]], { ...other, theirs: [ids[0], ids[texting]] }, 'en')
    expect(reply).toMatch(/^I say 1 of 5\. You ticked “Ethan writes, .+” Explain\.$/)
    // Nothing to argue about: the count, as before.
    const same = replyFor(report, [ids[0]], { ...other, theirs: [ids[0]] }, 'en')
    expect(same).toBe('I read ours. 1 of 5 are true.')
  })

  it('is a friend’s own answer for a crush, without the other name', () => {
    const reply = replyFor(CRUSH_LINK.report, [], friend, 'en')
    expect(reply).toBe('I read it. Call me, we have to talk about the Mountain.')
  })

  it('has a Korean pair for each', () => {
    for (const ticked of [[], ids]) {
      for (const who of [other, friend, { ...other, theirs: ids }]) {
        expect(replyFor(report, ticked, who, 'ko')).toMatch(/[가-힣]/)
        expect(replyFor(report, ticked, who, 'ko')).not.toMatch(/\{|\}/)
      }
    }
  })
})

describe('the page behind a link', () => {
  it('lets the other one tick and answer', async () => {
    const container = open(DATING_LINK)
    expect((await axe(container)).violations).toEqual([])
    const boxes = screen.getAllByRole('checkbox')
    for (const box of boxes.slice(0, 4)) fireEvent.click(box)
    expect(screen.getByText('4 of 5 right.')).toBeTruthy()
    await act(async () => {
      fireEvent.click(screen.getAllByRole('button', { name: 'Send it back' })[0])
    })
    expect(writeText).toHaveBeenCalledWith('I read ours. 4 of 5 are true.')
    // The old list of messages has it, too. tokens.css hides that one on paper.
    const paper = container.querySelector<HTMLElement>('[data-paper]')
    expect(paper?.textContent).toContain('Copied. Paste it in your chat.')
  })

  it('has one main button, and for a friend that is the way to an own report', () => {
    const container = open(DATING_LINK, true)
    const main = [...container.querySelectorAll('main a, main button')].filter((el) =>
      el.className.includes('buttonMain')
    )
    expect(new Set(main.map((el) => el.textContent))).toEqual(
      new Set(['Try it with your own two birthdays'])
    )
  })

  it('shows the other one the text for the sender, and a friend none of the two', () => {
    const [forEthan, forMaya] = DATING_LINK.report.pulls!.map(({ note }) => note.en)
    // Maya sent it, so Ethan reads it, and the text he can send is the one for her.
    open(DATING_LINK)
    expect(screen.getByText(forMaya)).toBeTruthy()
    expect(screen.queryByText(forEthan)).toBeNull()
    cleanup()
    open(DATING_LINK, true)
    expect(screen.getByText(DATING_LINK.report.pulls![0].keeps.text.en)).toBeTruthy()
    expect(screen.queryByText(forEthan)).toBeNull()
    expect(screen.queryByText(forMaya)).toBeNull()
    expect(screen.queryByText(/You can text/)).toBeNull()
  })

  it('asks a friend about the two, not about the friend', () => {
    open(DATING_LINK)
    expect(screen.getByText('We’ve never met you two. Tap what it got right.')).toBeTruthy()
    cleanup()
    open(DATING_LINK, true)
    expect(screen.queryByText(/never met you two/)).toBeNull()
    expect(screen.getByText(/^We’ve never met these two\./)).toBeTruthy()
  })

  it('shows dates that are not over yet, and none that never came', () => {
    open(DATING_LINK)
    expect(screen.getByText('Monday, January 4')).toBeTruthy()
    cleanup()
    open({ ...DATING_LINK, report: { ...DATING_LINK.report, dates: null } })
    expect(screen.queryByText('Dates for the two of you')).toBeNull()
    expect(screen.queryByText('Comparing both your calendars, day by day')).toBeNull()
  })
})

describe('the ticks of the one who sent the link', () => {
  const address = '/r/token?utm_source=x'
  const arrive = (ticks: string, link = DATING_LINK, toFriend = false) => {
    window.history.replaceState(null, '', address + ticks)
    return open(link, toFriend)
  }
  /** What each line says about Ethan, who reads it. */
  const about = tickable(DATING_LINK.report).map(({ text }) => lineAbout(text.en, 'Ethan'))
  const look = () => screen.queryByRole('button', { name: 'Show me Maya’s' })

  beforeEach(() => sessionStorage.clear())
  afterEach(() => window.history.replaceState(null, '', '/'))

  it('come after the own ones, side by side, and leave the address bar', async () => {
    const container = arrive('#t=10011')
    expect(window.location.hash).toBe('')
    expect(window.location.pathname + window.location.search).toBe(address)
    // Nothing on the page gives them away before that.
    expect(screen.queryByText(/Only you say/)).toBeNull()
    expect(screen.getByText(/^Maya went through the same list\./)).toBeTruthy()

    const boxes = screen.getAllByRole('checkbox')
    fireEvent.click(boxes[0])
    fireEvent.click(boxes[1])
    fireEvent.click(look()!)
    const said = (who: string) =>
      [...screen.getByText(who).parentElement!.querySelectorAll('dd')].map((dd) => dd.textContent)
    expect(said('You both say')).toEqual([about[0]])
    expect(said('Only Maya says')).toEqual([about[3], about[4]])
    expect(said('Only you say')).toEqual([about[1]])
    expect((await axe(container)).violations).toEqual([])
  })

  it('are still there after a reload, and not on another link', () => {
    arrive('#t=10011')
    cleanup()
    open(DATING_LINK)
    expect(look()).toBeTruthy()
    cleanup()
    window.history.replaceState(null, '', '/r/another')
    open(DATING_LINK)
    expect(look()).toBeNull()
  })

  it('are ignored when they do not fit these lines', () => {
    for (const ticks of ['', '#t=', '#t=1001', '#t=100111', '#t=10x11', '#t=00000', '#t=1<b>1']) {
      const container = arrive(ticks)
      expect(look(), ticks).toBeNull()
      expect(container.textContent).not.toMatch(/same list|of 5 right/)
      expect(window.location.hash).toBe('')
      cleanup()
    }
  })

  it('leave every other part of an address alone', () => {
    arrive('#somewhere')
    expect(window.location.hash).toBe('#somewhere')
  })

  it('are never shown to a friend', () => {
    arrive('#t=10011', DATING_LINK, true)
    expect(look()).toBeNull()
    expect(window.location.hash).toBe('')
  })
})

describe('a link from before', () => {
  it('opens without the parts that came later', async () => {
    const { inShort: _a, pulls: _b, picture, basis, dates, ...rest } = DATING_LINK.report
    const { argument: _c, ...oldPicture } = picture
    const { pictures: _d, ...oldBasis } = basis
    const { days: _e, ...oldDates } = dates!
    const report = {
      ...rest,
      picture: oldPicture,
      basis: oldBasis,
      dates: oldDates,
    } as unknown as CoupleSharePayload['report']
    const container = open({ ...DATING_LINK, report })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(report.lead.text.en)
    expect(screen.getByText(report.week[0].text.en)).toBeTruthy()
    expect(screen.queryByText('You two, in short')).toBeNull()
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('which links are couple links', () => {
  it('only finished reports of this version', () => {
    expect(asCoupleShare(DATING_LINK)).toBe(DATING_LINK)
    expect(asCoupleShare(null)).toBeNull()
    expect(asCoupleShare({ v: 1, kind: 'compatibility', verdict: 'x' })).toBeNull()
    expect(asCoupleShare({ v: 1, kind: 'couple-invite', person: {} })).toBeNull()
  })
})

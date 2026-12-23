/**
 * The shared birth window: what stands in its fields the moment it opens. Pages keep the window in their tree
 * while it is closed, so it has to look at the saved birthday when it opens and not when the page was built.
 * Otherwise it opens empty or with old values, and "Save" writes that over what was saved.
 *
 * Made-up people; the real window and the real storage, only the network is a stand-in.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react'
import BirthInfoModal from '@/app/(main)/components/BirthInfoModal'
import { saveBirthInfo, type StoredBirthInfo } from '@/app/(main)/birthInfoStorage'

// A busy machine needs a moment for a window full of fields.
configure({ asyncUtilTimeout: 15_000 })

const SAVED: StoredBirthInfo = {
  name: 'Dana',
  birthDate: '1991-07-04',
  birthTime: '20:00',
  birthTimeUnknown: false,
  gender: 'female',
  city: 'Tallahassee, United States',
  latitude: 30.4383,
  longitude: -84.2807,
  timeZone: 'America/New_York',
  savedAt: '',
}
/** The same birthday the way the account gives it. */
const ACCOUNT = {
  name: 'Dana',
  birthDate: '1991-07-04',
  birthTime: '20:00',
  birthTimeUnknown: false,
  gender: 'F',
  birthCity: 'Tallahassee, United States',
  latitude: 30.4383,
  longitude: -84.2807,
  tzId: 'America/New_York',
}
const FILLED = {
  name: 'Dana',
  date: ['1991', '7', '4'],
  time: '20:00',
  gender: 'female',
  city: 'Tallahassee, United States',
}
const BLANK = { name: '', date: ['', '', ''], time: '', gender: '', city: '' }

let account: Record<string, unknown> | null = null
let saved: Record<string, unknown>[] = []
const onSaved = vi.fn()

const value = (label: string | RegExp) =>
  screen.getByLabelText<HTMLInputElement | HTMLSelectElement>(label).value
const shown = () => ({
  name: value(/^Name/),
  date: [value('Year'), value('Month'), value('Day')],
  time: value('Birth time'),
  gender: value('Gender'),
  city: value(/^Birth city/),
})

/** The window as a page holds it: always there, `open` says whether it shows. */
function hold(open: boolean, props: Partial<React.ComponentProps<typeof BirthInfoModal>> = {}) {
  return (
    <BirthInfoModal
      open={open}
      initial={null}
      locale="en"
      onClose={() => {}}
      onSaved={onSaved}
      {...props}
    />
  )
}
const MINE = {}
const SOMEONE_ELSE = { persist: false, startBlank: true }

beforeEach(() => {
  account = null
  saved = []
  onSaved.mockReset()
  window.localStorage.clear()
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === 'PATCH') saved.push(JSON.parse(String(init.body)))
      if (url.startsWith('/api/me/profile') && account) return Response.json({ user: account })
      return Response.json({}, { status: 401 })
    })
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('birth window: it opens with what is saved now', () => {
  it('saved after the page was built: the fields are filled, and saving wipes nothing', async () => {
    const { rerender } = render(hold(false, MINE))
    saveBirthInfo(SAVED)
    rerender(hold(true, MINE))
    expect(shown()).toEqual(FILLED)

    fireEvent.click(screen.getByRole('button', { name: 'Save & start' }))
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1))
    expect(saved).toEqual([
      expect.objectContaining({
        birthDate: '1991-07-04',
        birthTime: '20:00',
        birthCity: 'Tallahassee, United States',
        latitude: 30.4383,
        longitude: -84.2807,
        tzId: 'America/New_York',
      }),
    ])
  })

  it('the page learned a newer birthday meanwhile: that one is shown', () => {
    const { rerender } = render(hold(false, { initial: SAVED }))
    const corrected = {
      ...SAVED,
      birthDate: '1991-07-14',
      birthTime: '08:00',
      city: 'Reno, Nevada',
    }
    rerender(hold(true, { initial: corrected }))
    expect(shown()).toMatchObject({
      date: ['1991', '7', '14'],
      time: '08:00',
      city: 'Reno, Nevada',
    })
  })

  it('for another person it opens blank, although my own birthday is on this device', () => {
    saveBirthInfo(SAVED)
    const { rerender } = render(hold(false, MINE))
    rerender(hold(true, SOMEONE_ELSE))
    expect(shown()).toEqual(BLANK)
  })

  it('opened again after Cancel: the saved values, not the ones that were given up', () => {
    saveBirthInfo(SAVED)
    const { rerender } = render(hold(true, MINE))
    fireEvent.change(screen.getByLabelText('Day'), { target: { value: '9' } })
    rerender(hold(false, MINE))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    rerender(hold(true, MINE))
    expect(shown()).toEqual(FILLED)
  })
})

describe('birth window: this device has no copy, but the account has a birthday', () => {
  beforeEach(() => {
    account = ACCOUNT
  })

  it('the fields fill from the account', async () => {
    render(hold(true, MINE))
    await waitFor(() => expect(shown()).toEqual(FILLED))
  })

  it('an account that never got a birth time: that field stays open, for her to answer', async () => {
    account = { ...ACCOUNT, birthTime: null, birthTimeUnknown: null }
    render(hold(true, MINE))
    await waitFor(() => expect(shown()).toEqual({ ...FILLED, time: '' }))
    expect(screen.getByRole<HTMLInputElement>('checkbox').checked).toBe(false)
  })

  it('but never over something that was typed already', async () => {
    render(hold(true, MINE))
    fireEvent.change(screen.getByLabelText('Year'), { target: { value: '1988' } })
    await screen.findByRole('button', { name: /Load saved info/ })
    expect(shown()).toEqual({ ...BLANK, date: ['1988', '', ''] })
  })

  it('and never in the window for another person', async () => {
    render(hold(true, SOMEONE_ELSE))
    await screen.findByRole('button', { name: /Load saved info/ })
    expect(shown()).toEqual(BLANK)
  })
})

describe('birth window: this device keeps an older birthday than the account', () => {
  const NEWER = { ...ACCOUNT, birthDate: '1991-07-14', birthCity: 'Reno, United States' }

  it('shows the birthday of the account, so saving cannot bring the old one back', async () => {
    saveBirthInfo(SAVED)
    account = NEWER
    render(hold(true, MINE))
    await waitFor(() => expect(value('Day')).toBe('14'))
    fireEvent.click(screen.getByRole('button', { name: 'Save & start' }))
    await waitFor(() => expect(saved).toHaveLength(1))
    expect(saved[0]).toMatchObject({ birthDate: '1991-07-14', birthCity: 'Reno, United States' })
  })

  it('keeps what is here while the account’s birthday has gaps', async () => {
    saveBirthInfo(SAVED)
    account = { ...NEWER, gender: null, birthTime: null, birthTimeUnknown: null }
    render(hold(true, MINE))
    await act(async () => {})
    expect(shown()).toEqual(FILLED)
  })
})

describe('birth window: opened to add the birth time', () => {
  // The way a page opens it that knows everything but the time: the field is empty and ready to type in.
  const WITHOUT_TIME = { ...SAVED, birthTime: '', birthTimeUnknown: undefined }
  const timeField = () => screen.getByLabelText<HTMLInputElement>('Birth time')

  it('the account says "time unknown": the field stays ready, and the typed time is saved', async () => {
    account = { ...ACCOUNT, birthDate: '1991-07-14', birthTime: null, birthTimeUnknown: true }
    render(hold(true, { initial: WITHOUT_TIME }))
    // The rest follows the account.
    await waitFor(() => expect(value('Day')).toBe('14'))
    expect(timeField().disabled).toBe(false)
    expect(screen.getByRole<HTMLInputElement>('checkbox').checked).toBe(false)

    fireEvent.change(timeField(), { target: { value: '07:15' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save & start' }))
    await waitFor(() => expect(saved).toHaveLength(1))
    expect(saved[0]).toMatchObject({
      birthDate: '1991-07-14',
      birthTime: '07:15',
      birthTimeUnknown: false,
    })
  })

  it('the account knows the time by now: it is shown', async () => {
    account = ACCOUNT
    render(hold(true, { initial: WITHOUT_TIME }))
    await waitFor(() => expect(shown()).toEqual(FILLED))
  })
})

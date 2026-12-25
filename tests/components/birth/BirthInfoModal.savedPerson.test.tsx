/**
 * The shared birth window (calendar, /2027, error pages): "Load saved info" also lists the people the
 * member saved. Loading one of them fills the fields for this visit only. The member's own birthday, in the
 * account and on this device, stays as it is, and the window says so.
 *
 * Made-up people; the real window and the real storage, only the network is a stand-in.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react'
import BirthInfoModal from '@/app/(main)/components/BirthInfoModal'
import { getStoredBirthInfo, saveBirthInfo } from '@/app/(main)/birthInfoStorage'

// A busy machine needs a moment for a window full of fields.
configure({ asyncUtilTimeout: 15_000 })

const ME = {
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
const MOM = {
  id: 'p1',
  name: 'Mom',
  birthDate: '1960-02-29',
  birthTime: '06:05',
  birthTimeUnknown: false,
  gender: 'F',
  birthCity: 'Boise, United States',
  latitude: 43.62,
  longitude: -116.2,
  tzId: 'America/Boise',
}

let account: Record<string, unknown> = ME
let saved: Record<string, unknown>[] = []
const onSaved = vi.fn()

const open = (props: Partial<React.ComponentProps<typeof BirthInfoModal>> = {}) =>
  render(
    <BirthInfoModal
      open
      initial={null}
      locale="en"
      title="Your birth details"
      submitLabel="Save"
      onClose={() => {}}
      onSaved={onSaved}
      onDeleted={() => {}}
      {...props}
    />
  )
async function load(who: RegExp) {
  const person = await screen.findByRole<HTMLOptionElement>('option', { name: who })
  fireEvent.change(screen.getByLabelText('Load saved info'), { target: { value: person.value } })
}
const save = async () => {
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1))
}
const STAYS = /This won’t change your own saved info\./

beforeEach(() => {
  account = ME
  saved = []
  onSaved.mockReset()
  window.localStorage.clear()
  saveBirthInfo({
    name: 'Dana',
    birthDate: ME.birthDate,
    birthTime: ME.birthTime,
    birthTimeUnknown: false,
    gender: 'female',
    city: ME.birthCity,
    latitude: ME.latitude,
    longitude: ME.longitude,
    timeZone: ME.tzId,
  })
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === 'PATCH') saved.push(JSON.parse(String(init.body)))
      if (url.startsWith('/api/me/profile')) return Response.json({ user: account })
      if (url.startsWith('/api/me/circle')) return Response.json({ data: { people: [MOM] } })
      return Response.json({}, { status: 404 })
    })
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('birth window: a saved person never replaces the member', () => {
  it('loading a saved person: used now, saved nowhere', async () => {
    open()
    await load(/Mom/)
    await save()
    expect(onSaved.mock.calls[0][0]).toMatchObject({
      name: 'Mom',
      birthDate: '1960-02-29',
      birthTime: '06:05',
      timeZone: 'America/Boise',
    })
    expect(saved).toEqual([])
    expect(getStoredBirthInfo()).toMatchObject({ name: 'Dana', birthDate: '1991-07-04' })
  })

  it('back to "My info": it is me again, and a correction is saved', async () => {
    open()
    await load(/Mom/)
    await load(/My info/)
    fireEvent.change(screen.getByLabelText('Day'), { target: { value: '14' } })
    await save()
    expect(saved).toHaveLength(1)
    expect(saved[0]).toMatchObject({ name: 'Dana', birthDate: '1991-07-14', birthTime: '20:00' })
    expect(getStoredBirthInfo()).toMatchObject({ name: 'Dana', birthDate: '1991-07-14' })
  })

  it('back to "My info" without a saved name: the other person’s name does not stay behind', async () => {
    account = { ...ME, name: null }
    open()
    await load(/Mom/)
    await load(/My info/)
    expect(screen.getByLabelText<HTMLInputElement>('Name').value).toBe('')
  })

  it('says that my own info stays, and offers no Delete while somebody else is loaded', async () => {
    open()
    expect(screen.getByText(/Saved once, used on every page/)).toBeInTheDocument()
    expect(screen.queryByText(STAYS)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete' })).toBeInTheDocument()

    await load(/Mom/)
    expect(screen.getByText(STAYS)).toBeInTheDocument()
    expect(screen.queryByText(/Saved once/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument()

    await load(/My info/)
    expect(screen.getByText(/Saved once/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete' })).toBeInTheDocument()
  })

  it('a window that is opened for somebody else says the same from the start', () => {
    open({ persist: false, initial: { ...getStoredBirthInfo()!, name: 'Sam' } })
    expect(screen.getByText(STAYS)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument()
    cleanup()
    open({ persist: false, locale: 'ko' })
    expect(screen.getByText(/저장된 내 정보는 바뀌지 않아요\./)).toBeInTheDocument()
  })

  it('the account cannot be reached: the birthday is kept on this device and the page goes on', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new TypeError('offline')))
    )
    open()
    fireEvent.change(screen.getByLabelText('Day'), { target: { value: '14' } })
    await save()
    expect(getStoredBirthInfo()).toMatchObject({ name: 'Dana', birthDate: '1991-07-14' })
  })

  it('Escape closes it, and the focus goes back to where it was', async () => {
    const onClose = vi.fn()
    const change = document.body.appendChild(document.createElement('button'))
    change.focus()
    const { unmount } = open({ onClose })
    await waitFor(() => expect(document.activeElement).not.toBe(change))
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
    unmount()
    await waitFor(() => expect(document.activeElement).toBe(change))
    change.remove()
  })
})

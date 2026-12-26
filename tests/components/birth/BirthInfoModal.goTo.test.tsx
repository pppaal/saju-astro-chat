/**
 * The birthday window, opened for the missing birth time ("Add time of birth"). A made-up birthday; the network
 * is a stand-in.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import BirthInfoModal from '@/app/(main)/components/BirthInfoModal'

const NO_TIME = {
  birthDate: '1991-07-04',
  birthTime: '',
  gender: 'female' as const,
  city: 'Tallahassee, United States',
  latitude: 30.4383,
  longitude: -84.2807,
  timeZone: 'America/New_York',
  savedAt: '',
}
const time = () => screen.getByLabelText<HTMLInputElement>('Birth time')
const city = () => screen.getByLabelText<HTMLInputElement>('City of birth')
const show = (props: Partial<Parameters<typeof BirthInfoModal>[0]> = {}) =>
  render(
    <BirthInfoModal
      open
      initial={NO_TIME}
      locale="en"
      signedIn={false}
      persist={false}
      title="Your birth details"
      onClose={vi.fn()}
      onSaved={vi.fn()}
      submitLabel="Update"
      {...props}
    />
  )

let answers: Record<string, unknown> = {}
beforeEach(() => {
  answers = {}
  localStorage.clear()
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string) =>
      answers[path] ? Response.json(answers[path]) : new Response('{}', { status: 401 })
    )
  )
})

describe('the window for the missing birth time', () => {
  it('stands with the cursor on the birth time, which is free to type', async () => {
    show({ goTo: 'time' })
    await waitFor(() => expect(time()).toHaveFocus())
    expect(time()).toBeEnabled()
  })

  it('starts at the top as before without it', async () => {
    show()
    await waitFor(() => expect(screen.getByRole('dialog')).toHaveFocus())
  })

  it('gives the focus back to the button that opened it', async () => {
    const opener = document.body.appendChild(document.createElement('button'))
    opener.focus()
    const { unmount } = show({ goTo: 'time' })
    await waitFor(() => expect(time()).toHaveFocus())
    unmount()
    expect(opener).toHaveFocus()
    opener.remove()
  })

  it('keeps the cursor there when the account brings its own birthday', async () => {
    answers['/api/me/profile'] = {
      user: {
        ...NO_TIME,
        name: 'Dana',
        birthTime: null,
        birthTimeUnknown: true,
        birthCity: 'Reno',
      },
    }
    show({ goTo: 'time', signedIn: true, persist: true, initial: { ...NO_TIME, city: undefined } })
    await waitFor(() => expect(city().value).toBe('Reno'))
    await waitFor(() => expect(time()).toHaveFocus())
    expect(time()).toBeEnabled()
  })

  it('leaves the cursor alone when somebody picks a saved person', async () => {
    answers['/api/me/circle?limit=50'] = {
      data: { people: [{ id: 'b', name: 'Ben', birthDate: '1988-02-09', gender: 'male' }] },
    }
    show({ goTo: 'time', signedIn: true })
    await waitFor(() => expect(time()).toHaveFocus())
    const people = await screen.findByLabelText<HTMLSelectElement>('Load saved info')
    const ben = await within(people).findByRole<HTMLOptionElement>('option', { name: 'Ben' })
    people.focus()
    fireEvent.change(people, { target: { value: ben.value } })
    expect(screen.getByLabelText<HTMLSelectElement>('Year').value).toBe('1988')
    await act(() => new Promise((next) => requestAnimationFrame(() => next(undefined))))
    expect(people).toHaveFocus()
  })
})

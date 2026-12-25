/** "Delete" in the birth window asks first, in the same window on every page that has the form. */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import BirthInfoModal from '@/app/(main)/components/BirthInfoModal'
import { getStoredBirthInfo, saveBirthInfo } from '@/app/(main)/birthInfoStorage'

vi.mock('@/components/birth/BirthInfoFields', () => ({ BirthInfoFields: () => null }))

const ann = {
  name: 'Ann',
  birthDate: '1992-03-14',
  birthTime: '14:05',
  birthTimeUnknown: false,
  gender: 'female',
  city: 'Austin, US',
} as const

const onDeleted = vi.fn()
const open = (props: { signedIn?: boolean; inline?: boolean; locale?: 'ko' | 'en' }) =>
  render(
    <BirthInfoModal
      open
      initial={getStoredBirthInfo()}
      onClose={vi.fn()}
      onSaved={vi.fn()}
      onDeleted={onDeleted}
      locale="en"
      {...props}
    />
  )
const patches = () =>
  vi
    .mocked(fetch)
    .mock.calls.filter(([, init]) => init?.method === 'PATCH')
    .map(([url]) => url)

// The window's code comes with the first question. On a busy machine that takes longer than findBy waits.
beforeAll(() => import('@/components/site/QuestionWindow'))
beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  saveBirthInfo(ann)
  vi.stubGlobal('scrollTo', vi.fn())
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: true, json: async () => ({}) }))
  )
  vi.stubGlobal('confirm', vi.fn())
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('deleting the saved birth info', () => {
  it.each([false, true])('keeps it after "Cancel" (card inside the page: %s)', async (inline) => {
    open({ inline, signedIn: true })
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    const question = await screen.findByRole('dialog', { name: 'Delete your birth info?' })
    expect(question).toHaveAccessibleDescription('You’ll need to enter it again next time.')
    fireEvent.click(screen.getAllByRole('button', { name: 'Cancel' }).at(-1)!)
    await waitFor(() => expect(question).not.toBeInTheDocument())
    expect(getStoredBirthInfo()?.birthDate).toBe(ann.birthDate)
    expect(patches()).toEqual([])
    expect(onDeleted).not.toHaveBeenCalled()
    expect(window.confirm).not.toHaveBeenCalled()
  })

  it.each([
    [true, ['/api/me/profile']],
    [false, []],
  ])('deletes it after a yes (signed in: %s)', async (signedIn, asked) => {
    open({ signedIn })
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    await screen.findByRole('dialog', { name: 'Delete your birth info?' })
    fireEvent.click(screen.getAllByRole('button', { name: 'Delete' }).at(-1)!)
    await waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1))
    expect(getStoredBirthInfo()).toBeNull()
    expect(patches()).toEqual(asked)
  })
})

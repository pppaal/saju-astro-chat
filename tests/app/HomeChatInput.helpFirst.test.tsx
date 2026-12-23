/**
 * Home question box — the help lines come before the birthday window, and a message that needs help
 * is not put into the address of the counselor.
 */
import React from 'react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'

const push = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }))

import HomeChatInput from '@/app/(main)/components/HomeChatInput'
import { crisisMessage } from '@/lib/safety/crisis'
import { HELP_EN, HELP_KO, ORDINARY, stored } from '../lib/safety/helpFirst.fixtures'

const BIRTH = {
  birthDate: '1995-02-09',
  birthTime: '06:40',
  gender: 'male',
  savedAt: '2026-01-01T00:00:00.000Z',
} as React.ComponentProps<typeof HomeChatInput>['birthInfo']

const onRequireBirth = vi.fn()
const onOpenBirth = vi.fn()
const show = (birthInfo: typeof BIRTH) =>
  render(
    <HomeChatInput
      birthInfo={birthInfo}
      onRequireBirth={onRequireBirth}
      onOpenBirth={onOpenBirth}
      locale="en"
    />
  )
const box = () => screen.getByRole('textbox') as HTMLTextAreaElement
const type = (text: string) => fireEvent.change(box(), { target: { value: text } })

beforeAll(async () => {
  await import('@/lib/safety/crisis')
})
beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  vi.clearAllMocks()
})

describe('home question box', () => {
  it.each([
    ['without a birthday', null],
    ['with a birthday', BIRTH],
  ])('%s: help at once, no window, no address', async (_who, birthInfo) => {
    show(birthInfo)
    type(HELP_EN)
    fireEvent.keyDown(box(), { key: 'Enter' })

    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getAllByRole('button').at(-1)!)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    expect(screen.getByRole('status').textContent).toBe(crisisMessage('en'))
    await waitFor(() => expect(document.activeElement).toBe(box()))
    expect(onRequireBirth).not.toHaveBeenCalled()
    expect(push).not.toHaveBeenCalled()
    expect(stored(HELP_EN)).toBe(false)
  })

  it('works from the button, in Korean for a Korean message', async () => {
    show(null)
    type(HELP_KO)
    fireEvent.click(screen.getByRole('button', { name: 'Ask the destiny counselor' }))
    expect((await screen.findByRole('dialog')).getAttribute('lang')).toBe('ko')
    expect(onRequireBirth).not.toHaveBeenCalled()
  })

  it('ordinary questions and an empty box go today’s way', async () => {
    const first = show(null)
    fireEvent.keyDown(box(), { key: 'Enter' })
    await waitFor(() => expect(onOpenBirth).toHaveBeenCalledTimes(1))
    type(ORDINARY)
    fireEvent.keyDown(box(), { key: 'Enter' })
    await waitFor(() => expect(onRequireBirth).toHaveBeenCalledTimes(1))
    expect(onRequireBirth.mock.calls[0][0]).toBe(ORDINARY)
    first.unmount()

    show(BIRTH)
    type(ORDINARY)
    fireEvent.keyDown(box(), { key: 'Enter' })
    await waitFor(() => expect(push).toHaveBeenCalledTimes(1))
    expect(new URLSearchParams(push.mock.calls[0][0].split('?')[1]).get('q')).toBe(ORDINARY)
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

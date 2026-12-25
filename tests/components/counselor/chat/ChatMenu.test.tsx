import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { signIn, signOut, useSession } from 'next-auth/react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { ChatMenu, type ChatMenuProps } from '@/components/counselor/chat/ChatMenu'
import { emitSessionDeleted } from '@/lib/counselor/sessionEvents'

const apiFetch = vi.hoisted(() => vi.fn())
vi.mock('@/lib/api', () => ({ apiFetch }))

const LIST = '/api/counselor/session/list'
const CAREER = { id: 's1', title: 'Career talk', updatedAt: '2026-06-20T10:00:00.000Z' }
const LOVE = { id: 's2', title: 'Love reading', updatedAt: '2026-06-19T10:00:00.000Z' }

const answer = (body: unknown, status = 200) => ({
  ok: status < 400,
  status,
  json: async () => body,
})

const session = (email?: string) =>
  vi.mocked(useSession).mockReturnValue({
    status: email ? 'authenticated' : 'unauthenticated',
    data: email ? { user: { email } } : null,
    update: vi.fn(),
  } as never)

function menu(props: Partial<ChatMenuProps> = {}) {
  const all: ChatMenuProps = {
    kind: 'destiny',
    locale: 'en',
    open: true,
    onClose: vi.fn(),
    onNewChat: vi.fn(),
    onAbout: vi.fn(),
    onRenameActive: vi.fn(),
    onDeleteActive: vi.fn(),
    onError: vi.fn(),
    ...props,
  }
  return { ...all, ...render(<ChatMenu {...all} />) }
}

/** Opens "Edit" and taps one of the two buttons beside a chat. */
async function edit(button: string) {
  await screen.findByText('Career talk')
  fireEvent.click(screen.getByRole('button', { name: 'Edit' }))
  fireEvent.click(screen.getByRole('button', { name: button }))
}

// Fetched when it first opens; on a busy machine that can take longer than findBy waits.
beforeAll(() => import('@/components/ui/PromptWindow'))

beforeEach(() => {
  vi.clearAllMocks()
  apiFetch.mockReset()
  session('jamie@example.com')
  apiFetch.mockResolvedValue(answer({ sessions: [CAREER, LOVE] }))
})

describe('the list of chats', () => {
  it('asks for the chats of this counselor before the menu is opened, and again when it opens', async () => {
    const { rerender, ...props } = menu({ open: false })
    await waitFor(() => expect(apiFetch).toHaveBeenCalledWith(`${LIST}?limit=30&type=destiny`))
    expect(screen.queryByRole('dialog')).toBeNull()
    rerender(<ChatMenu {...props} open />)
    await screen.findByText('Career talk')
    expect(apiFetch).toHaveBeenCalledTimes(2)
  })

  it('asks for couple chats on the couple page, and leads back into them', async () => {
    apiFetch.mockResolvedValue(
      answer({ sessions: [{ ...LOVE, meta: { persons: [{ name: 'Jun' }, { name: 'Yuna' }] } }] })
    )
    menu({ kind: 'compat' })
    const link = await screen.findByRole('link', { name: /Love reading/ })
    expect(apiFetch).toHaveBeenCalledWith(`${LIST}?limit=30&type=compat`)
    expect(link.getAttribute('href')).toBe('/compatibility/counselor?session=s2')
    expect(link.textContent).toContain('Jun and Yuna')
  })

  it('names each chat, whom it is about, and how long ago it was', async () => {
    apiFetch.mockResolvedValue(
      answer({
        sessions: [
          { ...CAREER, updatedAt: new Date().toISOString(), meta: { profile: { name: 'Jun' } } },
          { id: 'x', title: '', preview: '', updatedAt: null },
        ],
      })
    )
    menu()
    const link = await screen.findByRole('link', { name: /Career talk/ })
    expect(link.getAttribute('href')).toBe('/destiny-counselor?session=s1')
    expect(within(link).getByText('Jun')).toBeTruthy()
    expect(screen.getByText('Untitled chat')).toBeTruthy()
    const groups = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
    expect(groups).toEqual(['Today', 'Older'])
  })

  it('shows the chat on the screen before the server has it; a tap goes back to it', async () => {
    apiFetch.mockResolvedValue(answer({ sessions: [] }))
    const { onClose } = menu({ active: { id: 'live-1', title: 'Moving to Denver' } })
    const row = await screen.findByRole('button', { name: /Moving to Denver/ })
    expect(row.getAttribute('aria-current')).toBe('true')
    expect(row.textContent).toContain('This chat')
    fireEvent.click(row)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('shows the first chats, and all of them on request', async () => {
    const many = Array.from({ length: 11 }, (_, i) => ({
      ...CAREER,
      id: `m${i}`,
      title: `Chat ${i}`,
    }))
    apiFetch.mockResolvedValue(answer({ sessions: many }))
    menu()
    await screen.findByText('Chat 0')
    expect(screen.queryByText('Chat 10')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Show all 11 chats' }))
    expect(screen.getByText('Chat 10')).toBeTruthy()
  })

  it('says when there are none, and when they could not be fetched', async () => {
    apiFetch.mockResolvedValue(answer({ sessions: [] }))
    const { unmount } = menu()
    await screen.findByText('No saved chats yet.')
    unmount()

    apiFetch.mockResolvedValue(answer({}, 500))
    menu()
    expect((await screen.findByRole('alert')).textContent).toContain(
      'We couldn’t load your past chats.'
    )
    apiFetch.mockResolvedValue(answer({ sessions: [CAREER] }))
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await screen.findByText('Career talk')
  })

  it('says so too when only the chat on the screen is there, or it would look like the only one', async () => {
    apiFetch.mockResolvedValue(answer({}, 500))
    menu({ active: { id: 's9', title: 'Will I move?' } })
    expect((await screen.findByRole('alert')).textContent).toContain('past chats')
    expect(screen.getByText('Will I move?')).toBeTruthy()

    apiFetch.mockResolvedValue(answer({ sessions: [CAREER] }))
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await screen.findByText('Career talk')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('drops a chat that was deleted somewhere else on the page', async () => {
    menu()
    await screen.findByText('Career talk')
    act(() => emitSessionDeleted('s1'))
    expect(screen.queryByText('Career talk')).toBeNull()
    expect(screen.getByText('Love reading')).toBeTruthy()
  })
})

describe('the ways out', () => {
  it('starts a new chat, and opens what we know', async () => {
    const { onNewChat, onAbout, onClose } = menu()
    await screen.findByText('Career talk')
    fireEvent.click(screen.getByRole('button', { name: 'New chat' }))
    expect(onNewChat).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'What we know about you' }))
    expect(onAbout).toHaveBeenCalledTimes(1)
    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it('says who is signed in and signs out', async () => {
    menu()
    await screen.findByText('Signed in as jamie@example.com')
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }))
    await waitFor(() => expect(signOut).toHaveBeenCalledWith({ callbackUrl: '/' }))
  })

  it('asks a guest to sign in, and asks the server for nothing', () => {
    session()
    menu()
    expect(screen.getByText('Sign in to keep your chats and find them here.')).toBeTruthy()
    expect(apiFetch).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Sign out' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(signIn).toHaveBeenCalledWith(undefined, { callbackUrl: window.location.href })
  })

  it('closes with the cross and with Escape', async () => {
    const { onClose } = menu()
    await screen.findByText('Career talk')
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(2)
  })
})

describe('renaming', () => {
  it('saves the new name and shows it', async () => {
    menu()
    await edit('Rename “Career talk”')
    const line = await screen.findByRole('textbox', { name: 'Chat name' })
    expect((line as HTMLInputElement).value).toBe('Career talk')
    apiFetch.mockResolvedValueOnce(answer({}))
    fireEvent.change(line, { target: { value: 'New job' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await screen.findByText('New job')
    const [url, request] = apiFetch.mock.calls.at(-1) as [string, RequestInit]
    expect(url).toBe(LIST)
    expect(request.method).toBe('PATCH')
    expect(JSON.parse(String(request.body))).toEqual({ sessionId: 's1', title: 'New job' })
  })

  it('keeps the old name and tells the page when the server says no', async () => {
    const { onError } = menu()
    await edit('Rename “Career talk”')
    const line = await screen.findByRole('textbox', { name: 'Chat name' })
    apiFetch.mockResolvedValueOnce(answer({}, 401))
    fireEvent.change(line, { target: { value: 'New job' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(onError).toHaveBeenCalledWith({ kind: 'rename', status: 401 }))
    expect(screen.getByText('Career talk')).toBeTruthy()
    expect(screen.queryByText('New job')).toBeNull()
  })
})

describe('deleting', () => {
  const sure = () => screen.findByRole('dialog', { name: 'Delete this chat?' })

  it('asks first; "Cancel" changes nothing', async () => {
    menu()
    await edit('Delete “Career talk”')
    const window = await sure()
    expect(within(window).getByText('“Career talk” will be gone for good.')).toBeTruthy()
    const before = apiFetch.mock.calls.length
    fireEvent.click(within(window).getByRole('button', { name: 'Cancel' }))
    expect(apiFetch).toHaveBeenCalledTimes(before)
    expect(screen.getByText('Career talk')).toBeTruthy()
  })

  it('deletes the chat, also when it was gone already', async () => {
    menu()
    await edit('Delete “Career talk”')
    apiFetch.mockResolvedValueOnce(answer({}, 404))
    fireEvent.click(within(await sure()).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(screen.queryByText('Career talk')).toBeNull())
    expect(apiFetch).toHaveBeenLastCalledWith(`${LIST}?sessionId=s1`, { method: 'DELETE' })
  })

  it('keeps the chat and tells the page when the server says no', async () => {
    const { onError } = menu()
    await edit('Delete “Career talk”')
    apiFetch.mockResolvedValueOnce(answer({}, 500))
    fireEvent.click(within(await sure()).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(onError).toHaveBeenCalledWith({ kind: 'delete', status: 500 }))
    expect(screen.getByText('Career talk')).toBeTruthy()
  })

  it('leaves the chat on the screen to its page', async () => {
    const { onDeleteActive, onClose } = menu({ active: { id: 's1', title: 'Career talk' } })
    await edit('Delete “Career talk”')
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(onDeleteActive).toHaveBeenCalledTimes(1)
  })
})

it('speaks Korean', async () => {
  menu({ locale: 'ko' })
  await screen.findByText('Career talk')
  expect(screen.getByRole('button', { name: '새 대화' })).toBeTruthy()
  expect(screen.getByRole('button', { name: '우리가 알고 있는 내 정보' })).toBeTruthy()
  expect(screen.getByRole('link', { name: '크레딧 충전' }).getAttribute('href')).toBe('/pricing')
})

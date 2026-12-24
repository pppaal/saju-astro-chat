import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react'
import { useSession } from 'next-auth/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AboutYou, useAboutLine, type AboutYouProps } from '@/components/counselor/chat/AboutYou'
import { ChatScreen } from '@/components/counselor/chat/ChatScreen'
import { ChatStart } from '@/components/counselor/chat/ChatStart'
import { CREDIT_UPDATE_EVENT } from '@/lib/api/ApiClient'

const session = (status: 'authenticated' | 'unauthenticated') =>
  vi.mocked(useSession).mockReturnValue({ status, data: null, update: vi.fn() } as never)

const credits = (remaining: number) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: true, json: async () => ({ data: { credits: { remaining } } }) }))
  )

beforeEach(() => {
  localStorage.clear()
  session('unauthenticated')
  credits(12)
})

describe('ChatScreen', () => {
  const screenOf = (props: Partial<Parameters<typeof ChatScreen>[0]> = {}) =>
    render(
      <ChatScreen locale="en" title="Destiny Counselor" onMenu={vi.fn()} {...props}>
        <p>The conversation</p>
      </ChatScreen>
    )

  it('has one title, one main part and a menu button', () => {
    const onMenu = vi.fn()
    screenOf({ onMenu, menuOpen: false })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Destiny Counselor')
    expect(screen.getAllByRole('main')).toHaveLength(1)
    const menu = screen.getByRole('button', { name: 'Menu' })
    expect(menu.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(menu)
    expect(onMenu).toHaveBeenCalledTimes(1)
  })

  it('shows the credits that are left, and counts again after each question', async () => {
    session('authenticated')
    screenOf()
    const link = await screen.findByRole('link', { name: '12 credits' })
    expect(link.getAttribute('href')).toBe('/pricing')
    credits(1)
    act(() => void window.dispatchEvent(new Event(CREDIT_UPDATE_EVENT)))
    await screen.findByRole('link', { name: '1 credit' })
    credits(0)
    act(() => void window.dispatchEvent(new Event(CREDIT_UPDATE_EVENT)))
    await screen.findByRole('link', { name: 'Get credits' })
  })

  it('keeps the number while the page takes over from its waiting screen', async () => {
    session('authenticated')
    credits(7)
    const { unmount } = screenOf()
    await screen.findByRole('link', { name: '7 credits' })
    unmount()
    screenOf()
    expect(screen.getByRole('link', { name: '7 credits' })).toBeTruthy()
    // It is asked again all the same.
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2))
  })

  it('says which language the name of a chat is in, for the voice that reads it', () => {
    const { unmount } = screenOf({ title: '올해 직장을 옮겨도 될까요?' })
    expect(screen.getByRole('heading', { level: 1 }).lang).toBe('ko')
    unmount()
    screenOf({ title: 'Should I change jobs?' })
    expect(screen.getByRole('heading', { level: 1 }).lang).toBe('en')
  })

  it('shows no number to a guest, and asks for none', () => {
    screenOf()
    expect(screen.queryByRole('link', { name: /credit/ })).toBeNull()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('stands on the part of the screen that a keyboard leaves free', () => {
    const listeners: Record<string, () => void> = {}
    const view = {
      scale: 1,
      offsetTop: 0,
      height: window.innerHeight,
      addEventListener: (name: string, run: () => void) => (listeners[name] = run),
      removeEventListener: vi.fn(),
    }
    vi.stubGlobal('visualViewport', view)
    const { container } = screenOf()
    const root = container.querySelector('[data-paper]') as HTMLElement
    expect(root.style.getPropertyValue('--chat-below')).toBe('0px')
    Object.assign(view, { offsetTop: 40, height: window.innerHeight - 340 })
    listeners.resize()
    expect(root.style.getPropertyValue('--chat-top')).toBe('40px')
    expect(root.style.getPropertyValue('--chat-below')).toBe('300px')
    // Zoomed in with two fingers, to read: the page stays where it is.
    Object.assign(view, { scale: 2 })
    listeners.resize()
    expect(root.style.getPropertyValue('--chat-below')).toBe('0px')
    vi.unstubAllGlobals()
  })
})

describe('ChatStart', () => {
  it('says what one can ask and how it works; an example only fills the box', () => {
    const onExample = vi.fn()
    render(<ChatStart kind="destiny" locale="en" onExample={onExample} />)
    const guest = within(screen.getByTestId('counselor-guest-intro'))
    expect(screen.getByRole('heading', { level: 2 }).textContent).toMatch(/^Ask about love/)
    expect(guest.getByText('Sign up free to get your answer')).toBeTruthy()
    fireEvent.click(guest.getByRole('button', { name: 'Is now a good time to change jobs?' }))
    expect(onExample).toHaveBeenCalledWith('Is now a good time to change jobs?')
  })

  it('leaves the way through away for somebody signed in, and greets them', () => {
    render(<ChatStart kind="destiny" locale="en" greeting="Good to see you, Maya." />)
    expect(screen.queryByTestId('counselor-guest-intro')).toBeNull()
    expect(screen.getByText('Good to see you, Maya.')).toBeTruthy()
  })

  it('opens the form for the two people', () => {
    const onAddPeople = vi.fn()
    render(<ChatStart kind="compat" locale="en" onAddPeople={onAddPeople} />)
    fireEvent.click(screen.getByRole('button', { name: 'Add the two of you' }))
    expect(onAddPeople).toHaveBeenCalledTimes(1)
  })
})

describe('AboutYou', () => {
  const MAYA = {
    name: 'Maya',
    date: '1991-03-04',
    time: '14:35',
    city: 'Chicago, United States',
    sex: 'female' as const,
  }
  const RILEY = { name: 'Riley', date: '1990-01-02', timeUnknown: true, relation: 'Partner' }

  function about(props: Partial<AboutYouProps> = {}) {
    const all: AboutYouProps = {
      kind: 'destiny',
      locale: 'en',
      people: [MAYA],
      open: false,
      onOpen: vi.fn(),
      onClose: vi.fn(),
      onCorrect: vi.fn(),
      onSomeoneElse: vi.fn(),
      hidden: false,
      onHide: vi.fn(),
      ...props,
    }
    return { ...all, ...render(<AboutYou {...all} />) }
  }

  it('says in one line whom the answers are about, and opens the rest', () => {
    const { onOpen } = about()
    fireEvent.click(screen.getByRole('button', { name: 'Maya, born Mar 4, 1991' }))
    expect(onOpen).toHaveBeenCalledTimes(1)
  })

  it('asks for a birthday while there is none', () => {
    const { onCorrect, unmount } = about({ people: [] })
    fireEvent.click(screen.getByRole('button', { name: 'Add your birthday' }))
    expect(onCorrect).toHaveBeenCalledTimes(1)
    unmount()
    about({ people: [], kind: 'compat' })
    expect(screen.getByRole('button', { name: 'Add the two of you' })).toBeTruthy()
  })

  it('leaves that to the button in the start of the chat when there is one', () => {
    const { rerender, ...props } = about({ people: [], kind: 'compat', askedBelow: true })
    expect(screen.queryByRole('button', { name: 'Add the two of you' })).toBeNull()
    rerender(<AboutYou {...props} people={[MAYA, RILEY]} />)
    expect(screen.getByRole('button', { name: 'Maya and Riley' })).toBeTruthy()
  })

  it('shows all that is known, and what is not', () => {
    about({ open: true, people: [{ ...MAYA, city: '', sex: '' }] })
    const sheet = screen.getByRole('dialog', { name: 'What we know about you' })
    const facts = within(sheet)
      .getAllByRole('term')
      .map((term) => [term.textContent, term.nextElementSibling?.textContent])
    expect(facts).toEqual([
      ['Name', 'Maya'],
      ['Birth date', 'Mar 4, 1991'],
      ['Birth time', '2:35 PM'],
      ['City of birth', 'Not given'],
      ['Gender', 'Not given'],
    ])
  })

  it('can be corrected, changed for somebody else, and put away', () => {
    const { onCorrect, onSomeoneElse, onHide, onClose } = about({ open: true })
    const sheet = within(screen.getByRole('dialog'))
    fireEvent.click(sheet.getByRole('button', { name: 'Correct this' }))
    expect(onCorrect).toHaveBeenCalledTimes(1)
    fireEvent.click(sheet.getByRole('button', { name: 'Ask about someone else' }))
    expect(onSomeoneElse).toHaveBeenCalledTimes(1)
    fireEvent.click(sheet.getByRole('button', { name: 'Hide the line under the title' }))
    expect(onHide).toHaveBeenCalledWith(true)
    expect(onClose).toHaveBeenCalledTimes(3)
  })

  it('stays reachable from the menu while its line is put away', () => {
    const { onHide } = about({ hidden: true, open: true })
    expect(screen.queryByRole('button', { name: /born Mar/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Show the line under the title' }))
    expect(onHide).toHaveBeenCalledWith(false)
  })

  it('knows both people, who they are to each other, and earlier pairs', () => {
    const onPick = vi.fn()
    const { onClose } = about({
      kind: 'compat',
      people: [MAYA, RILEY],
      open: true,
      others: [{ label: 'Maya and Sam', onPick }],
    })
    expect(screen.getByRole('button', { name: 'Maya and Riley' })).toBeTruthy()
    const sheet = within(screen.getByRole('dialog', { name: 'The two people in this chat' }))
    expect(sheet.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Maya',
      'Riley',
      'Your other pairs',
    ])
    expect(sheet.getByText('Not known (we count from noon)')).toBeTruthy()
    expect(sheet.getByText('Partner')).toBeTruthy()
    fireEvent.click(sheet.getByRole('button', { name: 'Maya and Sam' }))
    expect(onPick).toHaveBeenCalledTimes(1)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('says so when nothing is known, and offers the form', () => {
    const { onCorrect } = about({ people: [], open: true })
    const sheet = within(screen.getByRole('dialog', { name: 'What we know about you' }))
    expect(sheet.getByText('You haven’t told us anything yet.')).toBeTruthy()
    fireEvent.click(sheet.getByRole('button', { name: 'Add your birthday' }))
    expect(onCorrect).toHaveBeenCalledTimes(1)
  })

  it('remembers on this device that the line is put away', () => {
    const { result, unmount } = renderHook(() => useAboutLine())
    expect(result.current[0]).toBe(false)
    act(() => result.current[1](true))
    expect(result.current[0]).toBe(true)
    unmount()
    const again = renderHook(() => useAboutLine())
    expect(again.result.current[0]).toBe(true)
    act(() => again.result.current[1](false))
    expect(localStorage.length).toBe(0)
  })
})

it('waits for nothing that never comes', async () => {
  session('authenticated')
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => {
      throw new Error('offline')
    })
  )
  render(
    <ChatScreen locale="ko" title="운명 상담사">
      <p>대화</p>
    </ChatScreen>
  )
  await waitFor(() => expect(fetch).toHaveBeenCalled())
  expect(screen.queryByRole('link')).toBeNull()
  expect(screen.getByRole('button', { name: '메뉴' })).toBeTruthy()
})

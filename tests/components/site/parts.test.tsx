import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { useSession, signOut } from 'next-auth/react'
import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Accordion } from '@/components/site/Accordion'
import { Button, ButtonLink } from '@/components/site/Button'
import { useDialog } from '@/components/site/Dialog'
import { InkArt } from '@/components/site/InkArt'
import { Loading } from '@/components/site/Loading'
import { Notice, type NoticeKind } from '@/components/site/Notice'
// Both are fetched on demand. Read once here, so a slow machine cannot fail a test.
import '@/components/site/QuestionWindow'
import '@/components/site/SiteMenu'
import { SitePage } from '@/components/site/SitePage'
import { Toasts, useToast } from '@/components/site/Toast'
import { ToastProvider } from '@/components/ui/Toast'
import { I18nProvider } from '@/i18n/I18nProvider'
import { axe } from '../../a11y/axe-helper'

vi.mock('next/navigation', () => ({ usePathname: vi.fn(() => '/contact') }))
vi.mock('next-auth/react', () => ({
  useSession: vi.fn(),
  signOut: vi.fn(),
  signIn: vi.fn(),
  getProviders: vi.fn(async () => ({})),
}))
vi.mock('@/lib/auth/clearClientCache', () => ({
  clearClientCacheAndSignOut: vi.fn(async (then: () => void) => then()),
}))

const visitor = { data: null, status: 'unauthenticated', update: vi.fn() } as const
const member = {
  data: { user: { name: 'Provider Name' }, expires: '2099-01-01' },
  status: 'authenticated',
  update: vi.fn(),
} as const

const show = (page: ReactNode) =>
  render(
    <I18nProvider initialLocale="en">
      <ToastProvider>{page}</ToastProvider>
    </I18nProvider>
  )

beforeEach(() => {
  vi.mocked(useSession).mockReturnValue(visitor)
  vi.mocked(usePathname).mockReturnValue('/contact')
  vi.stubGlobal('scrollTo', vi.fn())
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: true, json: async () => ({ user: { name: ' Profile Name ' } }) }))
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('SitePage', () => {
  it('has one header, one main that the skip link points at, one h1 and one footer', async () => {
    const { container } = show(
      <SitePage locale="en" title="Get in touch" lead="Write to us." art="horn">
        <p>Text</p>
      </SitePage>
    )
    expect(container.querySelectorAll('header')).toHaveLength(1)
    expect(container.querySelectorAll('main#main-content')).toHaveLength(1)
    expect(container.querySelectorAll('footer')).toHaveLength(1)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(container.querySelector('[data-paper]')).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
  })

  it('offers something free in the header, another action, or none', () => {
    const { rerender } = show(<SitePage locale="en" title="A" />)
    expect(screen.getByRole('link', { name: 'Try it free' }).getAttribute('href')).toBe('/free')
    const again = (page: ReactNode) =>
      rerender(
        <I18nProvider initialLocale="en">
          <ToastProvider>{page}</ToastProvider>
        </I18nProvider>
      )
    again(<SitePage locale="en" title="A" action={{ label: 'Ask', href: '/tarot' }} />)
    expect(screen.getByRole('link', { name: 'Ask' })).toBeTruthy()
    again(<SitePage locale="en" title="A" action={null} />)
    expect(screen.queryByRole('link', { name: 'Try it free' })).toBeNull()
  })
})

describe('SiteMenu', () => {
  const open = () => {
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }))
    return screen.findByRole('dialog', { name: 'Menu' })
  }

  it('shows a visitor the services, the account links, the small links and a way to sign in', async () => {
    show(<SitePage locale="en" title="A" />)
    const menu = await open()
    const hrefs = within(menu)
      .getAllByRole('link')
      .map((a) => a.getAttribute('href'))
    expect(hrefs).toEqual([
      '/',
      '/calendar',
      '/destiny-counselor',
      '/tarot/daily',
      '/2027',
      '/compatibility/free',
      '/compatibility/counselor',
      '/tarot',
      '/profile',
      '/pricing',
      '/policy/terms',
      '/policy/privacy',
      '/policy/refund',
      '/about',
      '/faq',
      '/blog',
      '/contact',
    ])
    fireEvent.click(within(menu).getByRole('button', { name: 'Sign in' }))
    expect(within(menu).getByRole('button', { name: /Continue with Google/ })).toBeTruthy()
    expect((within(menu).getByRole('checkbox') as HTMLInputElement).checked).toBe(false)
    expect((await axe(document.body)).violations).toEqual([])
  })

  it('shows a member the name from the profile, then signs out', async () => {
    vi.mocked(useSession).mockReturnValue(member)
    vi.mocked(usePathname).mockReturnValue('/tarot')
    show(<SitePage locale="en" title="A" />)
    const menu = await open()
    expect(await within(menu).findByText('Signed in as Profile Name')).toBeTruthy()
    expect(within(menu).getByRole('link', { name: 'My tarot readings' })).toBeTruthy()
    fireEvent.click(within(menu).getByRole('button', { name: 'Sign out' }))
    await waitFor(() => expect(signOut).toHaveBeenCalledWith({ callbackUrl: '/' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('closes with Escape and gives the focus back', async () => {
    show(<SitePage locale="en" title="A" />)
    screen.getByRole('button', { name: 'Menu' }).focus()
    const menu = await open()
    await waitFor(() => expect(document.activeElement).toBe(menu))
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Menu' }))
    expect(document.body.style.position).toBe('')
  })
})

describe('Button', () => {
  it('cannot be pressed twice while it is busy, and sends no form again', () => {
    const onClick = vi.fn()
    const onSubmit = vi.fn()
    render(
      <form onSubmit={onSubmit}>
        <Button busy busyLabel="Saving" onClick={onClick}>
          Save
        </Button>
        <Button type="submit" busy busyLabel="Sending">
          Send
        </Button>
      </form>
    )
    const button = screen.getByRole('button', { name: 'Saving' })
    fireEvent.click(button)
    fireEvent.click(screen.getByRole('button', { name: 'Sending' }))
    expect(onClick).not.toHaveBeenCalled()
    expect(onSubmit).not.toHaveBeenCalled()
    expect(button.getAttribute('type')).toBe('button')
    // A disabled button would lose the keyboard focus, and with it the place in the window.
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(button).toBeEnabled()
  })

  it('says that it is used up when the screen says so', () => {
    render(<Button aria-disabled>No more draws</Button>)
    const button = screen.getByRole('button', { name: 'No more draws' })
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(button).not.toHaveAttribute('aria-busy')
  })

  it('links out with a plain link and a safe new tab', () => {
    render(
      <ButtonLink href="https://example.com" newTab>
        Out
      </ButtonLink>
    )
    const link = screen.getByRole('link', { name: 'Out' })
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toBe('noopener noreferrer')
  })
})

describe('Notice', () => {
  const KINDS: NoticeKind[] = ['error', 'notFound', 'empty', 'offline', 'expired', 'noAccess']

  it.each(KINDS)('has a drawing and plain words in both languages: %s', (kind) => {
    const { container, rerender } = render(<Notice kind={kind} locale="en" as="h1" />)
    const en = container.textContent
    expect(container.querySelector('img')?.getAttribute('alt')).toBe('')
    expect(en).not.toMatch(/[가-힣]/)
    rerender(<Notice kind={kind} locale="ko" as="h1" />)
    expect(container.textContent).toMatch(/[가-힣]/)
  })

  it('makes the first action the main one and shows the code', () => {
    const retry = vi.fn()
    render(
      <Notice
        kind="error"
        locale="en"
        code="a1b2"
        actions={[
          { label: 'Try again', onClick: retry },
          { label: 'Home page', href: '/' },
        ]}
      />
    )
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(retry).toHaveBeenCalledOnce()
    expect(screen.getByRole('link', { name: 'Home page' }).getAttribute('href')).toBe('/')
    expect(screen.getByRole('alert').textContent).toContain('Error code a1b2')
    expect(screen.getByRole('link', { name: 'send us the code' }).getAttribute('href')).toBe(
      '/contact'
    )
  })

  it('has room for a third, small way out and says when a button is at work', async () => {
    const again = vi.fn()
    const { container } = render(
      <Notice
        kind="error"
        locale="en"
        as="h1"
        actions={[
          { label: 'Try again', onClick: again, busy: true, busyLabel: 'Trying again' },
          { label: 'Edit your details', onClick: vi.fn() },
          { label: 'Home page', href: '/' },
        ]}
      />
    )
    const button = screen.getByRole('button', { name: 'Trying again' })
    fireEvent.click(button)
    expect(again).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Edit your details' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Home page' })).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('useDialog', () => {
  let answer: boolean | undefined
  function Page() {
    const { ask, tell, dialog } = useDialog('en')
    return (
      <>
        {dialog}
        <Button
          onClick={async () => {
            answer = await ask({
              title: 'Delete this reading?',
              text: 'It is gone for good.',
              yes: 'Delete',
            })
          }}
        >
          Ask
        </Button>
        <Button onClick={() => void tell({ title: 'Saved' })}>Tell</Button>
      </>
    )
  }

  beforeEach(() => {
    answer = undefined
  })

  it('answers yes only when the button that says so is pressed', async () => {
    render(<Page />)
    fireEvent.click(screen.getByRole('button', { name: 'Ask' }))
    expect(await screen.findByRole('dialog', { name: 'Delete this reading?' })).toBeTruthy()
    expect((await axe(document.body)).violations).toEqual([])
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Delete' })))
    expect(answer).toBe(true)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it.each([
    ['Cancel', () => fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))],
    ['Escape', () => fireEvent.keyDown(document, { key: 'Escape' })],
    ['a tap beside it', () => fireEvent.click(screen.getByRole('dialog'))],
  ])('means no after %s', async (_name, leave) => {
    render(<Page />)
    fireEvent.click(screen.getByRole('button', { name: 'Ask' }))
    await screen.findByRole('dialog')
    await act(async () => leave())
    expect(answer).toBe(false)
  })

  it('tells one thing with one button', async () => {
    render(<Page />)
    fireEvent.click(screen.getByRole('button', { name: 'Tell' }))
    const dialog = await screen.findByRole('dialog', { name: 'Saved' })
    expect(within(dialog).getAllByRole('button')).toHaveLength(1)
    await act(async () => fireEvent.click(within(dialog).getByRole('button', { name: 'OK' })))
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('Toast', () => {
  function Save() {
    const toast = useToast()
    return (
      <>
        <Button onClick={() => toast.success('Saved')}>Save</Button>
        <Button onClick={() => toast.error('That didn’t save')}>Break</Button>
      </>
    )
  }
  const tap = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
  const messages = () => screen.getByRole('region', { name: 'Messages' })

  it('shows the message inside the page and closes it', () => {
    show(
      <SitePage locale="en" title="A">
        <Save />
      </SitePage>
    )
    tap('Save')
    expect(within(messages()).getByText('Saved')).toBeTruthy()
    tap('Close message')
    expect(within(messages()).queryByText('Saved')).toBeNull()
  })

  it('is the same on an old page, and an error interrupts, says it once and stays longer', () => {
    vi.useFakeTimers()
    show(
      <>
        <Save />
        <Toasts locale="en" />
      </>
    )
    tap('Save')
    tap('Break')
    tap('Break')
    expect(within(messages()).getAllByRole('alert')).toHaveLength(1)
    expect(within(messages()).getByRole('alert')).toHaveTextContent('That didn’t save')
    act(() => void vi.advanceTimersByTime(6_000))
    expect(within(messages()).queryByText('Saved')).toBeNull()
    expect(within(messages()).getByRole('alert')).toBeVisible()
    act(() => void vi.advanceTimersByTime(6_000))
    expect(within(messages()).queryByRole('alert')).toBeNull()
    vi.useRealTimers()
  })
})

describe('small parts', () => {
  it('InkArt keeps its space free and is silent when it only decorates', () => {
    const { container } = render(<InkArt name="moon" height={150} />)
    const img = container.querySelector('img')
    expect(img?.getAttribute('src')).toMatch(/^\/ink\/v\d+\/moon\.svg$/)
    expect(Number(img?.getAttribute('width'))).toBeGreaterThan(50)
    expect(img?.getAttribute('alt')).toBe('')
  })

  it('Accordion works without a script and can be linked to', () => {
    const { container } = render(
      <Accordion items={[{ id: 'refunds', title: 'Can I get a refund?', body: <p>Yes.</p> }]} />
    )
    expect(container.querySelector('details#refunds > summary h3')?.textContent).toBe(
      'Can I get a refund?'
    )
  })

  it('Loading says so to a screen reader', () => {
    render(<Loading locale="en" label="Drawing your chart" />)
    expect(screen.getByRole('status').textContent).toBe('Drawing your chart')
  })
})

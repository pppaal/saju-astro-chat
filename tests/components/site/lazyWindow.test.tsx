/** Windows whose code comes when they open: they must open, and never leave a tap without an answer. */
import { useEffect } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'

vi.mock('next-auth/react', () => ({ useSession: () => ({ status: 'unauthenticated' }) }))
vi.mock('@/lib/metrics/trackFunnelEvent', () => ({ trackFunnelEvent: vi.fn() }))
// Offline, or a deploy in between: the file with the window is gone.
vi.mock('@/components/auth/LoginRequiredModal', () => {
  throw new Error('Failed to load chunk')
})
vi.mock('@/components/site/QuestionWindow', () => {
  throw new Error('Failed to load chunk')
})

import { useDialog } from '@/components/site/Dialog'
import { lazyWindow } from '@/components/site/lazyWindow'
import { LoginModalProvider, useLoginModal } from '@/contexts/LoginModalContext'

afterEach(() => {
  vi.restoreAllMocks()
  sessionStorage.clear()
})

describe('lazyWindow', () => {
  it('fetches the window when it opens, and the page around it stays', async () => {
    const load = vi.fn(async () => ({
      default: ({ name }: { name: string }) => <p>Window for {name}</p>,
    }))
    const Window = lazyWindow(load, () => null)
    const page = (open: boolean) => (
      <>
        <p>The page</p>
        {open && <Window name="Ann" />}
      </>
    )
    const { rerender } = render(page(false))
    expect(load).not.toHaveBeenCalled()

    rerender(page(true))
    expect(screen.getByText('The page')).toBeVisible()
    expect(await screen.findByText('Window for Ann')).toBeInTheDocument()
  })

  it('puts the other way in its place when the code cannot be fetched', async () => {
    const other = vi.fn()
    const Window = lazyWindow<{ name: string }>(
      () => Promise.reject(new Error('Failed to load chunk')),
      function Other({ name }) {
        useEffect(() => other(name), [name])
        return null
      }
    )
    render(<Window name="Ann" />)
    await waitFor(() => expect(other).toHaveBeenCalledWith('Ann'))
  })
})

describe('the sign-in window without its code', () => {
  function Opener() {
    const { showLogin } = useLoginModal()
    return <button onClick={() => showLogin('/2027?date=1992-03-14', 'year_report')}>open</button>
  }

  it('goes to the sign-in page, which brings people back to the same place', async () => {
    const assign = vi.spyOn(window.location, 'assign').mockImplementation(() => undefined)
    render(
      <LoginModalProvider>
        <Opener />
      </LoginModalProvider>
    )
    fireEvent.click(screen.getByText('open'))
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(1))
    const target = new URL(String(assign.mock.calls[0][0]), 'http://localhost')
    expect(target.pathname).toBe('/auth/signin')
    expect(target.searchParams.get('callbackUrl')).toContain('/2027?date=1992-03-14')
  })
})

describe('a question without its code', () => {
  const answers: boolean[] = []
  function Asker() {
    const { ask, dialog } = useDialog('en')
    return (
      <>
        {dialog}
        <button
          onClick={async () => void answers.push(await ask({ title: 'Delete?', yes: 'Delete' }))}
        >
          ask
        </button>
      </>
    )
  }

  it('loads the page again, once, and never answers yes by itself', async () => {
    const reload = vi.spyOn(window.location, 'reload').mockImplementation(() => undefined)
    const { unmount } = render(<Asker />)
    fireEvent.click(screen.getByText('ask'))
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1))
    unmount()

    // The page is back and the file is still missing: no loop, the question just counts as "no".
    render(<Asker />)
    fireEvent.click(screen.getByText('ask'))
    await waitFor(() => expect(answers).toEqual([false, false]))
    expect(reload).toHaveBeenCalledTimes(1)
  })
})

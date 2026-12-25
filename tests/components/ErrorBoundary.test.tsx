/** The one ErrorBoundary: around the whole app (plain full screen) and around the counselor's chat. */
import React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'

vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn() } }))

import { ErrorBoundary } from '@/components/ErrorBoundary'
import { logger } from '@/lib/logger'

function Page({ broken = true, error = new Error('secret table is missing') }) {
  if (broken) throw error
  return <p>All good</p>
}

describe('ErrorBoundary', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    window.sessionStorage.clear()
  })
  afterEach(() => vi.restoreAllMocks())

  it('shows its children while nothing is wrong', () => {
    render(
      <ErrorBoundary>
        <Page broken={false} />
      </ErrorBoundary>
    )
    expect(screen.getByText('All good')).toBeInTheDocument()
  })

  it('shows the plain screen: what happened, what it cost, two ways on that need no script', () => {
    render(
      <ErrorBoundary>
        <Page />
      </ErrorBoundary>
    )
    const alert = screen.getByRole('alert')
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('This page stopped working')
    expect(alert).toHaveTextContent('never uses credits')
    // An empty href is this same address: the browser loads it from scratch.
    expect(screen.getByText('Try again')).toHaveAttribute('href', '')
    expect(screen.getByRole('link', { name: 'Home page' })).toHaveAttribute('href', '/')
    // The skip link of the root layout still leads somewhere.
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main-content')
  })

  it('never shows the message of the error, only its code', () => {
    render(
      <ErrorBoundary>
        <Page error={Object.assign(new Error('secret table is missing'), { digest: 'c0de1' })} />
      </ErrorBoundary>
    )
    expect(document.body.textContent).not.toContain('secret table')
    expect(screen.getByRole('alert')).toHaveTextContent('Error code c0de1')
  })

  it('writes the error to our log and tells the page about it', () => {
    const onError = vi.fn()
    render(
      <ErrorBoundary onError={onError}>
        <Page />
      </ErrorBoundary>
    )
    expect(logger.error).toHaveBeenCalledWith(
      '[ErrorBoundary] caught an error:',
      expect.objectContaining({ error: expect.any(Error), errorInfo: expect.any(Object) })
    )
    expect(onError).toHaveBeenCalledWith(
      expect.any(Error),
      expect.objectContaining({ componentStack: expect.any(String) })
    )
  })

  it('shows the page’s own fallback, and tries the children again when resetKey changes', () => {
    const chat = (key: number, broken: boolean) => (
      <ErrorBoundary resetKey={key} fallback={<p>The chat broke</p>}>
        <Page broken={broken} />
      </ErrorBoundary>
    )
    const { rerender } = render(chat(0, true))
    expect(screen.getByText('The chat broke')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()

    rerender(chat(0, false)) // same key: stays, or a crash would flicker on every render
    expect(screen.getByText('The chat broke')).toBeInTheDocument()

    rerender(chat(1, false))
    expect(screen.getByText('All good')).toBeInTheDocument()
  })

  it('loads the page again once when a release took a file away', () => {
    const reload = vi.fn()
    vi.stubGlobal('location', { ...window.location, reload })
    const gone = Object.assign(new Error('Failed to load chunk 42'), { name: 'ChunkLoadError' })
    render(
      <ErrorBoundary>
        <Page error={gone} />
      </ErrorBoundary>
    )
    expect(reload).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('alert')).toBeNull()
    vi.unstubAllGlobals()
  })
})

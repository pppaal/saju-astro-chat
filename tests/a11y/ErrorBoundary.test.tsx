/** Accessibility of the screens that stand in for something that broke. */
import React from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { axe } from './axe-helper'

vi.mock('@/lib/logger', () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

import '@/components/site/NoticeScreen' // fetched lazily: loaded here first, so no test waits for it
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { ChatErrorFallback } from '@/components/counselor/ChatErrorFallback'

function Broken(): never {
  throw new Error('Test error')
}

describe('Accessibility: error screens', () => {
  beforeEach(() => {
    cleanup()
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  it('the plain full screen', async () => {
    const { container } = render(
      <ErrorBoundary>
        <Broken />
      </ErrorBoundary>
    )
    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect((await axe(container)).violations).toHaveLength(0)
  })

  it('the notice in place of a broken chat', async () => {
    const { container } = render(<ChatErrorFallback locale="en" onNewChat={() => {}} />)
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Open the chat again' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Start a new chat' })).toBeInTheDocument()
    expect((await axe(container)).violations).toHaveLength(0)
  })
})

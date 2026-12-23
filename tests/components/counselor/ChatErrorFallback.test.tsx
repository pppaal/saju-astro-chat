import React from 'react'
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import '@/components/site/NoticeScreen' // fetched lazily: loaded here first, so no test waits for it
import { ChatErrorFallback } from '@/components/counselor/ChatErrorFallback'

describe('ChatErrorFallback', () => {
  it('says what is kept, opens the chat again, or starts a new one', async () => {
    const reload = vi.fn()
    vi.stubGlobal('location', { ...window.location, reload })
    const onNewChat = vi.fn()
    render(<ChatErrorFallback locale="en" onNewChat={onNewChat} />)

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('The chat stopped working')
    expect(alert).toHaveTextContent('If you’re signed in, your chat is saved')
    expect(alert).toHaveTextContent('you won’t pay for it twice')

    fireEvent.click(screen.getByRole('button', { name: 'Open the chat again' }))
    expect(reload).toHaveBeenCalledTimes(1)
    expect(onNewChat).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Start a new chat' }))
    expect(onNewChat).toHaveBeenCalledTimes(1)
    vi.unstubAllGlobals()
  })
})

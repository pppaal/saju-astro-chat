/**
 * Below an answer that did not reach its end — both chats show the same line and
 * the same button, and a full answer shows neither.
 */
import React from 'react'
import { describe, it, expect, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'

vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))
vi.mock('@/components/destiny-map/chat-panels', () => ({
  ChatInputArea: () => null,
  DataSourceToggles: () => null,
}))
vi.mock('@/components/counselor/LastFreeQuestionNotice', () => ({ default: () => null }))

import MessageRow from '@/components/destiny-map/MessageRow'
import { CompatChatArea } from '@/app/compatibility/counselor/CompatChatArea'

type Answer = { content: string; incomplete?: boolean; noCreditUsed?: boolean }
const styles = new Proxy({} as Record<string, string>, { get: (_t, k) => String(k) })

const showOne = (answer: Answer, onRetry?: () => void, lang: 'en' | 'ko' = 'en') =>
  render(
    <MessageRow
      message={{ role: 'assistant', ...answer }}
      index={1}
      lang={lang}
      styles={styles}
      onRetry={onRetry}
    />
  )
const showTwo = (answers: Answer[], retry = vi.fn(), isLoading = false) =>
  render(
    <CompatChatArea
      {...({
        isKo: false,
        locale: 'en',
        messages: answers.flatMap((a) => [
          { role: 'user', content: 'Are we a match?' },
          { role: 'assistant', ...a },
        ]),
        isLoading,
        error: null,
        followUpQuestions: [],
        retryLastAnswer: retry,
        clarifier: { buttonProps: {}, buttonLabel: '' },
        messagesEndRef: { current: null },
      } as unknown as React.ComponentProps<typeof CompatChatArea>)}
    />
  )
const CUT: Answer = { content: 'You two are', incomplete: true, noCreditUsed: true }
const LINE = 'This answer was cut off. No credit was used.'

describe('an answer that broke off', () => {
  it('counselor for one person: part, line and button', () => {
    const retry = vi.fn()
    showOne(CUT, retry)
    expect(screen.getByText('You two are')).toBeTruthy()
    expect(screen.getByText(LINE)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(retry).toHaveBeenCalledTimes(1)
  })

  it('counselor for two: the same', () => {
    const retry = vi.fn()
    showTwo([CUT], retry)
    expect(screen.getByText('You two are')).toBeTruthy()
    expect(screen.getByText(LINE)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(retry).toHaveBeenCalledTimes(1)
  })

  it('an earlier one keeps its line; only the last one has the button', () => {
    const { unmount } = showTwo([CUT, { content: 'A full answer.' }])
    expect(screen.getByText(LINE)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
    unmount()
    showTwo([CUT], vi.fn(), true)
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
  })

  it('nothing is claimed before the server has said it', () => {
    showOne({ content: '', incomplete: true }, vi.fn())
    expect(
      screen.getByText('This answer did not come through. You only pay for a full answer.')
    ).toBeTruthy()
  })

  it('in Korean', () => {
    showOne(CUT, vi.fn(), 'ko')
    expect(screen.getByText('답변이 끊겼어요. 크레딧은 쓰지 않았어요.')).toBeTruthy()
    expect(screen.getByRole('button', { name: '다시 시도' })).toBeTruthy()
  })
})

it('a full answer has neither line nor button', () => {
  const { unmount } = showOne({ content: 'All of it.' })
  expect(screen.queryByText(/cut off|credit/)).toBeNull()
  unmount()
  showTwo([{ content: 'All of it.' }])
  expect(screen.queryByText(/cut off|credit was/)).toBeNull()
  expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
})

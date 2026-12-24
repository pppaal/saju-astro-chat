// What the page saves and what the server saved, put together: the answer that
// was paid stays. The UPDATE itself is tested on a Postgres engine in
// tests/app/api/counselor/{savedAnswer,chat-history/cutOffAnswer}.test.ts.
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/db/prisma', () => ({ prisma: {} }))

import { answerInChat, keepSavedAnswer, type SavedMessage } from '@/lib/counselor/savedExchange'

const user = (content: string, more: Partial<SavedMessage> = {}): SavedMessage => ({
  role: 'user',
  content,
  ...more,
})
const said = (content: string, more: Partial<SavedMessage> = {}): SavedMessage => ({
  role: 'assistant',
  content,
  ...more,
})
const OPEN = { openTurn: { id: 'k', about: 'a', at: 1 } }
const FULL = 'In spring, rest.'

describe('answerInChat', () => {
  it('gives the full answer to the last time the question was asked', () => {
    const chat = [user('Q'), said('One.'), user('Other'), said('Else.'), user('Q'), said('Two.')]
    expect(answerInChat(chat, 'Q')).toBe('Two.')
  })
  it.each([
    ['only a part came', [user('Q'), said('In sp', { incomplete: true })]],
    ['nothing came', [user('Q')]],
    ['the answer is empty', [user('Q'), said(' ')]],
    ['the question is not there', [user('Other'), said('Else.')]],
    ['there is no chat', null],
  ])('null when %s', (_name, chat) => {
    expect(answerInChat(chat, 'Q')).toBeNull()
  })
})

describe('keepSavedAnswer', () => {
  const saved = [user('Hi'), said('Hello.'), user('Q', { turn: 'k' }), said(FULL)]

  it.each([
    ['the open question', [user('Q', OPEN)]],
    ['a part of the answer', [user('Q', OPEN), said('In sp', { incomplete: true })]],
  ])('%s from the page: the full answer of the server stays', (_name, end) => {
    const kept = keepSavedAnswer([user('Hi'), said('Hello.'), ...end], saved)
    expect(kept).toEqual([user('Hi'), said('Hello.'), user('Q'), said(FULL)])
  })

  it('a chat of the page that ends with a full answer is taken as it is', () => {
    const incoming = [user('Hi'), said('Hello.'), user('Q'), said('Another text.')]
    expect(keepSavedAnswer(incoming, saved)).toBe(incoming)
  })

  it('the same question, asked again after its answer, is a new one', () => {
    const incoming = [...saved, user('Q', OPEN)]
    expect(keepSavedAnswer(incoming, saved)).toBe(incoming)
  })

  it('nothing saved, or no answer in it: taken as it is', () => {
    const incoming = [user('Q', OPEN)]
    expect(keepSavedAnswer(incoming, null)).toBe(incoming)
    expect(keepSavedAnswer(incoming, [user('Q', OPEN)])).toBe(incoming)
  })
})

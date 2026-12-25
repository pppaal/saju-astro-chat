/**
 * 상담사의 긴 답이 다음 질문과 저장을 막지 않는가 — 답 하나가 한도를 넘으면 그 뒤의 모든 요청이 거절되기
 * 때문이다. 묻는 사람의 글과 다른 채팅의 한도는 그대로여야 한다.
 */
import { describe, expect, it } from 'vitest'
import {
  compatibilityCounselorRequestSchema,
  counselorRealtimeRequestSchema,
  counselorSessionSaveRequestSchema,
} from '@/lib/api/zodValidation'
import { chatMessageSchema } from '@/lib/api/zodValidation/common'
import { resolveLlmPolicy } from '@/lib/config/llm-policy'
import { COUNSELOR_MESSAGE_LIMITS } from '@/lib/constants/api-limits'

const answer = (n: number) => ({ role: 'assistant', content: '가'.repeat(n) })
const question = (n: number) => ({ role: 'user', content: '가'.repeat(n) })
const solo = (messages: unknown[]) =>
  counselorRealtimeRequestSchema.safeParse({ birthDate: '1994-05-17', messages }).success
const person = (name: string) => ({ name, date: '1994-05-17', time: '08:30' })
const couple = (messages: unknown[]) =>
  compatibilityCounselorRequestSchema.safeParse({ persons: [person('A'), person('B')], messages })
    .success
const saved = (messages: unknown[]) =>
  counselorSessionSaveRequestSchema.safeParse({ sessionId: 's1', messages }).success

describe('a long counselor answer in the history', () => {
  it('does not refuse the next question or the saving', () => {
    for (const n of [11_000, 20_001, 60_000]) {
      const chat = [question(10), answer(n), question(10)]
      expect([n, solo(chat), couple(chat), saved(chat)]).toEqual([n, true, true, true])
    }
  })

  it('has a wall above the most our own output cap can produce', () => {
    for (const feature of ['counselor.realtime', 'compatibility.counselor'])
      expect(resolveLlmPolicy(feature).maxTotalOutputChars).toBeLessThan(
        COUNSELOR_MESSAGE_LIMITS.ANSWER
      )
  })

  it('still refuses what nobody could have answered', () => {
    const chat = [answer(COUNSELOR_MESSAGE_LIMITS.ANSWER + 1), question(10)]
    expect([solo(chat), couple(chat), saved(chat)]).toEqual([false, false, false])
  })
})

describe('what a visitor writes', () => {
  it('keeps the limits it had', () => {
    expect(solo([question(20_000)])).toBe(true)
    expect(solo([question(20_001)])).toBe(false)
    expect(solo([{ content: 'a'.repeat(20_001) }])).toBe(false)
    expect(couple([question(10_000)])).toBe(true)
    expect(couple([question(10_001)])).toBe(false)
    expect(saved([question(10_001)])).toBe(false)
  })
})

it('other chats keep the common limit', () => {
  expect(chatMessageSchema.safeParse(answer(10_000)).success).toBe(true)
  expect(chatMessageSchema.safeParse(answer(10_001)).success).toBe(false)
})

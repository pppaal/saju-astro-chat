import { expect, it } from 'vitest'
import { CHAT_LIMITS, CHAT_TIMINGS } from '@/components/destiny-map/chat-constants'

it('waits for the first word of an answer, and longer between two words of it', () => {
  expect(CHAT_TIMINGS.HEADER_TIMEOUT).toBe(30_000)
  expect(CHAT_TIMINGS.CHUNK_IDLE_TIMEOUT).toBe(45_000)
  expect(CHAT_LIMITS.SLOW_CONNECTION_THRESHOLD).toBeLessThan(CHAT_TIMINGS.HEADER_TIMEOUT)
})

it('asks again twice at most, a second later at first', () => {
  expect(CHAT_LIMITS.MAX_RETRY_ATTEMPTS).toBe(2)
  expect(CHAT_TIMINGS.RETRY_BASE_DELAY).toBe(1000)
})

it('takes a few pages of a file, and offers two questions to go on with', () => {
  expect(CHAT_LIMITS.MAX_CV_CHARS).toBe(6000)
  expect(CHAT_LIMITS.FOLLOWUP_DISPLAY_COUNT).toBe(2)
})

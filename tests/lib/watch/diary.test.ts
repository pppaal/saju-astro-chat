/**
 * 작업이 남기는 "돌았어요" 표시 — 아직 없음과 못 읽음은 다른 말이고, 표시를 남기는 일이 작업을
 * 멈추거나 늦추지 않는다.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const redis = vi.hoisted(() => ({ cacheSet: vi.fn(), cacheGetManyResult: vi.fn() }))
vi.mock('@/lib/cache/redis-cache', () => redis)

import { JOBS, didOf, readRuns, writeRun } from '@/lib/watch/diary'

const NOW = new Date('2027-01-04T06:00:00.000Z')
const DAY = 24 * 60 * 60

beforeEach(() => {
  vi.clearAllMocks()
  redis.cacheSet.mockResolvedValue(true)
})
afterEach(() => vi.useRealTimers())

describe('writeRun', () => {
  it('keeps when it ran, how it went and how many, for forty days', async () => {
    await writeRun('anomaly-check', 'done', 3, NOW)
    expect(redis.cacheSet).toHaveBeenCalledWith(
      'watch:run:anomaly-check',
      { at: NOW.toISOString(), did: 'done', n: 3 },
      40 * DAY
    )
  })

  it('leaves the number out when there is none', async () => {
    await writeRun('sales-ai', 'stopped', undefined, NOW)
    expect(redis.cacheSet.mock.calls[0][1]).toEqual({ at: NOW.toISOString(), did: 'stopped' })
  })

  it('does not throw when the store throws', async () => {
    redis.cacheSet.mockRejectedValue(new Error('away'))
    await expect(writeRun('indexnow', 'done', 1, NOW)).resolves.toBeUndefined()
  })

  it('lets the job go on after two seconds when the store hangs', async () => {
    vi.useFakeTimers()
    redis.cacheSet.mockReturnValue(new Promise(() => {}))
    let over = false
    const write = writeRun('indexnow', 'done').then(() => (over = true))
    await vi.advanceTimersByTimeAsync(1_900)
    expect(over).toBe(false)
    await vi.advanceTimersByTimeAsync(200)
    expect(over).toBe(true)
    await write
  })
})

describe('readRuns', () => {
  it('tells "never ran" from "could not be read"', async () => {
    const mark = { at: NOW.toISOString(), did: 'done', n: 2 }
    redis.cacheGetManyResult.mockResolvedValueOnce({ hit: true, data: [mark, null] })
    expect(await readRuns(['anomaly-check', 'sales-ai'])).toEqual({
      'anomaly-check': mark,
      'sales-ai': 'none',
    })

    redis.cacheGetManyResult.mockResolvedValueOnce({ hit: false, data: null })
    expect(await readRuns(['anomaly-check', 'sales-ai'])).toEqual({
      'anomaly-check': 'unread',
      'sales-ai': 'unread',
    })

    redis.cacheGetManyResult.mockRejectedValueOnce(new Error('away'))
    expect(await readRuns(['indexnow'])).toEqual({ indexnow: 'unread' })
  })

  it('calls a mark it does not understand unread, never a good run', async () => {
    redis.cacheGetManyResult.mockResolvedValue({ hit: true, data: [{ at: 'x', did: 'fine' }, 7] })
    expect(await readRuns(['indexnow', 'sales-ai'])).toEqual({
      indexnow: 'unread',
      'sales-ai': 'unread',
    })
  })
})

describe('the words', () => {
  it('says done only for a run that did its work', () => {
    expect(didOf({ ok: true })).toBe('done')
    expect(didOf({ ok: true, stopped: true })).toBe('stopped')
    expect(didOf({ ok: false })).toBe('failed')
    expect(didOf({ ok: false, stopped: true })).toBe('failed')
  })

  it('knows each job once', () => {
    expect(new Set(JOBS).size).toBe(JOBS.length)
  })
})

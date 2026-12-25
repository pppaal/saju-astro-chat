/**
 * H3 (live hotfix) — the destiny counselor computes the chart in the profile's birth timezone,
 * the same zone the screen (/api/saju) uses.
 *
 * Repro R1: a user born in Los Angeles (1995-03-10 09:15) who left the birth city empty. The page
 * passes the profile's birth tz (America/Los_Angeles) plus the zone's reference coordinates with
 * birthCityUnknown=true. /api/saju is called with `timezone: America/Los_Angeles` → hour 辛巳.
 * On origin/main the realtime and warm payloads carried no `timezone`, and the server drops the
 * coordinates when the city is unknown, so the counselor fell back to Asia/Seoul and read hour 庚辰.
 *
 * The test renders the REAL useChatApi (shared chat hook and apiFetch mocked), captures the bodies
 * it would POST, and feeds the realtime body into the REAL ensureCounselorContext (cache mocked).
 */
import { vi, describe, it, expect, beforeEach } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'

vi.mock('@/lib/logger', () => ({
  logger: { error: vi.fn(), info: vi.fn(), debug: vi.fn(), warn: vi.fn() },
}))
vi.mock('@/contexts/CreditModalContext', () => ({
  useCreditModal: () => ({ showDepleted: vi.fn() }),
}))
const mockApiFetch = vi.fn()
vi.mock('@/lib/api', () => ({
  apiFetch: (...args: unknown[]) => mockApiFetch(...args),
}))
let capturedConfig: any = null
vi.mock('@/lib/counselor/useCounselorChat', () => ({
  useCounselorChat: (config: any) => {
    capturedConfig = config
    return {
      loading: false,
      followUpQuestions: [],
      setFollowUpQuestions: vi.fn(),
      sendMessage: vi.fn(),
      retryLastAnswer: vi.fn(),
      queueResumeText: vi.fn(),
      outerSendRef: { current: null },
    }
  },
  requestCounselorStream: vi.fn(async () => ({ ok: true })),
  mergeCounselorFollowUps: vi.fn(() => []),
}))
vi.mock('@/lib/cache/redis-cache', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>()
  return { ...actual, cacheGet: vi.fn(async () => null), cacheSet: vi.fn(async () => true) }
})

import { useChatApi } from '@/components/destiny-map/hooks/useChatApi'
import { requestCounselorStream } from '@/lib/counselor/useCounselorChat'
import { ensureCounselorContext } from '@/lib/destiny/counselorContextCache'
import { calculateSajuData } from '@/lib/saju/saju'
import { defaultLatitudeFor, defaultLongitudeFor } from '@/lib/saju/timezone'
import { counselorRealtimeRequestSchema, counselorWarmRequestSchema } from '@/lib/api/zodValidation'

const LA = 'America/Los_Angeles'
const NOW = new Date('2026-12-07T03:00:00Z')

// What useCounselorData hands to <Chat profile>: birth tz + the zone's reference point.
const R1_PROFILE = {
  name: 'R1',
  birthDate: '1995-03-10',
  birthTime: '09:15',
  birthTimeUnknown: false,
  gender: 'male',
  latitude: defaultLatitudeFor(LA),
  longitude: defaultLongitudeFor(LA),
  birthCityUnknown: true,
  timeZone: LA,
}

function options(profile: Record<string, unknown>) {
  return {
    sessionIdRef: { current: 'sid' },
    messages: [],
    setMessages: vi.fn(),
    profile,
    lang: 'en' as const,
    cvText: '',
    autoScroll: false,
    messagesEndRef: { current: null },
    setNotice: vi.fn(),
    sources: { saju: true, astro: false },
  } as any
}

async function capturedBodies(profile: Record<string, unknown>) {
  renderHook(() => useChatApi(options(profile)))
  await waitFor(() =>
    expect(mockApiFetch.mock.calls.some((c) => c[0] === '/api/counselor/warm')).toBe(true)
  )
  const warm = JSON.parse(
    mockApiFetch.mock.calls.find((c) => c[0] === '/api/counselor/warm')![1].body
  )
  await act(async () => {
    await capturedConfig.performRequest({
      turn: { idempotencyKey: 'k', turnId: 't', text: 'q', isRetry: false },
      history: [{ role: 'user', content: 'What should I focus on in the next few months?' }],
      registerController: vi.fn(),
    })
  })
  const arg = vi.mocked(requestCounselorStream).mock.calls[0][0] as any
  await arg.doFetch(undefined)
  const realtime = JSON.parse(
    mockApiFetch.mock.calls.find((c) => c[0] === '/api/counselor/realtime')![1].body
  )
  return { warm, realtime }
}

describe('destiny counselor uses the profile birth timezone (H3)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    capturedConfig = null
    mockApiFetch.mockResolvedValue({ ok: true })
  })

  it('warm and realtime payloads carry the profile birth timezone', async () => {
    const { warm, realtime } = await capturedBodies(R1_PROFILE)
    expect(warm.timezone).toBe(LA)
    expect(realtime.timezone).toBe(LA)
    expect(realtime.birthCityUnknown).toBe(true)
  })

  it('R1 (LA 1995-03-10 09:15, city unknown): counselor hour pillar is 辛巳, same as /api/saju', async () => {
    const { realtime } = await capturedBodies(R1_PROFILE)
    expect(counselorRealtimeRequestSchema.safeParse(realtime).success).toBe(true)
    const birthText = async (form: 'sheet' | 'rules') => {
      vi.stubEnv('COUNSELOR_FORM', form)
      const built = await ensureCounselorContext(
        realtime,
        'user-r1',
        'en',
        { saju: true, astro: false },
        NOW
      )
      vi.unstubAllEnvs()
      return built.stableContext
    }
    // What /api/saju computes for the same profile (timezone + longitude as useCounselorData sends).
    const screen = calculateSajuData(
      R1_PROFILE.birthDate,
      R1_PROFILE.birthTime,
      'male',
      'solar',
      LA,
      false,
      R1_PROFILE.longitude,
      NOW
    )
    const screenHour = `${screen.timePillar.heavenlyStem.name}${screen.timePillar.earthlyBranch.name}`
    expect(screenHour).toBe('辛巳')
    // The short sheet says the same letters in words: 辛 is yin metal, 巳 the snake.
    expect(await birthText('sheet')).toMatch(/^- Hour \([^)]+\): yin metal = .*\. Snake \(/m)
    const stableContext = await birthText('rules')
    expect(stableContext).toMatch(/^\s+hour 辛巳 /m)
    expect(stableContext).toContain(`timezone: ${LA}`)
    expect(stableContext).not.toContain('timezone: Asia/Seoul')
  })

  it('an invalid profile timezone is ignored, not a 422', async () => {
    const { warm, realtime } = await capturedBodies({ ...R1_PROFILE, timeZone: 'Not/AZone' })
    expect(counselorRealtimeRequestSchema.safeParse(realtime).success).toBe(true)
    expect(counselorWarmRequestSchema.safeParse(warm).success).toBe(true)
  })

  it('no profile timezone → field omitted (old behaviour)', async () => {
    const { warm, realtime } = await capturedBodies({ ...R1_PROFILE, timeZone: undefined })
    expect('timezone' in warm).toBe(false)
    expect('timezone' in realtime).toBe(false)
  })
})

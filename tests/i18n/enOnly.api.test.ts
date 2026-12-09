/**
 * 영어 전용(owner decision 20, KO_ENABLED=false 기본값) — API 의 locale/lang 입력 정규화.
 *
 * 클라이언트가 lang/locale/language 를 'ko' 로 보내도(body · 쿠키 · 헤더) 서버는 EN 프롬프트를
 * 고르고, 공유 링크엔 isKo:false 를 저장하며, 옛 'ko' 행(컬럼 기본값)을 읽는 푸시도 영어로 보낸다.
 * 프롬프트 선택은 API 호출 없이 선택 함수 단위로 검증한다.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { NextRequest } from 'next/server'

vi.mock('@/lib/rateLimit', () => ({ rateLimit: vi.fn().mockResolvedValue({ allowed: true }) }))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))
vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    pushSubscription: {
      findMany: vi.fn(),
      updateMany: vi.fn().mockResolvedValue({ count: 0 }),
      deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
  },
}))
vi.mock('@/lib/cache/redis-cache', () => ({
  cacheSet: vi.fn().mockResolvedValue(true),
  cacheGet: vi.fn(),
  cacheGetMany: vi.fn(),
}))
const sendNotification = vi.fn()
vi.mock('@/lib/push/webPush', () => ({ getWebPush: vi.fn() }))

import { enabledLocale } from '@/i18n/localeSwitch'
import { resolveCounselorLang } from '@/lib/destiny/counselorRequest'
import { extractLocale } from '@/lib/api/middleware'
import { buildDestinyCounselorPrompt } from '@/lib/prompts/destinyCounselorPrompt'
import { buildCompatibilityCounselorPrompt } from '@/lib/prompts/compatibilityCounselorPrompt'
import { pickTarotFollowupRules } from '@/lib/tarot/promptShared'
import { autoPublishLocales } from '@/lib/social/publish'
import { createShareLink, type ShareLinkPayload } from '@/lib/tarot/shareLink'
import { cacheSet } from '@/lib/cache/redis-cache'
import { GET as dailyFortuneCron } from '@/app/api/cron/daily-fortune/route'
import { prisma } from '@/lib/db/prisma'
import { getWebPush } from '@/lib/push/webPush'

const HANGUL = /[가-힣]/

function cookieReq(locale?: string) {
  return {
    cookies: { get: (k: string) => (k === 'locale' && locale ? { value: locale } : undefined) },
  }
}

describe('EN-only — request locale resolution', () => {
  it('extractLocale ignores x-locale / ?locale / cookie / Accept-Language ko', () => {
    const req = new Request('http://localhost/api/x?locale=ko', {
      headers: { 'x-locale': 'ko', cookie: 'locale=ko', 'accept-language': 'ko-KR' },
    })
    expect(extractLocale(req)).toBe('en')
    expect(extractLocale(new Request('http://localhost/api/x', { headers: { cookie: 'locale=ko' } }))).toBe('en')
    expect(
      extractLocale(new Request('http://localhost/api/x', { headers: { 'accept-language': 'ko' } }))
    ).toBe('en')
  })

  it('resolveCounselorLang: body.lang ko, ko cookie and the old ko default all give en', () => {
    expect(resolveCounselorLang({ lang: 'ko' }, cookieReq('ko'))).toBe('en')
    expect(resolveCounselorLang({}, cookieReq('ko'))).toBe('en')
    expect(resolveCounselorLang(undefined, cookieReq())).toBe('en')
  })
})

describe('EN-only — LLM prompt selection follows the resolved locale', () => {
  it('destiny counselor: a ko request gets the EN system prompt', () => {
    const lang = resolveCounselorLang({ lang: 'ko' }, cookieReq('ko'))
    const prompt = buildDestinyCounselorPrompt(lang)
    expect(prompt).toBe(buildDestinyCounselorPrompt('en'))
    expect(prompt).not.toBe(buildDestinyCounselorPrompt('ko'))
  })

  it('compatibility counselor / tarot follow-up: enabledLocale(ko) picks the EN variant', () => {
    expect(buildCompatibilityCounselorPrompt(enabledLocale('ko', 'ko'))).toBe(
      buildCompatibilityCounselorPrompt('en')
    )
    const tarotRules = pickTarotFollowupRules(enabledLocale('ko', 'ko'))
    expect(tarotRules).toBe(pickTarotFollowupRules('en'))
    // KO 프롬프트는 지우지 않았다 — 스위치를 켜면 그대로 돌아온다.
    expect(HANGUL.test(pickTarotFollowupRules('ko'))).toBe(true)
  })
})

describe('EN-only — social auto-publish never posts ko', () => {
  afterEach(() => vi.unstubAllEnvs())

  it.each([
    ['true', ['en']],
    ['ko,en', ['en']],
    ['ko', []],
    ['en', ['en']],
  ])('SOCIAL_AUTO_PUBLISH=%s → %j', (env, expected) => {
    vi.stubEnv('SOCIAL_AUTO_PUBLISH', env)
    expect(autoPublishLocales()).toEqual(expected)
  })
})

describe('EN-only — share links store isKo:false', () => {
  beforeEach(() => vi.mocked(cacheSet).mockClear())

  it('a client that still sends isKo:true gets an English share page', async () => {
    const payload = {
      v: 1,
      kind: 'calendar',
      isKo: true,
    } as unknown as ShareLinkPayload
    const token = await createShareLink(payload)
    expect(token).toBeTruthy()
    const stored = vi.mocked(cacheSet).mock.calls[0][1] as ShareLinkPayload
    expect(stored.isKo).toBe(false)
    // 입력 객체는 바꾸지 않는다.
    expect(payload.isKo).toBe(true)
  })
})

describe('EN-only — push readers send English to legacy ko rows', () => {
  const SECRET = 'cron-secret-en-only'
  const originalEnv = process.env

  beforeEach(() => {
    vi.clearAllMocks()
    process.env = { ...originalEnv, CRON_SECRET: SECRET }
    vi.mocked(getWebPush).mockReturnValue({ sendNotification } as never)
    sendNotification.mockResolvedValue({ statusCode: 201 })
  })
  afterEach(() => {
    process.env = originalEnv
  })

  it('daily-fortune: a subscription stored with locale "ko" gets the English message', async () => {
    vi.mocked(prisma.pushSubscription.findMany).mockResolvedValue([
      {
        id: 'sub-ko',
        endpoint: 'https://push.example.com/ko',
        p256dh: 'p',
        auth: 'a',
        locale: 'ko',
        failCount: 0,
        user: { profile: { birthDate: '1995-02-09', tzId: 'Asia/Seoul' } },
      },
    ] as never)
    const res = await dailyFortuneCron(
      new NextRequest('http://localhost:3000/api/cron/daily-fortune', {
        headers: { authorization: `Bearer ${SECRET}` },
      })
    )
    expect(res.status).toBe(200)
    expect(sendNotification).toHaveBeenCalledTimes(1)
    const payload = JSON.parse(sendNotification.mock.calls[0][1] as string)
    expect(payload.title).toBe("Today's Fortune")
    expect(HANGUL.test(`${payload.title} ${payload.body}`)).toBe(false)
  })
})

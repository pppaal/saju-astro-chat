/**
 * /api/auth/[...nextauth] POST — 이메일 코드 기능이 꺼져 있으면 그 확인 경로만 404,
 * 나머지(구글 등)와 켜져 있을 때는 Auth.js 핸들러로 그대로 넘긴다.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'
import { handlers } from '@/lib/auth/nextAuth'
import { POST } from '@/app/api/auth/[...nextauth]/route'

function post(path: string) {
  return new NextRequest(`http://localhost:3000${path}`, { method: 'POST' })
}

describe('POST /api/auth/[...nextauth] email-code guard', () => {
  beforeEach(() => {
    vi.mocked(handlers.POST).mockReset()
    vi.mocked(handlers.POST).mockResolvedValue(new Response('{}', { status: 200 }) as never)
    vi.stubEnv('NEXTAUTH_SECRET', 'test-secret-at-least-32-characters-long!!')
  })
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('answers 404 for the email-code callback when the feature is off', async () => {
    vi.stubEnv('AUTH_EMAIL_CODE', undefined)
    const res = await POST(post('/api/auth/callback/email-code'))
    expect(res.status).toBe(404)
    expect(handlers.POST).not.toHaveBeenCalled()
  })

  it('still delegates every other Auth.js POST when the feature is off', async () => {
    vi.stubEnv('AUTH_EMAIL_CODE', undefined)
    await POST(post('/api/auth/signin/google'))
    await POST(post('/api/auth/signout'))
    expect(handlers.POST).toHaveBeenCalledTimes(2)
  })

  it('delegates the email-code callback to Auth.js when the feature is on', async () => {
    vi.stubEnv('AUTH_EMAIL_CODE', 'on')
    vi.stubEnv('RESEND_API_KEY', 're_test_key')
    vi.stubEnv('AUTH_EMAIL_FROM', 'DestinyPal <login@example.com>')
    const res = await POST(post('/api/auth/callback/email-code'))
    expect(res.status).toBe(200)
    expect(handlers.POST).toHaveBeenCalledTimes(1)
  })
})

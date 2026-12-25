/**
 * 쉬운 달력 공유(성장 계획 #5) — 'Share my month' · 'Share this day' 본문이 기존 공유 라우트를 지나
 * 저장되는 행(createShareLink 에 넘긴 페이로드).
 *
 * 로컬에는 공유 저장소(Upstash Redis)가 없어서 실제 토큰은 만들지 않는다 — 저장은 이 파일의 대역
 * (createShareLink 목)으로 받고, 그 행을 그대로 본다. 행에는 표시 · 짧은 글만 있고 출생 정보가 없다.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'

const STATUS_MAP: Record<string, number> = { VALIDATION_ERROR: 422, INTERNAL_ERROR: 500 }

vi.mock('@/lib/api/middleware', () => ({
  withApiMiddleware: vi.fn((handler: any) => {
    return async (req: any, ...args: any[]) => {
      const context = {
        userId: null,
        session: null,
        ip: '127.0.0.1',
        locale: 'en',
        isAuthenticated: false,
        isPremium: false,
      }
      const result = await handler(req, context, ...args)
      if (result instanceof Response) return result
      if (result?.error) {
        const status = STATUS_MAP[result.error.code] || 500
        return NextResponse.json({ success: false, error: { ...result.error, status } }, { status })
      }
      return NextResponse.json({ success: true, data: result.data }, { status: 200 })
    }
  }),
  createPublicStreamGuard: vi.fn((opts: any) => ({ ...opts })),
  apiSuccess: vi.fn((data: any) => ({ data })),
  apiError: vi.fn((code: string, message?: string) => ({ error: { code, message } })),
  ErrorCodes: { VALIDATION_ERROR: 'VALIDATION_ERROR', INTERNAL_ERROR: 'INTERNAL_ERROR' },
}))

const createShareLink = vi.fn(async (_p: unknown) => 'tok_plain1' as string | null)
vi.mock('@/lib/tarot/shareLink', () => ({
  createShareLink: (p: unknown) => createShareLink(p),
  siteBaseUrl: () => 'https://destinypal.com',
}))
vi.mock('@/lib/metrics/index', () => ({ recordCounter: vi.fn() }))
vi.mock('@/lib/metrics/shareCounts', () => ({ bumpShareCreated: vi.fn(async () => undefined) }))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}))

import { POST as POST_MONTH } from '@/app/api/calendar/share/route'
import { POST as POST_DAY } from '@/app/api/calendar/day/share/route'
import { dayShareBody, monthShareBody } from '@/lib/calendar-engine/plain/shareCalendar'
import { makeMonth } from '../../components/calendar/fortune/fixture'

const req = (path: string, body: unknown) =>
  new NextRequest(`http://localhost:3000${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })

const stored = () => createShareLink.mock.calls.at(-1)?.[0] as Record<string, unknown>

const NO_BIRTH = [/birth/i, /\b1995\b/, /6:40/, /Seoul/, /\bPig\b/, /Venus/, /lat|lng/i, /\$/]

const month = makeMonth('2026-12')

beforeEach(() => createShareLink.mockClear())

describe('POST /api/calendar/share with the plain month', () => {
  it('stores the marks, the first weekday and the short lines, and returns /r/{token}', async () => {
    const body = monthShareBody(month, 'en')
    const res = await POST_MONTH(req('/api/calendar/share', body))
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.data.url).toBe('https://destinypal.com/r/tok_plain1')
    const row = stored()
    expect(Object.keys(row).sort()).toEqual(
      [
        'best',
        'curve',
        'firstDow',
        'headline',
        'highlights',
        'isKo',
        'kind',
        'markerIndex',
        'marks',
        'periodLabel',
        'v',
      ].sort()
    )
    expect(row).toMatchObject({
      kind: 'calendar',
      isKo: false,
      periodLabel: 'December 2026',
      marks: body.marks,
      firstDow: month.firstDow,
      curve: undefined,
    })
    const s = JSON.stringify(row)
    for (const re of NO_BIRTH) expect(s, `matched ${re}`).not.toMatch(re)
  })

  it('stores the kind and the name of the best day, and drops everything else about it', async () => {
    const body = monthShareBody(makeMonth('2026-12', { acts: true }), 'en')
    expect(body.best?.kind).toBeTruthy()
    const best = { ...body.best, sajuWhy: 'Rooster' }
    expect((await POST_MONTH(req('/api/calendar/share', { ...body, best }))).status).toBe(200)
    expect(stored().best).toEqual(body.best)
    const wrong = { ...body, best: { ...body.best, kind: 'money' } }
    expect((await POST_MONTH(req('/api/calendar/share', wrong))).status).toBe(422)
  })

  it('rejects marks that are not one code per day', async () => {
    const res = await POST_MONTH(
      req('/api/calendar/share', { ...monthShareBody(month, 'en'), marks: 'gg?x' })
    )
    expect(res.status).toBe(422)
    expect(createShareLink).not.toHaveBeenCalled()
  })

  it('marks without the first weekday are not stored (the grid needs both)', async () => {
    const { firstDow: _f, ...rest } = monthShareBody(month, 'en')
    const res = await POST_MONTH(req('/api/calendar/share', rest))
    expect(res.status).toBe(200)
    expect(stored().marks).toBeUndefined()
    expect(stored().firstDow).toBeUndefined()
  })
})

describe('POST /api/calendar/day/share with a plain day', () => {
  const best = month.days.find((d) => d.k === 'best')!

  it('stores the mark with the date label and the short lines', async () => {
    const body = dayShareBody(best, 'en')
    const res = await POST_DAY(req('/api/calendar/day/share', body))
    expect(res.status).toBe(200)
    expect((await res.json()).data.url).toBe('https://destinypal.com/r/tok_plain1')
    const row = stored()
    expect(row).toMatchObject({
      kind: 'day',
      mark: 'best',
      dateLabel: 'Sun, Dec 20, 2026',
      headline: 'Tasks tend to move (day 20).',
      tone: 'positive',
    })
    const s = JSON.stringify(row)
    for (const re of NO_BIRTH) expect(s, `matched ${re}`).not.toMatch(re)
  })

  it('stores the kind of the day, and still takes a page from before the kinds', async () => {
    const day = makeMonth('2026-12', { acts: true }).days.find((d) => d.k === 'best')!
    const body = dayShareBody(day, 'en')
    expect(body.act?.kind).toBe(day.acts!.kind)
    expect((await POST_DAY(req('/api/calendar/day/share', body))).status).toBe(200)
    expect(stored().act).toEqual(body.act)
    const { act: _a, ...old } = body
    expect((await POST_DAY(req('/api/calendar/day/share', old))).status).toBe(200)
    expect(stored().act).toBeUndefined()
    for (const act of [
      { ...body.act, kind: 'money' },
      { ...body.act, side: 'both' },
      { ...body.act, title: 'x'.repeat(81) },
    ])
      expect((await POST_DAY(req('/api/calendar/day/share', { ...body, act }))).status).toBe(422)
    // Nothing that was not asked for is kept.
    const more = { ...body, act: { ...body.act, sajuWhy: 'Rooster' } }
    expect((await POST_DAY(req('/api/calendar/day/share', more))).status).toBe(200)
    expect(JSON.stringify(stored())).not.toContain('Rooster')
  })

  it('rejects an unknown mark', async () => {
    const res = await POST_DAY(
      req('/api/calendar/day/share', { ...dayShareBody(best, 'en'), mark: 'lucky' })
    )
    expect(res.status).toBe(422)
    expect(createShareLink).not.toHaveBeenCalled()
  })
})

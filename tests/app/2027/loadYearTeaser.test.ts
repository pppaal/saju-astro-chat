/**
 * /2027 무료 미리보기 로더 — 플래그 꺼짐 404, 출생 입력 경로(쿼리 · 세션 · 게이트), 보는 사람 tz,
 * "모델 호출 없음 · 과금 없음", 그리고 이미 산 리포트로 돌아가는 길(owned).
 *
 * @vitest-environment node
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('next/headers', () => ({ headers: vi.fn(async () => new Headers()) }))
vi.mock('@/i18n/server', () => ({ detectServerLocale: vi.fn(async () => 'en') }))
const rl = { allowed: true }
vi.mock('@/lib/cache/redis-rate-limit', () => ({
  rateLimit: vi.fn(async () => ({ allowed: rl.allowed, headers: new Headers() })),
}))
const sessionBirth = { current: { kind: 'anonymous' } as Record<string, unknown> }
vi.mock('@/app/calendar/loadTierData', async (orig) => {
  const actual = await orig<typeof import('@/app/calendar/loadTierData')>()
  return { ...actual, loadSessionBirth: vi.fn(async () => sessionBirth.current) }
})

// 미리보기가 모델·차감·환불에 닿으면 실패.
const llm = vi.fn(() => {
  throw new Error('teaser must not call the model')
})
vi.mock('@/lib/llm/claude', () => ({
  callClaude: llm,
  callClaudeStream: llm,
  isClaudeAvailable: llm,
}))
vi.mock('@/lib/llm/claudeSSE', () => ({ streamClaudeAsSSE: llm }))
const charge = vi.fn(() => {
  throw new Error('teaser must not touch credits')
})
vi.mock('@/lib/credits/creditService', () => ({ consumeCredits: charge, canUseCredits: charge }))
vi.mock('@/lib/credits/refundOnce', () => ({ refundCreditsOnce: charge }))

// 로그인 · 이미 산 리포트 — 기본은 비로그인(owned 없음).
const owner = {
  session: null as { user: { id: string } } | null,
  rows: [] as Array<{ id: string; inputHash: string; status: string }>,
}
vi.mock('@/lib/auth/session', () => ({ getServerSession: vi.fn(async () => owner.session) }))
vi.mock('@/lib/destiny/yearReport/store', () => ({
  listForOwner: vi.fn(async () => owner.rows),
}))

const { loadYearTeaser } = await import('@/app/2027/loadYearTeaser')
const { normalizeYearReportInput } = await import('@/lib/destiny/yearReport/input')

const NOW = new Date('2027-01-20T17:00:00Z')
const Q = {
  date: '1994-03-12',
  time: '14:20',
  tu: '0',
  lat: '41.8781',
  lng: '-87.6298',
  tz: 'America/Chicago',
  gender: 'female',
  name: 'Should Not Travel',
  place: 'Chicago',
}

describe('loadYearTeaser', () => {
  beforeEach(() => {
    process.env.YEAR_REPORT_2027 = 'on'
    rl.allowed = true
    sessionBirth.current = { kind: 'anonymous' }
    owner.session = null
    owner.rows = []
    llm.mockClear()
    charge.mockClear()
  })
  afterEach(() => {
    delete process.env.YEAR_REPORT_2027
  })

  it('flag off → off (page 404s); unset → on by default', async () => {
    process.env.YEAR_REPORT_2027 = 'off'
    expect(await loadYearTeaser({ ...Q, vtz: 'America/New_York' }, NOW)).toEqual({ kind: 'off' })
    process.env.YEAR_REPORT_2027 = '0'
    expect((await loadYearTeaser({}, NOW)).kind).toBe('off')
    delete process.env.YEAR_REPORT_2027
    expect((await loadYearTeaser({}, NOW)).kind).not.toBe('off')
  })

  it('no birth: guest → gate (not signed in); signed in without profile → gate (signed in)', async () => {
    expect(await loadYearTeaser({}, NOW)).toEqual({ kind: 'gate', lang: 'en', signedIn: false })
    sessionBirth.current = { kind: 'no-birth' }
    expect(await loadYearTeaser({}, NOW)).toEqual({ kind: 'gate', lang: 'en', signedIn: true })
  })

  it('birth query without vtz → need-tz (page adds the device tz)', async () => {
    expect((await loadYearTeaser(Q, NOW)).kind).toBe('need-tz')
  })

  it('query birth + New York viewer → dates in ET, purchase body without name/place, no model, no charge', async () => {
    const r = await loadYearTeaser({ ...Q, vtz: 'America/New_York' }, NOW)
    if (r.kind !== 'ok') throw new Error(`expected ok, got ${r.kind}`)
    expect(r.preview.newYear).toMatchObject({ dateLong: 'Wednesday, Feb 3', time: '8:46\u00a0PM' })
    expect(r.tz).toBe('America/New_York')
    expect(r.preview.tzName).toBe('Eastern time')
    expect(r.serverToday).toBe('2027-01-20')
    expect(r.preview.year).toBe(2027)
    // 첫 구간만 글과 함께 — 나머지는 개수 · 회색 칸으로만.
    expect(r.preview.count).toBe(r.preview.counts.more + 1)
    if (r.preview.first) expect(r.preview.first.title.length).toBeGreaterThan(0)
    expect(r.viewerTz).toBe('America/New_York')
    expect(r.birth).toEqual({
      birthDate: '1994-03-12',
      birthTime: '14:20',
      birthTimeUnknown: false,
      gender: 'female',
      latitude: 41.8781,
      longitude: -87.6298,
      timezone: 'America/Chicago',
      birthCityUnknown: false,
    })
    expect(JSON.stringify(r)).not.toContain('Should Not Travel')
    expect(llm).not.toHaveBeenCalled()
    expect(charge).not.toHaveBeenCalled()
  })

  it('unknown vtz → falls back to the birth tz (no redirect loop)', async () => {
    const r = await loadYearTeaser({ ...Q, vtz: 'unknown' }, NOW)
    if (r.kind !== 'ok') throw new Error(`expected ok, got ${r.kind}`)
    expect(r.viewerTz).toBeNull()
    expect(r.tz).toBe('America/Chicago')
    expect(r.preview.newYear).toMatchObject({ dateLong: 'Wednesday, Feb 3', time: '7:46\u00a0PM' })
  })

  it('signed-in profile birth (time unknown, city unknown) → ok; body keeps the unknown flags', async () => {
    sessionBirth.current = {
      kind: 'ok',
      birth: {
        birthDate: '1988-11-02',
        birthTime: '12:00',
        gender: 'male',
        latitude: 40.7128,
        longitude: -74.006,
        timeZone: 'America/New_York',
        birthTimeUnknown: true,
        birthCityUnknown: true,
      },
      timeUnknown: true,
      place: null,
      name: null,
    }
    const r = await loadYearTeaser({ vtz: 'America/Los_Angeles' }, NOW)
    if (r.kind !== 'ok') throw new Error(`expected ok, got ${r.kind}`)
    expect(r.birth).toEqual({
      birthDate: '1988-11-02',
      birthTimeUnknown: true,
      gender: 'male',
      timezone: 'America/New_York',
      birthCityUnknown: true,
    })
    expect(r.preview.newYear).toMatchObject({ dateLong: 'Wednesday, Feb 3', time: '5:46\u00a0PM' })
    expect(llm).not.toHaveBeenCalled()
    expect(charge).not.toHaveBeenCalled()
  })

  it('a city name without its coordinates (accounts filled before) → the landing as today, not a second calendar to buy', async () => {
    const birth = {
      birthDate: '1988-11-02',
      birthTime: '14:20',
      gender: 'male',
      latitude: 40.7128,
      longitude: -74.006,
      timeZone: 'America/New_York',
      birthTimeUnknown: false,
      birthCityUnknown: true,
    }
    const saved = { kind: 'ok', birth, timeUnknown: false, name: null }
    sessionBirth.current = { ...saved, place: 'Boston, Massachusetts, United States' }
    expect(await loadYearTeaser({ vtz: 'America/New_York' }, NOW)).toEqual({
      kind: 'gate',
      lang: 'en',
      signedIn: true,
    })
    // 도시를 정말 모르는 사람은 바로 연다.
    sessionBirth.current = { ...saved, place: null }
    expect((await loadYearTeaser({ vtz: 'America/New_York' }, NOW)).kind).toBe('ok')
  })

  it('signed-in owner of a completed report for this birth → owned.reportId (open it, no second purchase)', async () => {
    const first = await loadYearTeaser({ ...Q, vtz: 'America/New_York' }, NOW)
    if (first.kind !== 'ok') throw new Error(first.kind)
    expect(first.owned).toEqual({ reportId: null, hasAny: false })
    const hash = normalizeYearReportInput(first.birth, 'America/New_York', 2027).inputHash
    owner.session = { user: { id: 'user-A' } }
    owner.rows = [
      { id: 'yr_other', inputHash: 'another-birth', status: 'completed' },
      { id: 'yr_done', inputHash: hash, status: 'completed' },
    ]
    const r = await loadYearTeaser({ ...Q, vtz: 'America/New_York' }, NOW)
    if (r.kind !== 'ok') throw new Error(r.kind)
    expect(r.owned).toEqual({ reportId: 'yr_done', hasAny: true })
    // 실패·진행 중인 시도는 "산 리포트"가 아니다.
    owner.rows = [{ id: 'yr_fail', inputHash: hash, status: 'failed' }]
    const r2 = await loadYearTeaser({ ...Q, vtz: 'America/New_York' }, NOW)
    if (r2.kind !== 'ok') throw new Error(r2.kind)
    expect(r2.owned).toEqual({ reportId: null, hasAny: false })
    expect(charge).not.toHaveBeenCalled()
  })

  it('anonymous query builds are IP rate limited', async () => {
    rl.allowed = false
    expect((await loadYearTeaser({ ...Q, vtz: 'America/New_York' }, NOW)).kind).toBe('rate-limited')
  })
})

describe('/2027 page files never reach the model or the credit ledger', () => {
  const files = [
    'src/app/2027/page.tsx',
    'src/app/2027/loadYearTeaser.ts',
    'src/app/2027/yearTeaserCache.ts',
    'src/app/2027/ViewerTzBridge.tsx',
    'src/app/2027/UnlockYearReport.tsx',
    'src/lib/destiny/yearReport/teaser.ts',
    'src/lib/destiny/yearReport/calendarView.ts',
    'src/lib/destiny/yearReport/calendarViewTypes.ts',
    'src/components/yearReport/YearPreview.tsx',
  ]
  for (const f of files) {
    it(`${f}: no LLM / credit imports`, () => {
      const src = readFileSync(join(process.cwd(), f), 'utf-8')
      expect(src).not.toMatch(/from '@\/lib\/llm\//)
      expect(src).not.toMatch(/from '@\/lib\/credits\//)
      expect(src).not.toMatch(/from '@\/lib\/prompts\//)
    })
  }
  it('no hardcoded Ipchun date in year-report copy — 2027 Ipchun is Feb 3 in US time zones', () => {
    const copyFiles = [
      'src/app/2027/page.tsx',
      'src/app/2027/UnlockYearReport.tsx',
      'src/app/year-report/[id]/page.tsx',
      'src/app/year-report/[id]/ReportClientBits.tsx',
      'src/lib/destiny/yearReport/teaser.ts',
      'src/lib/destiny/yearReport/share.ts',
      'src/lib/destiny/yearReport/calendarView.ts',
      'src/lib/prompts/yearReportPrompt.ts',
      ...readdirSync(join(process.cwd(), 'src/components/yearReport')).map(
        (n) => `src/components/yearReport/${n}`
      ),
    ]
    for (const f of copyFiles) {
      const code = readFileSync(join(process.cwd(), f), 'utf-8')
        .split('\n')
        .filter((l) => !/^\s*(\*|\/\/|\/\*)/.test(l))
        .join('\n')
      expect(code, f).not.toMatch(/Feb\.? 4\b|February 4|2월 4일/)
    }
  })
  it('the CTA only buys through POST /api/year-report (server-side money path)', () => {
    const src = readFileSync(join(process.cwd(), 'src/app/2027/UnlockYearReport.tsx'), 'utf-8')
    expect(src).toMatch(/apiFetch\('\/api\/year-report'/)
    expect(src).toMatch(/'x-idempotency-key'/)
  })
})

describe('/2027 page with the flag off', () => {
  it('calls notFound() (404)', async () => {
    process.env.YEAR_REPORT_2027 = 'off'
    const { default: Page } = await import('@/app/2027/page')
    await expect(Page({ searchParams: Promise.resolve({}) })).rejects.toMatchObject({
      digest: expect.stringContaining('404'),
    })
    delete process.env.YEAR_REPORT_2027
  })
})

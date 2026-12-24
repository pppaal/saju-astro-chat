/**
 * 오류 보고가 사이트 밖으로 나가기 전에 개인정보가 지워지는지 — 글자, 요청, 회원, 스택,
 * 지나온 흔적(breadcrumbs), 그리고 실제 beforeSend(서버·엣지·브라우저)까지. 값은 전부 지어낸 것.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { ErrorEvent, Event as ReportEvent } from '@sentry/nextjs'

const init = vi.hoisted(() => vi.fn())
vi.mock('@sentry/nextjs', () => ({
  init,
  captureRequestError: vi.fn(),
  captureRouterTransitionStart: vi.fn(),
}))

import { cleanErrorReport, cleanReportText } from '@/lib/ops/cleanErrorReport'

/** 실제 모양의 토큰 — 소스에 완성된 비밀 문자열을 적지 않도록 실행할 때 잇는다. */
const TOKEN = ['Zx9k2Lm4', 'Qp7Rt1Vw', '8Yb3Nc6D', 'f5Gh0Jk2'].join('')
const STRIPE_KEY = ['sk', 'live', 'abcdefghijklmnopqrstuvwx12345'].join('_')
/** 공유 링크의 열쇠 — 진짜와 같은 길이(16자, 저장된 결과의 번호는 25자)와 글자. */
const SHARE_KEY = ['Zx9k_Lm4', 'Qp7R-1Vw'].join('')
const SHARED_ID = ['cmb1x9k2l', '0000qp7r', 't1vw8yb3'].join('')

/** 보고 어디에도 남으면 안 되는 값들. */
const PRIVATE = [
  'mina.kim@example.test',
  'mina.kim%40example.test',
  '1990-05-12',
  '010-1234-5678',
  '4111 1111 1111 1111',
  '821012345678',
  '203.0.113.200',
  TOKEN,
  STRIPE_KEY,
  SHARE_KEY,
  SHARED_ID,
  'Will he come back',
  'birthDate=',
  'city=',
  '37.5665',
]

function report(): ErrorEvent {
  const address = `https://site.example/calendar?birthDate=1990-05-12&city=Seoul&t=${TOKEN}`
  return {
    type: undefined,
    event_id: 'aaaabbbbccccddddeeeeffff00001111',
    timestamp: 1766500000,
    level: 'error',
    message: `mina.kim@example.test called from 010-1234-5678`,
    transaction: 'GET /api/calendar/month?birthDate=1990-05-12&city=Seoul',
    logentry: { message: 'card 4111 1111 1111 1111', params: ['mina.kim@example.test'] },
    exception: {
      values: [
        {
          type: 'TypeError',
          value: `Failed for "question":"Will he come back?" key ${STRIPE_KEY} from 203.0.113.200`,
          mechanism: { type: 'generic', data: { url: address } },
          stacktrace: {
            frames: [
              { filename: address, abs_path: address, lineno: 3, function: 'onclick' },
              {
                filename: 'https://site.example/_next/static/chunks/4bd1b696.js?dpl=dpl_1',
                abs_path: 'https://site.example/_next/static/chunks/4bd1b696.js?dpl=dpl_1',
                lineno: 1,
                colno: 5123,
                function: 'loadMonth',
                vars: { birthDate: '1990-05-12' },
              },
            ],
          },
        },
      ],
    },
    debug_meta: {
      images: [
        {
          type: 'sourcemap',
          debug_id: 'dbg-1',
          code_file: 'https://site.example/_next/static/chunks/4bd1b696.js?dpl=dpl_1',
        },
      ],
    },
    breadcrumbs: [
      { category: 'navigation', data: { from: '/calendar?city=Seoul&a=1', to: address } },
      { category: 'console', message: '{"email":"mina.kim@example.test","ok":true}' },
      { category: 'fetch', data: { url: address, method: 'GET', status_code: 500 } },
    ],
    request: {
      method: 'GET',
      url: address,
      query_string: 'birthDate=1990-05-12&city=Seoul',
      cookies: { session: TOKEN },
      data: { question: 'Will he come back?' },
      headers: {
        'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',
        Cookie: `session=${TOKEN}`,
        'x-forwarded-for': '203.0.113.200',
        'x-vercel-ip-latitude': '37.5665',
        referer: address,
      },
    },
    user: { id: 'member-1', email: 'mina.kim@example.test', ip_address: '203.0.113.200' },
    tags: { route: 'calendar/month', contact: 'mina.kim@example.test' },
    extra: {
      question: 'Will he come back?',
      latitude: 37.5665,
      account: 821012345678,
      nested: { list: [`/r/${SHARE_KEY}?u=mina.kim%40example.test`, `/shared/${SHARED_ID}`] },
      attempts: 3,
      inputTokens: 1200,
    },
    contexts: {
      nextjs: { request_path: '/calendar?birthDate=1990-05-12&city=Seoul', router_kind: 'App' },
      trace: { trace_id: '4bf92f35771234567a3ce929d0e0e473', span_id: '00f0671234567b7a' },
      device: { memory_size: 16000000000 },
      browser: { name: 'Mobile Safari', version: '18.0' },
    },
  } as unknown as ErrorEvent
}

describe('cleanReportText', () => {
  it.each([
    ['user mina.kim@example.test not found', 'user [REDACTED] not found'],
    ['call 010-1234-5678 now', 'call [number] now'],
    ['call +1 (415) 555-2671', 'call +[number]'],
    ['card 4111 1111 1111 1111 declined', 'card [number] declined'],
    ['account 821012345678', 'account [number]'],
    ['born 1990-05-12, 12:30', 'born [date], 12:30'],
    ['born 1990-05-12T03:30:00.000Z', 'born [date]Z'],
    ['born 05/12/1990 at 3', 'born [date] at 3'],
    ['born 12.05.1990', 'born [date]'],
    ['1990년 5월 12일 오후생', '[date] 오후생'],
    ['born May 12, 1990 or 12 May 1990', 'born [date] or [date]'],
    ['GET /api/month?city=Seoul failed', 'GET /api/month failed'],
    ['at https://a.example/r/x#access=1 end', 'at https://a.example/r/x end'],
    ['{"url":"/api/x?name=Mina","n":1}', '{"url":"/api/x","n":1}'],
    ['calendar?name=Mina', 'calendar'],
    ['?name=Mina&city=Seoul', '[query]'],
    ['name=Mina&city=Seoul', '[query]'],
    [`bad link /r/${TOKEN}`, 'bad link /r/[token]'],
    [`at https://a.example/ko/r/${SHARE_KEY}?s=1`, 'at https://a.example/ko/r/[token]'],
    [`/r/${SHARE_KEY}/opengraph-image failed`, '/r/[token]/opengraph-image failed'],
    [`GET /api/share/${SHARED_ID} 500`, 'GET /api/share/[token] 500'],
    [`no value at tarot:share:${SHARE_KEY}`, 'no value at tarot:share:[token]'],
    ['id 550e8400-e29b-41d4-a716-446655440000', 'id [token]'],
    [`"question":"Will he say \\"yes\\"?" next`, `"question":"[removed]" next`],
  ])('cleans %j', (input, expected) => {
    expect(cleanReportText(input)).toBe(expected)
  })

  it.each([
    'Cannot read properties of undefined (reading "length")',
    'No draft for 2026-12-23',
    'No draft for 12/23/2026, 2026년 12월 23일 or Dec 23, 2026',
    'node 22.18.1, step 3/4/5',
    'timeout after 30000 ms at 2026-12-23T15:14:00.123Z',
    'handler (/var/task/src/app/api/foo/route.ts:42:11)',
    'GET /r/[token], /api/share/generate-image and /api/calendar/share',
    'year-report-settle-2027-something-long-name failed',
    'Is it love or not? I cannot tell',
    'why? because',
  ])('keeps what a developer needs: %j', (text) => {
    expect(cleanReportText(text)).toBe(text)
  })

  it('keeps the line number of a script address', () => {
    expect(cleanReportText('at x (https://a.example/_next/a.js?dpl=dpl_1:3:77)')).toBe(
      'at x (https://a.example/_next/a.js:3:77)'
    )
  })

  it('stays fast on very long text', () => {
    const start = performance.now()
    for (const c of [
      'a',
      '1',
      '/',
      '?a=',
      'a1',
      'token',
      '/r/a1',
      '@a.',
      '- 1',
      '1 may ',
      '1/1/',
    ]) {
      cleanReportText(c.repeat(60_000 / c.length))
    }
    expect(performance.now() - start).toBeLessThan(4000)
  })
})

describe('cleanErrorReport', () => {
  const expectClean = (event: unknown) => {
    const json = JSON.stringify(event)
    for (const value of PRIVATE) expect(json).not.toContain(value)
  }

  it('leaves no private value anywhere in the report', () => {
    expectClean(cleanErrorReport(report()))
  })

  it('keeps the kind of error, the place in the code and the page', () => {
    const out = cleanErrorReport(report())
    const [e] = out.exception!.values!
    expect(e.type).toBe('TypeError')
    expect(e.stacktrace!.frames).toEqual([
      {
        filename: 'https://site.example/calendar',
        abs_path: 'https://site.example/calendar',
        lineno: 3,
        function: 'onclick',
      },
      {
        filename: 'https://site.example/_next/static/chunks/4bd1b696.js',
        abs_path: 'https://site.example/_next/static/chunks/4bd1b696.js',
        lineno: 1,
        colno: 5123,
        function: 'loadMonth',
      },
    ])
    // 소스맵은 스택과 같은 주소로 찾는다.
    expect(out.debug_meta!.images![0]).toMatchObject({
      debug_id: 'dbg-1',
      code_file: e.stacktrace!.frames![1].abs_path,
    })
    expect(out.transaction).toBe('GET /api/calendar/month')
    expect(out.request).toEqual({
      method: 'GET',
      url: 'https://site.example/calendar',
      headers: {
        'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',
        referer: 'https://site.example/calendar',
      },
    })
    expect(out.user).toEqual({ id: 'member-1' })
    expect(out.tags).toMatchObject({ route: 'calendar/month' })
    expect(out.extra).toMatchObject({ attempts: 3, inputTokens: 1200 })
    expect(out.breadcrumbs![2].data).toMatchObject({ method: 'GET', status_code: 500 })
    // 추적 번호와 기기 정보는 그대로.
    expect(out.contexts).toMatchObject({
      nextjs: { request_path: '/calendar', router_kind: 'App' },
      trace: { trace_id: '4bf92f35771234567a3ce929d0e0e473', span_id: '00f0671234567b7a' },
      device: { memory_size: 16000000000 },
      browser: { name: 'Mobile Safari', version: '18.0' },
    })
    expect(out.event_id).toBe('aaaabbbbccccddddeeeeffff00001111')
  })

  it('does not change the report it was given', () => {
    const event = report()
    const before = JSON.stringify(event)
    cleanErrorReport(event)
    expect(JSON.stringify(event)).toBe(before)
  })

  it('sends only the fact of an error when cleaning fails', () => {
    const event = report()
    Object.defineProperty(event, 'breadcrumbs', {
      enumerable: true,
      value: [
        {
          get message(): string {
            throw new Error('odd report')
          },
        },
      ],
    })
    const out = cleanErrorReport(event)
    expect(out.message).toBe('report could not be cleaned')
    expect(out.level).toBe('error')
    expect(out.exception).toBeUndefined()
    expectClean(out)
  })

  it('keeps the numbers of a trace and cleans its data, whatever kind of value that is', () => {
    const trace = (data: unknown) =>
      cleanErrorReport({
        contexts: { trace: { trace_id: 'abc', span_id: 'def', data } },
      } as unknown as ReportEvent).contexts!.trace
    expect(trace({ 'http.query': '?email=mina.kim@example.test', retries: 2 })).toEqual({
      trace_id: 'abc',
      span_id: 'def',
      data: { 'http.query': '[removed]', retries: 2 },
    })
    expect(trace('sent to mina.kim@example.test')).toMatchObject({ data: 'sent to [REDACTED]' })
  })

  it('cleans page timing reports too', () => {
    const out = cleanErrorReport({
      type: 'transaction',
      transaction: '/calendar',
      spans: [
        {
          description: 'GET /api/month?birthDate=1990-05-12',
          data: { 'http.url': '/api/month?birthDate=1990-05-12', 'http.query': '?city=Seoul' },
          span_id: '00f067aa0ba902b7',
          trace_id: '4bf92f3577b34da6a3ce929d0e0e4736',
          start_timestamp: 1,
        },
      ],
    } as unknown as ReportEvent)
    expectClean(out)
    expect(out.spans![0]).toMatchObject({
      description: 'GET /api/month',
      span_id: '00f067aa0ba902b7',
      trace_id: '4bf92f3577b34da6a3ce929d0e0e4736',
    })
  })
})

describe('what really leaves the site', () => {
  beforeEach(() => {
    vi.resetModules()
    init.mockClear()
  })
  afterEach(() => vi.unstubAllEnvs())

  type Options = {
    beforeSend: (event: ErrorEvent, hint: object) => ErrorEvent | null
    beforeSendTransaction: (event: ReportEvent) => ReportEvent
  }
  const options = () => init.mock.calls[0][0] as Options

  it.each(['nodejs', 'edge'])('server reports are cleaned (%s)', async (runtime) => {
    vi.stubEnv('NEXT_RUNTIME', runtime)
    const { register } = await import('@/instrumentation')
    await register()
    const out = options().beforeSend(report(), { originalException: new TypeError('boom') })
    expect(out).toEqual(cleanErrorReport(report()))
    expect(options().beforeSendTransaction(report())).toEqual(cleanErrorReport(report()))
  })

  it('server noise is still dropped', async () => {
    vi.stubEnv('NEXT_RUNTIME', 'nodejs')
    const { register } = await import('@/instrumentation')
    await register()
    const hint = { originalException: new Error('Too Many Requests') }
    expect(options().beforeSend(report(), hint)).toBeNull()
  })

  it('browser reports are cleaned, and noise is still dropped', async () => {
    await import('@/instrumentation-client')
    const { beforeSend, beforeSendTransaction } = options()
    const out = beforeSend(report(), { originalException: new TypeError('boom') })
    expect(out).toEqual(cleanErrorReport(report()))
    expect(beforeSendTransaction(report())).toEqual(cleanErrorReport(report()))
    expect(beforeSend(report(), { originalException: new Error('Loading chunk 5') })).toBeNull()
  })
})

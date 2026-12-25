// @vitest-environment node
/**
 * /calendar 에 주소로 바로 들어온 사람에게는 첫 화면이 바로 나간다(캘린더 속도).
 *
 * loading.tsx 의 회색 대기 화면은 링크를 누른 사람의 것이다. 서버는 첫 화면이 준비될 때까지만 그것을 붙잡아
 * 두고(firstScreen.tsx), 준비되면 기다리지 않고 보낸다. React 의 스트리밍 규칙에 기대는 일이라, 실제로 페이지를
 * 그리는 Next 안의 React 로 진짜 레이아웃 · 대기 화면 · 페이지를 그려 본다. 시계는 테스트가 넘길 때만 간다:
 * 화면 하나라도 문을 열지 않으면 그 페이지의 첫 바이트가 붙잡아 둔 시간만큼 늦어지고, 여기서 드러난다.
 */
import { PassThrough } from 'node:stream'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('react', async () => await import('next/dist/compiled/react' as string))
// 이 부품들은 node_modules 의 다른 React 를 잡는다 — 훅이 섞이지 않게 바꿔 둔다.
vi.mock('next/link', () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: () => {}, push: () => {}, refresh: () => {} }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/calendar',
}))
vi.mock('next-auth/react', () => ({
  useSession: () => ({ status: 'unauthenticated', data: null }),
}))
vi.mock('@/i18n/I18nProvider', () => ({
  useI18n: () => ({ locale: 'en', setLocale: () => {}, t: (key: string) => key }),
}))
vi.mock('next/headers', () => ({
  headers: async () => new Headers({ 'x-vercel-ip-timezone': 'America/New_York' }),
  cookies: async () => ({ get: () => undefined }),
}))
vi.mock('@/i18n/server', () => ({ detectServerLocale: async () => 'en' }))
vi.mock('@/components/seo/SEO', () => ({ getServerLocale: async () => 'en' }))
vi.mock('@/lib/auth/session', () => ({
  getServerSession: async () => null,
  auth: async () => null,
}))
// 달은 끝내 오지 않는다 — 첫 화면이 달을 기다리면 아무것도 나가지 않는다.
const { never } = vi.hoisted(() => ({ never: () => new Promise<never>(() => {}) }))
vi.mock('@/app/calendar/plainMonthServer', async (orig) => ({
  ...(await orig<typeof import('@/app/calendar/plainMonthServer')>()),
  loadPlainMonth: never,
}))
vi.mock('@/app/calendar/loadTierData', async (orig) => ({
  ...(await orig<typeof import('@/app/calendar/loadTierData')>()),
  loadTierData: never,
}))
vi.mock('@/app/calendar/preview/sampleModel', () => ({ loadSampleCalendarModel: never }))
vi.mock('@/lib/cache/redis-rate-limit', async (orig) => ({
  ...(await orig<typeof import('@/lib/cache/redis-rate-limit')>()),
  rateLimit: never,
}))
vi.mock('@/lib/db/prisma', () => ({ prisma: { calendarBuildCache: { findUnique: never } } }))

import { Suspense, use } from 'react'
import Layout from '@/app/calendar/layout'
import Loading from '@/app/calendar/loading'
import CalendarPage from '@/app/calendar/page'
import PreviewPage from '@/app/calendar/preview/page'
import PreviewLoading from '@/app/calendar/preview/loading'
import HowPage from '@/app/calendar/how/page'
import { FirstScreenReady } from '@/app/calendar/firstScreen'

type Renderer = Pick<typeof import('react-dom/server.node'), 'renderToPipeableStream'>
const { renderToPipeableStream } = (await import(
  'next/dist/compiled/react-dom/server.node' as string
)) as Renderer

/**
 * Next 처럼 감싸 그린다: 레이아웃 > 대기 화면 > 페이지. 지금까지 나간 HTML 과 다 나갔는지를 본다.
 * header = 달력 위에 놓이는 사이트 머리글의 글자 수.
 */
function visit(page: ReactNode, header = 0) {
  const sent: string[] = []
  const out = new PassThrough()
  out.on('data', (chunk) => sent.push(String(chunk)))
  const done = new Promise<void>((resolve) => out.on('end', resolve))
  const stream = renderToPipeableStream(
    <html>
      <body>
        <header>{'x'.repeat(header)}</header>
        <Layout>
          <Suspense fallback={<Loading />}>{page}</Suspense>
        </Layout>
      </body>
    </html>,
    { onShellReady: () => stream.pipe(out), onError: () => undefined }
  )
  return { done, html: () => sent.join('') }
}
/** 그리기는 setImmediate 로 돈다. */
const turns = async () => {
  for (let i = 0; i < 50; i++) await new Promise((resolve) => setImmediate(resolve))
}
/** 대기 화면(components/site/PageLoading)의 자리 이름 — 예시 달의 자리도 같은 붓선을 쓴다. */
const GREY = 'loadingPage'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  // Fizz 는 서버 컴포넌트(async)를 그릴 수 있지만 클라이언트에서는 안 된다고 알려 준다.
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('a direct visit gets the first screen at once', () => {
  const LINK = {
    date: '1990-07-04',
    time: '09:15',
    lat: '40.7128',
    lng: '-74.006',
    tz: 'America/New_York',
    gender: 'female',
    place: 'New York',
  }
  const calendar = (sp: Record<string, string>) => (
    <CalendarPage searchParams={Promise.resolve(sp)} />
  )
  const preview = () => (
    <Suspense fallback={<PreviewLoading />}>
      <PreviewPage />
    </Suspense>
  )
  const FIRST: [string, () => ReactNode, string][] = [
    ['/calendar without a birthday: the welcome', () => calendar({}), 'data-testid="sample-peek"'],
    ['/calendar with a birthday: the frame', () => calendar(LINK), 'data-testid="calendar-frame"'],
    ['/calendar/preview: the frame', preview, 'data-testid="calendar-frame"'],
    ['/calendar/how: the text', () => <HowPage />, 'href="/calendar"'],
  ]
  it.each(FIRST)('%s', async (_name, page, firstScreen) => {
    const v = visit(page())
    await turns()
    expect(v.html()).toContain(firstScreen)
    expect(v.html()).not.toContain(GREY)
  })

  // React 는 머리글까지 합쳐 12.8KB 를 넘는 첫 화면을 숨겨 보냈다가 갈아 끼운다(그 전에 한 번 그려지면
  // 0.3초 뒤). 달력의 틀은 약 9KB 라, 머리글이 조금 길어져도 제자리에 바로 나갈 만큼 작아야 한다.
  it.each(FIRST)('%s, in place under a longer site header', async (_name, page, firstScreen) => {
    const v = visit(page(), 2500)
    await turns()
    const before = v.html().split(firstScreen)[0]
    expect(before).not.toBe(v.html())
    expect(before.includes('<div hidden')).toBe(false)
  })

  it.each(FIRST)('%s, and never the grey one, however long the header', async (_n, page, first) => {
    const v = visit(page(), 20_000)
    await turns()
    expect([v.html().includes(first), v.html().includes(GREY)]).toEqual([true, false])
  })

  it('and the old screen of the emergency switch waits for nothing either', async () => {
    vi.stubEnv('CALENDAR_V2', 'off')
    for (const page of [calendar(LINK), preview()]) {
      const v = visit(page)
      await turns()
      // 예전 화면의 첫 화면은 회색 화면 그대로다.
      expect(v.html()).toContain('aria-label="Loading"')
    }
  })
})

describe('when the page has no first screen yet', () => {
  const Page = ({ page }: { page: Promise<ReactNode> }) => use(page)
  const big = <p>{'Your calendar. '.repeat(400)}</p>

  it('nothing is sent for a moment, then the page alone', async () => {
    let ready: (page: ReactNode) => void = () => {}
    const v = visit(<Page page={new Promise((resolve) => (ready = resolve))} />)
    await turns()
    await vi.advanceTimersByTimeAsync(200)
    await turns()
    expect(v.html()).toBe('')
    ready([big, <FirstScreenReady key="ready" />])
    await v.done
    expect(v.html()).toContain('Your calendar')
    expect(v.html()).not.toContain(GREY)
  })

  it('a slow server sends the waiting screen after a quarter of a second', async () => {
    const v = visit(<Page page={never()} />)
    await turns()
    await vi.advanceTimersByTimeAsync(250)
    await turns()
    expect(v.html()).toContain(GREY)
  })

  it('a server that was busy until the time ran out still sends the page alone', async () => {
    let ready: (page: ReactNode) => void = () => {}
    const v = visit(<Page page={new Promise((resolve) => (ready = resolve))} />)
    await turns()
    // 남의 달을 계산하느라 막혀 있다가 풀리면 밀린 시계가 먼저 울리고, 페이지는 바로 뒤에 준비된다.
    vi.advanceTimersByTime(250)
    ready([big, <FirstScreenReady key="ready" />])
    await v.done
    expect(v.html()).toContain('Your calendar')
    expect(v.html().includes(GREY)).toBe(false)
  })

  it('a page that fails does not hang', async () => {
    const failed = Promise.reject(new Error('page failed'))
    failed.catch(() => undefined)
    const v = visit(<Page page={failed} />)
    await turns()
    await vi.advanceTimersByTimeAsync(250)
    await v.done
    expect(v.html()).toContain(GREY)
  })
})

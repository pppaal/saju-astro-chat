// @vitest-environment node
/**
 * /calendar 의 대기 화면(loading.tsx)은 링크를 누른 사람에게만 보인다(캘린더 속도).
 *
 * 주소로 바로 들어온 사람에게는 서버가 페이지를 바로 보낸다 — 회색 화면을 먼저 보내지도, 기다리지도 않는다.
 * React 의 스트리밍 규칙(안쪽이 먼저 끝나면 대기 화면을 버린다)에 기대는 일이라, 실제로 페이지를 그리는
 * Next 안의 React 로 잰다: Next 를 올렸을 때 규칙이 바뀌었으면 여기서 드러난다.
 */
import { PassThrough } from 'node:stream'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('react', async () => await import('next/dist/compiled/react' as string))

import { Suspense, use } from 'react'
import Loading from '@/app/calendar/loading'

type Renderer = Pick<typeof import('react-dom/server.node'), 'renderToPipeableStream'>
const { renderToPipeableStream } = (await import(
  'next/dist/compiled/react-dom/server.node' as string
)) as Renderer

const Page = ({ page }: { page: Promise<ReactNode> }) => use(page)

/** Next 처럼 페이지를 loading.tsx 로 감싸 그린다. 지금까지 나간 HTML 과 첫 바이트가 나갔는지를 본다. */
function visit(page: Promise<ReactNode>) {
  page.catch(() => undefined)
  const sent: string[] = []
  const out = new PassThrough()
  out.on('data', (chunk) => sent.push(String(chunk)))
  const done = new Promise<void>((resolve) => out.on('end', resolve))
  const stream = renderToPipeableStream(
    <main>
      <Suspense fallback={<Loading />}>
        <Page page={page} />
      </Suspense>
    </main>,
    { onShellReady: () => stream.pipe(out), onError: () => undefined }
  )
  return { done, html: () => sent.join('') }
}
/** 그리기는 setImmediate 로 돈다 — 시계(setTimeout)는 테스트가 넘길 때만 간다. */
const turns = async () => {
  for (let i = 0; i < 20; i++) await new Promise((resolve) => setImmediate(resolve))
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
})
afterEach(() => {
  vi.useRealTimers()
})

describe('the waiting screen of /calendar on a direct visit', () => {
  it('is not sent, and nothing waits for it', async () => {
    let ready: (page: ReactNode) => void = () => {}
    const v = visit(new Promise((resolve) => (ready = resolve)))
    await turns()
    // 페이지가 무엇을 보일지 정하는 동안은 아무것도 나가지 않는다.
    expect(v.html()).toBe('')
    ready(<h1>Your calendar</h1>)
    // 시계를 한 번도 넘기지 않았다 — 붙잡아 둔 시간(1초)과 상관없이 바로 끝까지 나간다.
    await v.done
    expect(v.html()).toContain('Your calendar')
    expect(v.html()).not.toContain('aria-label="Loading"')
  })

  it('is sent after a second when the page does not answer', async () => {
    const v = visit(new Promise(() => {}))
    await turns()
    await vi.advanceTimersByTimeAsync(900)
    await turns()
    expect(v.html()).toBe('')
    await vi.advanceTimersByTimeAsync(100)
    await turns()
    expect(v.html()).toContain('aria-label="Loading"')
  })

  it('does not hang when the page fails', async () => {
    const v = visit(Promise.reject(new Error('page failed')))
    await turns()
    await vi.advanceTimersByTimeAsync(1000)
    await v.done
    expect(v.html()).toContain('aria-label="Loading"')
  })
})

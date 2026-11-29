/**
 * D27 — 스트리밍 공개 대기 중에는 루트 provider 값이 바뀌지 않는다.
 *
 * React 19.2+ 는 도착한 loading.tsx → page 경계 내용을 숨은 컨테이너에 두고 경계 앞 주석을
 * '$~' 로 바꾼 뒤 다음 프레임에 공개한다. 그 사이 위쪽 컨텍스트가 바뀌면 React 가 경계를
 * 클라이언트에서 새로 그려 숨은 서버 사본과 DOM 이 겹친다. 여기서는 '$~' 표지를 직접 심어
 * 대기 동안 값이 묶이고, 공개('$')되면 풀리는지 본다.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, render, renderHook, screen, waitFor } from '@testing-library/react'
import React from 'react'
import {
  hasQueuedStreamReveal,
  useStreamSettledValue,
  whenStreamRevealsSettle,
} from '@/hooks/useStreamSettledValue'
import { I18nProvider, useI18n } from '@/i18n/I18nProvider'

/** body 에 Fizz 가 남기는 경계 표지를 심는다 — 반환값으로 공개('$')한다. */
function queueReveal(): { reveal: () => void } {
  const marker = document.createComment('$~')
  document.body.appendChild(marker)
  return {
    reveal: () => {
      marker.data = '$'
    },
  }
}

afterEach(() => {
  for (const node of Array.from(document.body.childNodes)) {
    if (node.nodeType === Node.COMMENT_NODE) node.remove()
  }
})

describe('hasQueuedStreamReveal', () => {
  it("'$~' 표지가 있을 때만 true", () => {
    expect(hasQueuedStreamReveal(document)).toBe(false)
    document.body.appendChild(document.createComment('$'))
    document.body.appendChild(document.createComment('/$'))
    expect(hasQueuedStreamReveal(document)).toBe(false)
    const q = queueReveal()
    expect(hasQueuedStreamReveal(document)).toBe(true)
    q.reveal()
    expect(hasQueuedStreamReveal(document)).toBe(false)
  })
})

describe('whenStreamRevealsSettle', () => {
  it('대기가 없으면 바로 부른다', () => {
    const run = vi.fn()
    whenStreamRevealsSettle(run)
    expect(run).toHaveBeenCalledTimes(1)
  })

  it('공개될 때까지 미뤘다가 한 번 부른다', async () => {
    const q = queueReveal()
    const run = vi.fn()
    whenStreamRevealsSettle(run)
    await Promise.resolve()
    expect(run).not.toHaveBeenCalled()
    q.reveal()
    await waitFor(() => expect(run).toHaveBeenCalledTimes(1))
  })

  it('취소하면 부르지 않는다', async () => {
    const q = queueReveal()
    const run = vi.fn()
    const cancel = whenStreamRevealsSettle(run)
    cancel()
    q.reveal()
    await new Promise((r) => setTimeout(r, 20))
    expect(run).not.toHaveBeenCalled()
  })

  it('공개가 오지 않아도 상한 시간이 지나면 부른다', async () => {
    queueReveal()
    const run = vi.fn()
    whenStreamRevealsSettle(run, 30)
    await waitFor(() => expect(run).toHaveBeenCalledTimes(1))
  })
})

describe('useStreamSettledValue', () => {
  it('첫 값은 그대로, 바뀐 값은 대기가 없으면 바로 넘긴다', () => {
    const { result, rerender } = renderHook(({ v }) => useStreamSettledValue(v), {
      initialProps: { v: 'a' },
    })
    expect(result.current).toBe('a')
    rerender({ v: 'b' })
    expect(result.current).toBe('b')
  })

  it('공개 대기 중에는 이전 값을 유지하고, 공개되면 최신 값으로 바꾼다', async () => {
    const q = queueReveal()
    const { result, rerender } = renderHook(({ v }) => useStreamSettledValue(v), {
      initialProps: { v: 'a' },
    })
    rerender({ v: 'b' })
    rerender({ v: 'c' })
    expect(result.current).toBe('a')
    await act(async () => {
      q.reveal()
    })
    await waitFor(() => expect(result.current).toBe('c'))
  })
})

describe('I18nProvider — 하이드레이션 직후 값 변경을 공개 뒤로 미룬다', () => {
  function Probe() {
    const { hydrated } = useI18n()
    return <span data-testid="hydrated">{String(hydrated)}</span>
  }

  it('공개 대기 동안 hydrated 가 false 로 남는다', async () => {
    const q = queueReveal()
    render(
      <I18nProvider initialLocale="en">
        <Probe />
      </I18nProvider>
    )
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20))
    })
    expect(screen.getByTestId('hydrated').textContent).toBe('false')
    await act(async () => {
      q.reveal()
    })
    await waitFor(() => expect(screen.getByTestId('hydrated').textContent).toBe('true'))
  })

  it('대기가 없으면 평소처럼 hydrated 가 true 가 된다', async () => {
    render(
      <I18nProvider initialLocale="en">
        <Probe />
      </I18nProvider>
    )
    await waitFor(() => expect(screen.getByTestId('hydrated').textContent).toBe('true'))
  })
})

/**
 * 관리 화면 공통 부품 — 불러오는 중 · 비어 있음 · 실패가 서로 다른 모습이고, 실패는 쉬운 말과
 * "다시 불러오기"를 보여 준다. 서버가 보낸 영문·주소·원문 오류는 화면에 나오지 않는다.
 */
import React from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { EmptyBox, FailedBox, LoadingBox, useAdminLoad } from '@/app/admin/LoadState'

const mockFetch = global.fetch as ReturnType<typeof vi.fn>

const RAW =
  "Invalid `prisma.pageView.findMany()` invocation: Can't reach database server at db.example.test:5432"

function answers(body: unknown, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body }
}

interface Rows {
  rows: string[]
}

/** 화면 하나를 흉내 낸다 — 진짜 화면들이 부품을 쓰는 모양 그대로. */
function Screen({ days }: { days: number }) {
  const { data, loading, error, reload } = useAdminLoad<Rows>(`/api/admin/things?days=${days}`)
  return (
    <div>
      <input aria-label="메모" />
      {error && (
        <FailedBox
          what="목록을"
          reason={error}
          onRetry={reload}
          retrying={loading}
          hasOlder={!!data}
        />
      )}
      {loading && !data && !error ? (
        <LoadingBox />
      ) : data ? (
        data.rows.length === 0 ? (
          <EmptyBox>아직 아무것도 없어요.</EmptyBox>
        ) : (
          <ul>
            {data.rows.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        )
      ) : null}
    </div>
  )
}

describe('관리 화면의 세 가지 모습', () => {
  beforeEach(() => {
    mockFetch.mockReset()
  })

  it('불러오는 중 → 내용', async () => {
    mockFetch.mockResolvedValueOnce(answers({ success: true, data: { rows: ['하나'] } }))
    render(<Screen days={7} />)
    expect(screen.getByRole('status')).toHaveTextContent('불러오는 중…')
    expect(await screen.findByText('하나')).toBeInTheDocument()
    expect(screen.queryByRole('status')).toBeNull()
    expect(mockFetch).toHaveBeenCalledWith(
      '/api/admin/things?days=7',
      expect.objectContaining({ cache: 'no-store' })
    )
  })

  it('비어 있음은 실패가 아니다', async () => {
    mockFetch.mockResolvedValueOnce(answers({ success: true, data: { rows: [] } }))
    render(<Screen days={7} />)
    expect(await screen.findByText('아직 아무것도 없어요.')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByRole('button', { name: '다시 불러오기' })).toBeNull()
  })

  it('실패는 쉬운 말로 알리고, 원문은 보이지 않으며, 다시 부르면 내용이 나온다', async () => {
    mockFetch.mockResolvedValueOnce(
      answers({ success: false, error: { code: 'INTERNAL_ERROR', message: RAW } }, 500)
    )
    render(<Screen days={7} />)
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('목록을 불러오지 못했어요.')
    expect(alert).toHaveTextContent('서버에 문제가 생겼어요.')
    expect(document.body.textContent).not.toMatch(/prisma|5432|INTERNAL|HTTP|500/)
    expect(screen.queryByText('아직 아무것도 없어요.')).toBeNull()

    // 다시 불러오기는 화면을 새로 열지 않는다 — 적어 둔 글이 남는다.
    fireEvent.change(screen.getByLabelText('메모'), { target: { value: '적던 글' } })
    mockFetch.mockResolvedValueOnce(answers({ success: true, data: { rows: ['둘'] } }))
    fireEvent.click(screen.getByRole('button', { name: '다시 불러오기' }))
    expect(screen.getByRole('button', { name: '다시 불러오는 중…' })).toBeDisabled()
    expect(await screen.findByText('둘')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByLabelText('메모')).toHaveValue('적던 글')
  })

  it('연결이 끊기거나 답이 글(HTML)이어도 영어가 나오지 않는다', async () => {
    mockFetch.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    const { unmount } = render(<Screen days={7} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('인터넷 연결이 끊겼거나')
    expect(document.body.textContent).not.toMatch(/Failed to fetch/)
    unmount()

    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 504,
      json: async () => {
        throw new SyntaxError('Unexpected token < in JSON')
      },
    })
    render(<Screen days={7} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('시간이 너무 오래 걸려서')
    expect(document.body.textContent).not.toMatch(/Unexpected|JSON|504/)
  })

  it('같은 기간을 다시 부르다 실패하면 앞 내용을 남기고 그렇다고 말한다', async () => {
    function WithRefresh() {
      const { data, error, loading, reload } = useAdminLoad<Rows>('/api/admin/things?days=7')
      return (
        <div>
          <button onClick={reload}>새로고침</button>
          {error && (
            <FailedBox reason={error} onRetry={reload} retrying={loading} hasOlder={!!data} />
          )}
          {data?.rows.join()}
        </div>
      )
    }
    mockFetch.mockResolvedValueOnce(answers({ data: { rows: ['앞 내용'] } }))
    render(<WithRefresh />)
    await screen.findByText('앞 내용')
    mockFetch.mockResolvedValueOnce(answers({ error: { message: 'boom' } }, 500))
    fireEvent.click(screen.getByRole('button', { name: '새로고침' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      '아래는 조금 전에 불러온 내용이에요.'
    )
    expect(screen.getByText('앞 내용')).toBeInTheDocument()
  })

  it('기간을 바꿨는데 실패하면 앞 기간의 숫자를 새 기간 아래 남기지 않는다', async () => {
    mockFetch.mockResolvedValueOnce(answers({ data: { rows: ['7일 숫자'] } }))
    const { rerender } = render(<Screen days={7} />)
    await screen.findByText('7일 숫자')
    mockFetch.mockResolvedValueOnce(answers({ error: { message: 'boom' } }, 500))
    rerender(<Screen days={30} />)
    const alert = await screen.findByRole('alert')
    expect(screen.queryByText('7일 숫자')).toBeNull()
    expect(alert).not.toHaveTextContent('조금 전에 불러온')
  })

  it('늦게 온 앞 답은 버린다', async () => {
    let late!: (v: unknown) => void
    mockFetch.mockReturnValueOnce(new Promise((r) => (late = r)))
    const { rerender } = render(<Screen days={30} />)
    mockFetch.mockResolvedValueOnce(answers({ data: { rows: ['7일 숫자'] } }))
    rerender(<Screen days={7} />)
    await screen.findByText('7일 숫자')
    await act(async () => late(answers({ data: { rows: ['30일 숫자'] } })))
    await waitFor(() => expect(screen.getByText('7일 숫자')).toBeInTheDocument())
    expect(screen.queryByText('30일 숫자')).toBeNull()
  })

  it('알아볼 수 없는 답은 "비어 있음"이 아니라 실패다', async () => {
    function Checked() {
      const { data, error, reload } = useAdminLoad<Rows>('/api/admin/things', (d) =>
        Array.isArray(d.rows)
      )
      if (error) return <FailedBox reason={error} onRetry={reload} />
      return data ? <EmptyBox>{data.rows.length}개</EmptyBox> : <LoadingBox />
    }
    mockFetch.mockResolvedValueOnce(answers({ success: true, data: {} }))
    render(<Checked />)
    expect(await screen.findByRole('alert')).toHaveTextContent('서버의 답을 읽지 못했어요.')
    mockFetch.mockResolvedValueOnce(answers({ data: { rows: [] } }))
    fireEvent.click(screen.getByRole('button', { name: '다시 불러오기' }))
    expect(await screen.findByText('0개')).toBeInTheDocument()
  })

  it('저장한 것을 바로 보여 주고, 저장 전에 떠난 답이 늦게 와도 되돌리지 않는다', async () => {
    function Editable() {
      const { data, reload, update } = useAdminLoad<Rows>('/api/admin/things')
      return (
        <div>
          <button onClick={reload}>새로고침</button>
          <button onClick={() => update(() => ({ rows: ['고친 글'] }))}>저장</button>
          <p data-testid="rows">{data?.rows.join()}</p>
        </div>
      )
    }
    mockFetch.mockResolvedValueOnce(answers({ data: { rows: ['처음 글'] } }))
    render(<Editable />)
    await screen.findByText('처음 글')

    let late!: (v: unknown) => void
    mockFetch.mockReturnValueOnce(new Promise((r) => (late = r)))
    fireEvent.click(screen.getByRole('button', { name: '새로고침' }))
    mockFetch.mockResolvedValueOnce(answers({ data: { rows: ['고친 글'] } }))
    fireEvent.click(screen.getByRole('button', { name: '저장' }))
    expect(screen.getByTestId('rows')).toHaveTextContent('고친 글')
    await act(async () => late(answers({ data: { rows: ['처음 글'] } })))
    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(3))
    expect(screen.getByTestId('rows')).toHaveTextContent('고친 글')
  })

  it('손가락으로 누를 만한 크기와 읽을 만한 글자', () => {
    render(<FailedBox reason="이유" onRetry={() => {}} />)
    const button = screen.getByRole('button', { name: '다시 불러오기' })
    expect(button.className).toContain('min-h-[44px]')
    expect(button.className).toContain('text-base')
    expect(screen.getByRole('alert').className).toContain('text-base')
  })
})

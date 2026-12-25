/**
 * 생일 기반 페이지 오류 화면(사이트 점검 FX-15) — /calendar · /calendar/preview · /destiny.
 *
 * - 사용자 탓("생년월일을 확인하라") 대신 솔직한 말.
 * - 다시 시도 = 서버 컴포넌트를 새로 받고(router.refresh) 경계를 푼다(reset).
 * - 생년월일 고치기 = 주소에 출생 정보가 있으면 이 자리에서 폼, 없으면(로그인 본명) 프로필.
 * - 실패한 출생 주소를 적어 둬 BirthStart 가 다시 같은 오류로 보내지 않게 한다.
 */
import React from 'react'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'

const refresh = vi.fn()
const replace = vi.fn()
let pathname = '/calendar'
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh, replace, push: vi.fn() }),
  usePathname: () => pathname,
}))
vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: null, status: 'unauthenticated' }),
}))
vi.mock('@/i18n/I18nProvider', () => ({
  useI18n: () => ({ locale: 'en', t: (k: string) => k }),
}))
vi.mock('@/hooks/useStaleChunkReload', () => ({ useStaleChunkReload: () => false }))
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }))
// 폼(ssr: false)은 가짜로, 나머지(안내 화면)는 진짜 next/dynamic 으로.
vi.mock('next/dynamic', async (importOriginal) => {
  const real = (await importOriginal<typeof import('next/dynamic')>()).default
  return {
    default: (load: never, options?: { ssr?: boolean }) =>
      options?.ssr === false ? FakeModal : real(load, options as never),
  }
})

function FakeModal(props: {
  initial: { birthDate?: string } | null
  persist?: boolean
  onSaved: (i: Record<string, unknown>) => void
}) {
  return (
    <div data-testid="edit-form" data-persist={String(props.persist)}>
      <span data-testid="prefill">{props.initial?.birthDate ?? 'none'}</span>
      <button
        type="button"
        onClick={() =>
          props.onSaved({
            birthDate: '1990-05-16',
            birthTime: '09:00',
            birthTimeUnknown: false,
            gender: 'female',
            timeZone: 'America/New_York',
            latitude: 40.7128,
            longitude: -74.006,
            savedAt: 'x',
          })
        }
      >
        save
      </button>
    </div>
  )
}

import '@/components/site/NoticeScreen' // fetched lazily: loaded here first, so no test waits for it
import BirthPageError, { BIRTH_PAGE_ERROR_COPY } from '@/components/birth/BirthPageError'
import { birthRouteFailedRecently } from '@/components/birth/birthRouteFailure'

const BIRTH_QS =
  '?lang=en&date=1990-05-15&time=14%3A30&tu=0&lat=40.7128&lng=-74.006&tz=America%2FNew_York&gender=female'
const err = Object.assign(new Error('engine failed'), { digest: 'abc123' })

beforeEach(() => {
  cleanup()
  refresh.mockClear()
  replace.mockClear()
  sessionStorage.clear()
  localStorage.clear()
  pathname = '/calendar'
  window.history.replaceState({}, '', '/calendar')
})

describe('BirthPageError', () => {
  it('솔직한 말 — 사용자 탓을 하지 않고, 크레딧 이야기를 하고, 오류 코드를 보여 준다', async () => {
    render(<BirthPageError error={err} reset={vi.fn()} page="calendar" />)
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe(
      'We couldn’t build your calendar right now'
    )
    const text = screen.getByRole('alert').textContent ?? ''
    expect(text).toMatch(/on us, not your birth details/)
    expect(text).toMatch(/never uses credits/)
    expect(text).toContain('Error code abc123')
    expect(text).not.toContain('engine failed')
    expect(screen.getByRole('link', { name: 'Home page' }).getAttribute('href')).toBe('/')
  })

  it('다시 시도 = refresh + reset', async () => {
    const reset = vi.fn()
    render(<BirthPageError error={err} reset={reset} page="calendar" />)
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(reset).toHaveBeenCalled())
    expect(refresh).toHaveBeenCalled()
  })

  it('주소에 출생 정보가 있으면: 실패를 적고, 고치기는 그 값으로 채운 폼', async () => {
    window.history.replaceState({}, '', `/calendar${BIRTH_QS}`)
    const reset = vi.fn()
    render(<BirthPageError error={err} reset={reset} page="calendar" />)
    await waitFor(() => expect(birthRouteFailedRecently('/calendar', BIRTH_QS)).toBe(true))
    fireEvent.click(await screen.findByRole('button', { name: 'Edit birth info' }))
    expect(screen.getByTestId('prefill').textContent).toBe('1990-05-15')
    // 저장된 내 정보로 연 화면이 아니라(링크로 받은 값) 내 저장 정보를 덮어쓰지 않는다.
    expect(screen.getByTestId('edit-form').getAttribute('data-persist')).toBe('false')
    fireEvent.click(screen.getByText('save'))
    await waitFor(() => expect(replace).toHaveBeenCalled())
    expect(String(replace.mock.calls[0][0])).toMatch(
      /^\/calendar\?lang=en&date=1990-05-16&time=09%3A00/
    )
    expect(reset).toHaveBeenCalled()
    expect(birthRouteFailedRecently('/calendar', BIRTH_QS)).toBe(false)
  })

  it('내 저장 정보로 연 화면이면 고친 값을 저장한다', async () => {
    localStorage.setItem(
      'destinypal:birthInfo:v1',
      JSON.stringify({
        birthDate: '1990-05-15',
        birthTime: '14:30',
        birthTimeUnknown: false,
        gender: 'female',
        latitude: 40.7128,
        longitude: -74.006,
        timeZone: 'America/New_York',
        savedAt: 'x',
      })
    )
    window.history.replaceState({}, '', `/calendar${BIRTH_QS}`)
    render(<BirthPageError error={err} reset={vi.fn()} page="calendar" />)
    await waitFor(() => expect(birthRouteFailedRecently('/calendar', BIRTH_QS)).toBe(true))
    fireEvent.click(await screen.findByRole('button', { name: 'Edit birth info' }))
    expect(screen.getByTestId('edit-form').getAttribute('data-persist')).toBe('true')
  })

  it('로그인 본명 화면(주소에 출생 정보 없음)이면 고치기 = 프로필', async () => {
    render(<BirthPageError error={err} reset={vi.fn()} page="destiny" />)
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe(
      BIRTH_PAGE_ERROR_COPY.destiny.title.en
    )
    expect(screen.getByRole('link', { name: 'Edit birth info' }).getAttribute('href')).toBe(
      '/profile'
    )
    expect(sessionStorage.length).toBe(0)
  })

  it('샘플 달력(/calendar/preview) — 내 달력 보기로', async () => {
    pathname = '/calendar/preview'
    window.history.replaceState({}, '', '/calendar/preview')
    render(<BirthPageError error={err} reset={vi.fn()} page="calendar" />)
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe(
      BIRTH_PAGE_ERROR_COPY.preview.title.en
    )
    expect(screen.getByRole('link', { name: 'See my own calendar' }).getAttribute('href')).toBe(
      '/calendar'
    )
  })

  it('ko/en 짝이 모두 있다', () => {
    const walk = (o: unknown): void => {
      if (o && typeof o === 'object' && !('ko' in (o as object))) {
        Object.values(o as object).forEach(walk)
        return
      }
      const pair = o as { ko: string; en: string }
      expect(pair.ko.length).toBeGreaterThan(0)
      expect(pair.en.length).toBeGreaterThan(0)
    }
    walk(BIRTH_PAGE_ERROR_COPY)
  })
})

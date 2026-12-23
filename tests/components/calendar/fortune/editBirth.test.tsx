/**
 * 달력에서 출생 정보를 고친다 — 예전엔 잘못 넣은 생일을 고칠 길이 없었고, 'Add your birth time' 은
 * 손님을 프로필(로그인 벽)로 보냈다. 이제 둘 다 이 자리에서 창을 연다. 가상의 출생 정보만.
 */
import React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { useSession } from 'next-auth/react'
import FortuneCalendar from '@/components/calendar/fortune/FortuneCalendar'
import { isOwnCalendar } from '@/components/calendar/fortune/EditBirth'
import {
  buildReportBirthQuery,
  getStoredBirthInfo,
  saveBirthInfo,
  type StoredBirthInfo,
} from '@/app/(main)/birthInfoStorage'
import { makeModel, makeMonth } from './fixture'

vi.mock('@/lib/metrics/trackFunnel', () => ({ trackFunnel: vi.fn() }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
}))

const AUSTIN: Omit<StoredBirthInfo, 'savedAt'> = {
  birthDate: '1992-04-08',
  birthTime: '09:30',
  birthTimeUnknown: false,
  gender: 'female',
  city: 'Austin, United States',
  latitude: 30.2672,
  longitude: -97.7431,
  timeZone: 'America/Chicago',
}
const setUrl = (path: string) =>
  (window as unknown as { happyDOM: { setURL: (u: string) => void } }).happyDOM.setURL(
    `http://localhost:3000${path}`
  )

const assign = vi.fn()
const fetchSpy = vi.fn(async () => new Response('{}', { status: 401 }))

beforeEach(() => {
  ;(
    window as unknown as { happyDOM: { setViewport: (v: { width: number }) => void } }
  ).happyDOM.setViewport({ width: 390 })
  window.localStorage.clear()
  window.sessionStorage.clear()
  assign.mockClear()
  fetchSpy.mockClear()
  vi.stubGlobal('fetch', fetchSpy)
  vi.spyOn(window.location, 'assign').mockImplementation(assign)
  ;(useSession as ReturnType<typeof vi.fn>).mockReturnValue({
    status: 'unauthenticated',
    data: null,
    update: vi.fn(),
  })
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  setUrl('/')
})

/** 손님이 저장해 둔 자기 생일로 연 달력. */
function openOwn(over: Partial<StoredBirthInfo> = {}) {
  const info = { ...AUSTIN, ...over }
  saveBirthInfo(info)
  const stored = getStoredBirthInfo()!
  setUrl(`/calendar?${buildReportBirthQuery(stored, 'en')}`)
  const month = makeMonth('2026-12')
  const timeUnknown = info.birthTimeUnknown === true
  // 태어난 시각을 모르면 수월한 시간 줄이 'Depends on your birth hour · Add it' 가 된다.
  if (timeUnknown) for (const d of month.days) d.hours = null
  return render(
    <FortuneCalendar
      model={makeModel({ timeUnknown, balanceStable: !timeUnknown, months: [month] })}
      counselorBirth={info}
    />
  )
}

const birthDialog = () => screen.findByRole('dialog', { name: 'Your birth details' })
const saved = () => new URLSearchParams(String(assign.mock.calls[0]?.[0]).split('?')[1])

describe('a visitor corrects the birthday on the calendar', () => {
  it('opens the filled-in window from "Change" and shows the corrected calendar', async () => {
    openOwn()
    fireEvent.click(screen.getByRole('link', { name: 'Change your birth details' }))
    const box = await birthDialog()
    expect(box.closest('[class*="othersBirth"]')).toBeNull()
    const day = box.querySelector<HTMLSelectElement>('select[id$="date-day"]')!
    expect(day.value).toBe('8')
    expect(box.querySelector<HTMLInputElement>('input[type="time"]')!.value).toBe('09:30')

    fireEvent.change(day, { target: { value: '18' } })
    await act(async () => {
      fireEvent.click(within(box).getByRole('button', { name: 'See my calendar' }))
    })

    expect(String(assign.mock.calls[0][0])).toMatch(/^\/calendar\?/)
    expect(saved().get('date')).toBe('1992-04-18')
    expect(saved().get('time')).toBe('09:30')
    expect(getStoredBirthInfo()?.birthDate).toBe('1992-04-18')
    // 손님에게 로그인 전용 주소를 부르지 않는다.
    expect(fetchSpy.mock.calls.map((c) => String((c as unknown[])[0]))).not.toContain(
      '/api/me/profile'
    )
  })

  it('adds the birth time without an account, with the time box ready to type in', async () => {
    openOwn({ birthTime: '00:00', birthTimeUnknown: true })
    const add = screen.getByRole('link', { name: 'Add your birth time' })
    expect(add.getAttribute('href')).toBe('/?openBirth=1')
    fireEvent.click(add)
    const box = await birthDialog()
    const time = box.querySelector<HTMLInputElement>('input[type="time"]')!
    expect(time.disabled).toBe(false)

    fireEvent.change(time, { target: { value: '07:15' } })
    await act(async () => {
      fireEvent.click(within(box).getByRole('button', { name: 'See my calendar' }))
    })
    expect(saved().get('time')).toBe('07:15')
    expect(saved().get('tu')).toBe('0')
  })

  it('opens from the day sheet too: the sheet gives way to the window', async () => {
    openOwn({ birthTime: '00:00', birthTimeUnknown: true })
    fireEvent.click(document.querySelector('[data-iso="2026-12-21"]')!)
    const sheet = document.querySelector<HTMLElement>('aside[role="dialog"]')!
    await waitFor(() => expect(sheet.contains(document.activeElement)).toBe(true))
    fireEvent.click(within(sheet).getByRole('link', { name: 'Add it', hidden: true }))
    const box = await birthDialog()
    await waitFor(() => expect(sheet.hidden).toBe(true))
    // 시트가 닫힌 뒤에도 뒤 화면은 잠겨 있고, 창은 쓸 수 있다.
    expect((document.querySelector('header') as HTMLElement).closest('[inert]')).toBeTruthy()
    expect(box.closest('[inert]')).toBeNull()
  })

  it('closes with Escape and gives the focus back to the link', async () => {
    openOwn()
    const change = screen.getByRole('link', { name: 'Change your birth details' })
    change.focus()
    fireEvent.click(change)
    await birthDialog()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: 'Your birth details' })).toBeNull()
    expect(document.activeElement).toBe(change)
  })

  it("does not overwrite my own details from another person's calendar", async () => {
    saveBirthInfo({ ...AUSTIN, birthDate: '1980-01-02' })
    setUrl(`/calendar?${buildReportBirthQuery({ ...AUSTIN, savedAt: '' }, 'en')}`)
    render(<FortuneCalendar model={makeModel()} counselorBirth={AUSTIN} />)
    fireEvent.click(screen.getByRole('link', { name: 'Change your birth details' }))
    const box = await birthDialog()
    expect(box.textContent).toContain('Your own saved details stay as they are.')
    // 'Delete' 는 내 저장 정보를 지운다 — 다른 사람의 달력에서는 CSS 로 숨긴다(othersBirth).
    expect(box.closest('[class*="othersBirth"]')).toBeTruthy()
    expect(within(box).getByRole('button', { name: 'Delete' }).className).toContain('modalDelete')
    expect(
      readFileSync('src/components/calendar/fortune/FortuneCalendar.module.css', 'utf8')
    ).toMatch(/\.othersBirth \[class\*='modalDelete'\] \{\s*display: none;/)
    await act(async () => {
      fireEvent.click(within(box).getByRole('button', { name: 'See my calendar' }))
    })
    expect(saved().get('date')).toBe('1992-04-08')
    expect(getStoredBirthInfo()?.birthDate).toBe('1980-01-02')
  })
})

describe('whose calendar is it', () => {
  const mine: StoredBirthInfo = { ...AUSTIN, savedAt: '' }
  const query = `?${buildReportBirthQuery(mine, 'en')}`
  it('is mine from the account, from my saved details, or when nothing is saved yet', () => {
    expect(isOwnCalendar('', null, true, 'en')).toBe(true)
    expect(isOwnCalendar(query, mine, false, 'en')).toBe(true)
    expect(isOwnCalendar(query, null, false, 'en')).toBe(true)
  })
  it('is not mine when I have other details, or an account and none on this device', () => {
    expect(isOwnCalendar(query, { ...mine, birthDate: '1980-01-02' }, false, 'en')).toBe(false)
    expect(isOwnCalendar(query, null, true, 'en')).toBe(false)
  })
})

it('the name at the top leads home', () => {
  render(<FortuneCalendar model={makeModel()} counselorBirth={AUSTIN} />)
  expect(screen.getByRole('link', { name: 'DestinyPal' }).getAttribute('href')).toBe('/')
})

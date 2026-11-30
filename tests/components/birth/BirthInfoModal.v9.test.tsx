/**
 * 출생 정보 시트 v9(S3, 브리프 §3.4 · 시안 Birth9) — 껍데기 · 문구 · 빠진 칸 안내가 바뀌어도 저장 규약은
 * 그대로인지 본다.
 *  - V9Sheet: 막기 아님(닫기 'Close' · Esc), 이름 = 제목, 설명 = 제목 아래 문단, 머리 줄 눈썹.
 *  - 기둥 자리(그림): 시간 모름이면 시주 칸이 점선 + 'not read', 이름도 바뀐다.
 *  - 빈 칸으로 저장: 저장 안 함, 'Still needed: …' 알림 줄(항목 = 그 칸으로 가는 단추), 칸마다
 *    aria-invalid + 'Missing' 표지, 첫 빈 칸에 포커스. 다 채우면 사라진다.
 *  - 저장 규약(브리프 '바꾸지 않는다'): saveBirthInfo 는 내부 표기 effectiveTime('00:00' = 모름),
 *    프로필 PATCH 는 시간 모름 = birthTime null + birthTimeUnknown true, '00:00' + false = 실제 자정 출생.
 *    persist=false 면 저장 · PATCH 없이 onSaved 만. 친 도시는 목록에서 골라야 저장된다.
 */
import React from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'

// useCitySearch 는 도시 DB(fetch) + tz-lookup 을 끌어온다 — 목록 한 줄만 흉내 낸다.
const cityState = vi.hoisted(() => ({
  suggestions: [] as Array<Record<string, unknown>>,
  openSug: false,
}))
vi.mock('@/hooks/calendar/useCitySearch', () => ({
  useCitySearch: () => ({
    suggestions: cityState.suggestions,
    selectedCity: null,
    openSug: cityState.openSug,
    isUserTyping: false,
    cityErr: null,
    setOpenSug: (v: boolean) => {
      cityState.openSug = v
    },
    setSelectedCity: vi.fn(),
    handleCityInputChange: vi.fn(),
    handleCitySelect: (hit: Record<string, unknown>) => ({ ...hit, timezone: 'Asia/Seoul' }),
  }),
}))
vi.mock('@/lib/cities/formatter', () => ({
  formatCityForDropdown: (name: string, country: string) => `${name}, ${country}`,
}))

const storage = vi.hoisted(() => ({
  saveBirthInfo: vi.fn(),
  clearBirthInfo: vi.fn(),
  stored: null as Record<string, unknown> | null,
}))
vi.mock('@/lib/birth/storage', async (importOriginal) => {
  const m = await importOriginal<typeof import('@/lib/birth/storage')>()
  return {
    ...m,
    saveBirthInfo: storage.saveBirthInfo,
    clearBirthInfo: storage.clearBirthInfo,
    getStoredBirthInfo: () => storage.stored,
  }
})

import BirthInfoModal from '@/components/birth/BirthInfoModal'

const fetchMock = vi.fn()

beforeEach(() => {
  storage.saveBirthInfo.mockReset()
  storage.clearBirthInfo.mockReset()
  storage.stored = null
  cityState.suggestions = []
  cityState.openSug = false
  fetchMock.mockReset()
  fetchMock.mockResolvedValue({ ok: false, json: async () => ({}) })
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function renderSheet(props: Partial<React.ComponentProps<typeof BirthInfoModal>> = {}) {
  const onClose = vi.fn()
  const onSaved = vi.fn()
  const onDeleted = vi.fn()
  const utils = render(
    <BirthInfoModal
      open
      initial={null}
      locale="en"
      onClose={onClose}
      onSaved={onSaved}
      onDeleted={onDeleted}
      {...props}
    />
  )
  return { onClose, onSaved, onDeleted, ...utils }
}

const select = (name: string) => screen.getByRole('combobox', { name })
function pickDate(y: string, m: string, d: string) {
  fireEvent.change(select('Year'), { target: { value: y } })
  fireEvent.change(select('Month'), { target: { value: m } })
  fireEvent.change(select('Day'), { target: { value: d } })
}
const patchCalls = () =>
  fetchMock.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === 'PATCH')

describe('v9 시트 껍데기', () => {
  it('막기 아님 — 이름 = 제목, 설명 = 문단, 눈썹 줄, 닫기 · Esc 로 닫힌다', () => {
    const { onClose } = renderSheet()
    const dialog = screen.getByRole('dialog', { name: 'Your birth details' })
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(dialog).toHaveAccessibleDescription(
      'Date, time and city set your pillars and chart. Same details, same reading, every time.'
    )
    expect(dialog.textContent).toContain('Birth details')
    expect(dialog.textContent).toContain('used for every reading')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }))
    expect(onClose).toHaveBeenCalledTimes(1)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(2)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(onClose).toHaveBeenCalledTimes(3)
  })

  it('처음 포커스는 제목', async () => {
    renderSheet()
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('heading', { level: 2 }))
    )
  })

  it('이름은 선택 — Optional 표지, 64자, 자동완성 name', () => {
    renderSheet()
    const name = screen.getByRole('textbox', { name: 'Name' })
    expect(name).toHaveAttribute('maxLength', '64')
    expect(name).toHaveAttribute('autoComplete', 'name')
    expect(name).toHaveAttribute('placeholder', 'What should we call you?')
    expect(name.closest('div')?.parentElement?.textContent).toContain('Optional')
  })

  it('저장된 정보가 없으면 삭제 단추가 없다', () => {
    renderSheet()
    expect(screen.queryByRole('button', { name: 'Delete saved details' })).toBeNull()
  })
})

describe('기둥 자리(그림, 계산 없음)', () => {
  it('네 칸 — 시간 모름을 고르면 시주 칸이 점선 + not read, 시간 칸은 잠기고 비워진다', () => {
    renderSheet()
    const slots = screen.getByRole('img', { name: 'Pillar slots: year, month, day and hour.' })
    expect(slots.querySelectorAll('[data-slot="empty"]')).toHaveLength(4)
    expect(slots.querySelector('[data-tile="hidden"]')).toBeNull()

    fireEvent.change(document.getElementById('birth-time')!, { target: { value: '14:30' } })
    fireEvent.click(screen.getByLabelText("I don't know my birth time"))

    const noHour = screen.getByRole('img', {
      name: 'Pillar slots: year, month and day. Hour not read.',
    })
    expect(noHour.querySelectorAll('[data-slot="empty"]')).toHaveLength(3)
    expect(noHour.querySelector('[data-tile="hidden"]')).not.toBeNull()
    expect(noHour.textContent).toContain('not read')
    const time = document.getElementById('birth-time') as HTMLInputElement
    expect(time).toBeDisabled()
    expect(time.value).toBe('')
  })
})

describe('빈 칸으로 저장 — 알림 줄 · 표지 · 포커스', () => {
  it('저장하지 않고 Still needed 줄 + 칸 표지, 첫 빈 칸(Year)에 포커스', () => {
    const { onSaved } = renderSheet()
    fireEvent.click(screen.getByRole('button', { name: 'Save & start' }))
    expect(onSaved).not.toHaveBeenCalled()
    expect(storage.saveBirthInfo).not.toHaveBeenCalled()

    const notice = screen.getByTestId('birth-missing')
    expect(notice).toHaveAttribute('role', 'status')
    expect(notice.textContent).toBe('MissingStill needed: birth date, birth time, gender.')
    expect(document.activeElement).toBe(select('Year'))
    for (const n of ['Year', 'Month', 'Day']) {
      expect(select(n)).toHaveAttribute('aria-invalid', 'true')
    }
    expect(document.getElementById('birth-time')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByRole('radiogroup', { name: 'Gender' })).toHaveAttribute(
      'aria-invalid',
      'true'
    )
    // 빨강이 아니라 먹 표지 — 칸 옆 'Missing'(날짜 · 시간 · 성별) + 알림 줄 라벨.
    expect(screen.getAllByText('Missing').length).toBeGreaterThanOrEqual(4)
  })

  it('항목 단추가 그 칸으로 포커스를 옮긴다(날짜는 안 고른 첫 칸, 성별은 첫 라디오)', () => {
    renderSheet()
    fireEvent.change(select('Year'), { target: { value: '1990' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save & start' }))
    // 년은 골랐으니 월로.
    expect(document.activeElement).toBe(select('Month'))
    expect(select('Year')).not.toHaveAttribute('aria-invalid')

    const notice = screen.getByTestId('birth-missing')
    fireEvent.click(within(notice).getByRole('button', { name: 'gender' }))
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'Female' }))
    fireEvent.click(within(notice).getByRole('button', { name: 'birth time' }))
    expect(document.activeElement).toBe(document.getElementById('birth-time'))
  })

  it('다 채우면 알림 줄과 표지가 사라진다', () => {
    renderSheet()
    fireEvent.click(screen.getByRole('button', { name: 'Save & start' }))
    expect(screen.getByTestId('birth-missing')).toBeTruthy()
    pickDate('1990', '5', '21')
    fireEvent.change(document.getElementById('birth-time')!, { target: { value: '09:30' } })
    fireEvent.click(screen.getByRole('radio', { name: 'Male' }))
    expect(screen.queryByTestId('birth-missing')).toBeNull()
    expect(screen.queryByText('Missing')).toBeNull()
  })

  it('도시를 치고 목록에서 안 고르면 저장되지 않는다(a city from the list)', () => {
    const { onSaved } = renderSheet()
    pickDate('1990', '5', '21')
    fireEvent.change(document.getElementById('birth-time')!, { target: { value: '09:30' } })
    fireEvent.click(screen.getByRole('radio', { name: 'Female' }))
    fireEvent.change(document.getElementById('birth-city')!, { target: { value: 'Seo' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save & start' }))
    expect(onSaved).not.toHaveBeenCalled()
    expect(screen.getByTestId('birth-missing').textContent).toBe(
      'MissingStill needed: a city from the list.'
    )
    expect(document.activeElement).toBe(document.getElementById('birth-city'))
    expect(document.getElementById('birth-city')).toHaveAttribute('aria-invalid', 'true')
  })
})

describe('저장 규약 — 바꾸지 않는다', () => {
  it('시간 모름: localStorage = 내부 표기 00:00 + 모름, PATCH = birthTime null + birthTimeUnknown true', async () => {
    const { onSaved } = renderSheet()
    pickDate('1990', '5', '21')
    fireEvent.click(screen.getByLabelText("I don't know my birth time"))
    fireEvent.click(screen.getByRole('radio', { name: 'Female' }))
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Save & start' }))
    })
    expect(storage.saveBirthInfo).toHaveBeenCalledWith(
      expect.objectContaining({
        birthDate: '1990-05-21',
        birthTime: '00:00',
        birthTimeUnknown: true,
        gender: 'female',
      })
    )
    const [[url, init]] = patchCalls()
    expect(url).toBe('/api/me/profile')
    const body = JSON.parse((init as RequestInit).body as string)
    expect(body).toMatchObject({
      birthDate: '1990-05-21',
      birthTime: null,
      birthTimeUnknown: true,
      gender: 'female',
      birthCity: null,
      tzId: null,
    })
    expect(onSaved).toHaveBeenCalledWith(
      expect.objectContaining({ birthTimeUnknown: true, birthTime: '00:00' })
    )
  })

  it('실제 자정 출생: 00:00 + birthTimeUnknown false 로 PATCH', async () => {
    renderSheet()
    pickDate('1988', '12', '3')
    fireEvent.change(document.getElementById('birth-time')!, { target: { value: '00:00' } })
    fireEvent.click(screen.getByRole('radio', { name: 'Male' }))
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Save & start' }))
    })
    const body = JSON.parse((patchCalls()[0][1] as RequestInit).body as string)
    expect(body).toMatchObject({ birthTime: '00:00', birthTimeUnknown: false, gender: 'male' })
  })

  it('목록에서 고른 도시는 좌표 · 타임존과 함께 저장된다', async () => {
    cityState.suggestions = [{ name: 'Seoul', country: 'KR', lat: 37.5665, lon: 126.978 }]
    cityState.openSug = true
    const { onSaved } = renderSheet()
    pickDate('1997', '3', '21')
    fireEvent.change(document.getElementById('birth-time')!, { target: { value: '14:30' } })
    fireEvent.click(screen.getByRole('radio', { name: 'Female' }))
    fireEvent.click(screen.getByRole('button', { name: 'Seoul, KR' }))
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Save & start' }))
    })
    expect(onSaved).toHaveBeenCalledWith(
      expect.objectContaining({
        city: 'Seoul, KR',
        latitude: 37.5665,
        longitude: 126.978,
        timeZone: 'Asia/Seoul',
      })
    )
    const body = JSON.parse((patchCalls()[0][1] as RequestInit).body as string)
    expect(body).toMatchObject({ birthCity: 'Seoul, KR', latitude: 37.5665, tzId: 'Asia/Seoul' })
  })

  it('persist=false(다른 사람으로 보기): 저장 · PATCH 없이 onSaved 만', async () => {
    const { onSaved } = renderSheet({ persist: false, startBlank: true })
    expect(screen.getByRole('dialog').textContent).toContain('not saved')
    pickDate('1990', '5', '21')
    fireEvent.click(screen.getByLabelText("I don't know my birth time"))
    fireEvent.click(screen.getByRole('radio', { name: 'Male' }))
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Save & start' }))
    })
    expect(storage.saveBirthInfo).not.toHaveBeenCalled()
    expect(patchCalls()).toHaveLength(0)
    expect(onSaved).toHaveBeenCalledWith(
      expect.objectContaining({ birthDate: '1990-05-21', birthTimeUnknown: true, gender: 'male' })
    )
  })

  it('저장된 정보를 시드로 채우고(세 갈래 timeToState), 삭제하면 비우고 PATCH null', async () => {
    storage.stored = {
      birthDate: '1990-05-21',
      birthTime: '00:00',
      birthTimeUnknown: false,
      gender: 'female',
      savedAt: '2020-01-01T00:00:00.000Z',
    }
    const confirm = vi.fn(() => true)
    vi.stubGlobal('confirm', confirm)
    const { onDeleted } = renderSheet()
    // '00:00' + false = 실제 자정 — 시간 칸에 그대로 보인다(모름 체크 아님).
    expect((document.getElementById('birth-time') as HTMLInputElement).value).toBe('00:00')
    expect(screen.getByLabelText("I don't know my birth time")).not.toBeChecked()
    expect((select('Year') as HTMLSelectElement).value).toBe('1990')
    expect(screen.getByRole('radio', { name: 'Female' })).toBeChecked()

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Delete saved details' }))
    })
    expect(confirm).toHaveBeenCalledWith(
      'Delete your saved birth details? You will need to enter them again next time.'
    )
    expect(storage.clearBirthInfo).toHaveBeenCalled()
    const body = JSON.parse((patchCalls()[0][1] as RequestInit).body as string)
    expect(body).toEqual({
      birthDate: null,
      birthTime: null,
      birthTimeUnknown: null,
      birthCity: null,
      tzId: null,
    })
    expect(onDeleted).toHaveBeenCalled()
  })
})

describe('저장된 정보 쓰기(내 정보 + 지인) — 네이티브 select', () => {
  it('프로필 · 지인을 불러와 고르면 칸이 채워진다', async () => {
    fetchMock.mockImplementation(async (url: string) => {
      if (url === '/api/me/profile') {
        return {
          ok: true,
          json: async () => ({
            user: {
              name: 'Mina',
              birthDate: '1995-02-09',
              birthTime: null,
              birthTimeUnknown: true,
              gender: 'F',
              birthCity: 'Busan, KR',
              latitude: 35.18,
              longitude: 129.08,
              tzId: 'Asia/Seoul',
            },
          }),
        }
      }
      if (url.startsWith('/api/me/circle')) {
        return {
          ok: true,
          json: async () => ({
            data: {
              people: [
                {
                  id: 'p1',
                  name: 'Jun',
                  relation: 'friend',
                  birthDate: '1992-06-06',
                  birthTime: '13:00',
                  gender: 'male',
                },
              ],
            },
          }),
        }
      }
      return { ok: false, json: async () => ({}) }
    })
    renderSheet({ startBlank: true })
    const load = await screen.findByRole('combobox', { name: 'Use saved details' })
    await waitFor(() => expect(within(load).getAllByRole('option')).toHaveLength(3))
    expect(within(load).getByRole('option', { name: 'My details · Mina' })).toBeTruthy()
    expect(within(load).getByRole('option', { name: 'Jun · friend' })).toBeTruthy()

    fireEvent.change(load, { target: { value: 'me' } })
    expect((load as HTMLSelectElement).value).toBe('me')
    expect((screen.getByRole('textbox', { name: 'Name' }) as HTMLInputElement).value).toBe('Mina')
    expect((select('Year') as HTMLSelectElement).value).toBe('1995')
    expect(screen.getByLabelText("I don't know my birth time")).toBeChecked()
    expect(screen.getByRole('radio', { name: 'Female' })).toBeChecked()
  })
})

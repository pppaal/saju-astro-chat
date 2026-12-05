/**
 * 궁합 picker 의 출생 도시(A16, 오너 결정 21) — 실제 PersonCard + 공용 BirthInfoFields +
 * useCompatibilityForm 으로 폼을 채우고 '분석 시작'까지 눌러, onSubmit 에 실리는 값
 * (= 페이지가 ?persons= 와 /api/compatibility/counselor 본문에 그대로 싣는 값)을 본다.
 *
 *   - 목록에서 고른 도시 → city + latitude/longitude + 그 도시 timeZone
 *   - "I don't know the birth city" → 도시·좌표 없음, 보는 사람 기기 tz (서버가 출생지 미상으로
 *     보고 상승궁·하우스를 가린다 — 684f12e 이후의 마스킹 그대로)
 *   - 타이핑만 하고 고르지 않음 → 'select a city from suggestions.' 에러, 제출 안 됨
 *
 * 무거운 것만 갈아끼운다: 도시 검색(16MB 목록) → 작은 고정 목록, 포커스 트랩, i18n(EN).
 */
import React from 'react'
import { render, screen, fireEvent } from '@testing-library/react'
import { vi, describe, it, expect, beforeEach } from 'vitest'

const DEVICE_TZ = 'America/New_York'

vi.mock('@/lib/saju/timezone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/saju/timezone')>()),
  getUserTimezone: () => DEVICE_TZ,
}))

// 카드마다 독립 상태를 갖는 도시 검색 — 두 글자 이상이면 고정 목록에서 접두어 일치를 띄운다.
vi.mock('@/hooks/calendar/useCitySearch', async () => {
  const ReactMod = await import('react')
  const CITIES = [
    {
      name: 'Seoul',
      country: 'KR',
      lat: 37.5665,
      lon: 126.978,
      timezone: 'Asia/Seoul',
      displayEn: 'Seoul, South Korea',
    },
    {
      name: 'Busan',
      country: 'KR',
      lat: 35.1796,
      lon: 129.0756,
      timezone: 'Asia/Seoul',
      displayEn: 'Busan, South Korea',
    },
  ]
  return {
    useCitySearch: () => {
      const [suggestions, setSuggestions] = ReactMod.useState<typeof CITIES>([])
      const [openSug, setOpenSug] = ReactMod.useState(false)
      return {
        suggestions,
        openSug,
        setOpenSug,
        handleCityInputChange: (q: string) => {
          const hits =
            q.trim().length >= 2
              ? CITIES.filter((c) => c.name.toLowerCase().startsWith(q.trim().toLowerCase()))
              : []
          setSuggestions(hits)
          setOpenSug(hits.length > 0)
        },
        handleCitySelect: (hit: (typeof CITIES)[number]) => hit,
      }
    },
  }
})

vi.mock('@/hooks/useCityAutocomplete', () => ({ useCityAutocomplete: vi.fn() }))
vi.mock('@/hooks/useFocusTrap', () => ({ useFocusTrap: () => ({ current: null }) }))
vi.mock('@/i18n/I18nProvider', () => ({
  useI18n: () => ({
    t: (_key: string, fallback?: string) => fallback ?? _key,
    locale: 'en',
  }),
}))
vi.mock('@/lib/birth/storage', () => ({
  getStoredBirthInfo: vi.fn(() => null),
  normGender: () => '',
  timeToState: (raw: unknown) => ({ birthTime: String(raw ?? ''), timeUnknown: false }),
}))

import { useSession } from 'next-auth/react'
import { CompatPersonPickerModal } from '@/app/compatibility/counselor/CompatPersonPickerModal'

const mockUseSession = useSession as unknown as ReturnType<typeof vi.fn>

function fillPerson(idx: number, name: string, date: [string, string, string], gender: string) {
  fireEvent.change(screen.getAllByPlaceholderText('Name')[idx], { target: { value: name } })
  fireEvent.change(screen.getAllByLabelText('Year')[idx], { target: { value: date[0] } })
  fireEvent.change(screen.getAllByLabelText('Month')[idx], { target: { value: date[1] } })
  fireEvent.change(screen.getAllByLabelText('Day')[idx], { target: { value: date[2] } })
  fireEvent.change(document.getElementById(`person-${idx}-time`)!, {
    target: { value: '09:30' },
  })
  fireEvent.change(document.getElementById(`person-${idx}-gender`)!, {
    target: { value: gender },
  })
}

const cityInput = (idx: number) => document.getElementById(`person-${idx}-city`) as HTMLInputElement
const unknownBox = (idx: number) => screen.getAllByLabelText("I don't know the birth city")[idx]
const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Analyze Compatibility' }))

describe('CompatPersonPickerModal — optional birth city with an "I don\'t know" choice (A16)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    window.localStorage.clear()
    mockUseSession.mockReturnValue({ status: 'unauthenticated', data: null, update: vi.fn() })
  })

  it('each card shows the optional city field and an unticked "I don\'t know" box', () => {
    render(<CompatPersonPickerModal onSubmit={vi.fn()} />)
    expect(screen.getAllByText('Birth city (optional)')).toHaveLength(2)
    expect(unknownBox(0)).not.toBeChecked()
    expect(unknownBox(1)).not.toBeChecked()
  })

  it('picked city → lat/lon/timeZone in the payload; "I don\'t know" → no coordinates, device tz', () => {
    const onSubmit = vi.fn()
    render(<CompatPersonPickerModal onSubmit={onSubmit} />)

    fillPerson(0, 'Alex', ['1990', '5', '15'], 'male')
    fireEvent.change(cityInput(0), { target: { value: 'Seo' } })
    fireEvent.click(screen.getByRole('button', { name: 'Seoul, South Korea' }))

    fillPerson(1, 'Sam', ['1992', '8', '3'], 'female')
    fireEvent.click(unknownBox(1))
    expect(unknownBox(1)).toBeChecked()
    expect(cityInput(1)).toBeDisabled()

    submit()
    expect(screen.queryByText(/select a city from suggestions/)).toBeNull()
    expect(onSubmit).toHaveBeenCalledTimes(1)
    const [a, b] = onSubmit.mock.calls[0][0]
    expect(a).toMatchObject({
      name: 'Alex',
      date: '1990-05-15',
      time: '09:30',
      gender: 'M',
      latitude: 37.5665,
      longitude: 126.978,
      timeZone: 'Asia/Seoul',
    })
    expect(a.city).toMatch(/^Seoul/)
    expect(b).toMatchObject({ name: 'Sam', date: '1992-08-03', gender: 'F', city: '' })
    expect(b.latitude).toBeUndefined()
    expect(b.longitude).toBeUndefined()
    expect(b.timeZone).toBe(DEVICE_TZ)
  })

  it("a blank city (box left unticked) is still allowed — today's city-unknown person", () => {
    const onSubmit = vi.fn()
    render(<CompatPersonPickerModal onSubmit={onSubmit} />)
    fillPerson(0, 'Alex', ['1990', '5', '15'], 'male')
    fillPerson(1, 'Sam', ['1992', '8', '3'], 'female')
    submit()
    expect(onSubmit).toHaveBeenCalledTimes(1)
    const [a, b] = onSubmit.mock.calls[0][0]
    for (const p of [a, b]) {
      expect(p.city).toBe('')
      expect(p.latitude).toBeUndefined()
      expect(p.timeZone).toBe(DEVICE_TZ)
    }
  })

  it('typed but not picked → the existing "select a city from suggestions" error, nothing sent', () => {
    const onSubmit = vi.fn()
    render(<CompatPersonPickerModal onSubmit={onSubmit} />)
    fillPerson(0, 'Alex', ['1990', '5', '15'], 'male')
    fillPerson(1, 'Sam', ['1992', '8', '3'], 'female')
    fireEvent.change(cityInput(1), { target: { value: 'Bus' } }) // suggestion shown, not clicked
    submit()
    expect(onSubmit).not.toHaveBeenCalled()
    expect(screen.getByText('2: select a city from suggestions.')).toBeInTheDocument()
  })

  it('ticking "I don\'t know" after picking a city drops the city, its coordinates and its timezone', () => {
    const onSubmit = vi.fn()
    render(<CompatPersonPickerModal onSubmit={onSubmit} />)
    fillPerson(0, 'Alex', ['1990', '5', '15'], 'male')
    fireEvent.change(cityInput(0), { target: { value: 'Seo' } })
    fireEvent.click(screen.getByRole('button', { name: 'Seoul, South Korea' }))
    expect(cityInput(0).value).toMatch(/^Seoul/)
    fireEvent.click(unknownBox(0))
    expect(cityInput(0).value).toBe('')
    fillPerson(1, 'Sam', ['1992', '8', '3'], 'female')
    submit()
    const [a] = onSubmit.mock.calls[0][0]
    expect(a.city).toBe('')
    expect(a.latitude).toBeUndefined()
    expect(a.longitude).toBeUndefined()
    expect(a.timeZone).toBe(DEVICE_TZ) // not Seoul's — the place was taken back
  })

  it('unticking re-opens the city field and a newly picked city reaches the payload', () => {
    const onSubmit = vi.fn()
    render(<CompatPersonPickerModal onSubmit={onSubmit} />)
    fillPerson(0, 'Alex', ['1990', '5', '15'], 'male')
    fillPerson(1, 'Sam', ['1992', '8', '3'], 'female')
    fireEvent.click(unknownBox(1))
    fireEvent.click(unknownBox(1))
    expect(cityInput(1)).not.toBeDisabled()
    fireEvent.change(cityInput(1), { target: { value: 'Bu' } })
    fireEvent.click(screen.getByRole('button', { name: 'Busan, South Korea' }))
    submit()
    const [, b] = onSubmit.mock.calls[0][0]
    expect(b).toMatchObject({ latitude: 35.1796, longitude: 129.0756, timeZone: 'Asia/Seoul' })
  })
})

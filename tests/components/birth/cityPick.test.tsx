/**
 * 출생 도시 자동완성 — 목록 줄과 고른 뒤 한 줄(사이트 점검 FX-05).
 *
 * 입력란에는 "이름, 나라"만 남아 같은 이름의 다른 도시를 골라도 알기 어려웠다.
 * 이제 목록은 이름(굵게) + 주 · 나라(옅게), 고른 뒤엔 "Birth place: … · Pacific Time".
 */
import React from 'react'
import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import { splitCityDisplay, timeZoneLabel } from '@/components/birth/cityPickLabel'

const LA = {
  name: 'Los Angeles',
  country: 'US',
  lat: 34.05,
  lon: -118.24,
  region: 'California',
  displayEn: 'Los Angeles, California, United States',
}
const LA_MX = {
  name: 'Los Angeles',
  country: 'MX',
  lat: 25.53,
  lon: -103.5,
  region: 'Durango',
  displayEn: 'Los Angeles, Durango, Mexico',
}

vi.mock('@/hooks/calendar/useCitySearch', async () => {
  const R = await import('react')
  return {
    useCitySearch: () => {
      const [openSug, setOpenSug] = R.useState(true)
      return {
        suggestions: [LA, LA_MX],
        selectedCity: null,
        openSug,
        isUserTyping: false,
        cityErr: null,
        setOpenSug,
        setSelectedCity: vi.fn(),
        handleCityInputChange: vi.fn(),
        handleCitySelect: (c: typeof LA) => ({
          ...c,
          timezone: c.country === 'US' ? 'America/Los_Angeles' : 'America/Monterrey',
        }),
      }
    },
  }
})

import { BirthInfoFields } from '@/components/birth/BirthInfoFields'

describe('cityPickLabel', () => {
  it('표시 문자열을 이름 / 주 · 나라로', () => {
    expect(splitCityDisplay('Los Angeles, California, United States', 'Los Angeles')).toEqual({
      primary: 'Los Angeles',
      secondary: 'California, United States',
    })
    expect(splitCityDisplay('Seoul', 'Seoul')).toEqual({ primary: 'Seoul', secondary: '' })
  })

  it('시간대 이름', () => {
    expect(timeZoneLabel('America/Los_Angeles', 'en')).toBe('Pacific Time')
    expect(timeZoneLabel('America/New_York', 'en')).toBe('Eastern Time')
    expect(timeZoneLabel('Not/A_Zone', 'en')).toBe('A Zone time')
  })
})

describe('BirthInfoFields 도시 목록', () => {
  function Harness({ hint }: { hint?: string }) {
    const [state, setState] = React.useState({
      city: 'los angeles',
      latitude: null as number | null,
    })
    return (
      <BirthInfoFields
        locale="en"
        birthDate="1990-05-15"
        birthTime="14:30"
        timeUnknown={false}
        gender="female"
        city={state.city}
        latitude={state.latitude}
        onChange={(p) =>
          setState((s) => ({
            city: p.city ?? s.city,
            latitude: p.latitude === undefined ? s.latitude : p.latitude,
          }))
        }
        classes={hint ? { hint } : undefined}
      />
    )
  }

  it('목록 줄: 이름 + 주 · 나라', () => {
    render(<Harness />)
    const options = screen.getAllByRole('button', { name: /Los Angeles/ })
    expect(options[0].textContent).toBe('Los Angeles, California, United States')
    expect(options[1].textContent).toBe('Los Angeles, Durango, Mexico')
    expect(options[1].querySelector('[data-city-detail]')?.textContent).toBe(', Durango, Mexico')
  })

  it('고른 뒤: 주 · 나라 · 시간대를 한 줄로', () => {
    render(<Harness />)
    fireEvent.click(screen.getAllByRole('button', { name: /Los Angeles/ })[1])
    const line = document.querySelector('[data-city-picked]')
    // 멕시코 몬테레이 존 — 'Central Standard Time'(서머타임 없음). 캘리포니아였다면 'Pacific Time'.
    expect(line?.textContent).toMatch(/^Birth place: Los Angeles, Durango, Mexico · Central/)
  })

  it('고른 출생지 줄은 호스트가 준 글씨색을 쓴다 — 흰 모달에서 연한 글씨로 안 보이던 문제', () => {
    render(<Harness hint="text-[#44403c]" />)
    fireEvent.click(screen.getAllByRole('button', { name: /Los Angeles/ })[0])
    const line = document.querySelector('[data-city-picked]') as HTMLElement
    expect(line.className).toContain('text-[#44403c]')
    expect(line.style.opacity).toBe('')
  })

  it('호스트가 색을 안 주면 다크 카드용 기본 글씨색', () => {
    render(<Harness />)
    fireEvent.click(screen.getAllByRole('button', { name: /Los Angeles/ })[0])
    const line = document.querySelector('[data-city-picked]') as HTMLElement
    expect(line.className).toContain('text-[rgba(245,247,251,0.85)]')
  })
})

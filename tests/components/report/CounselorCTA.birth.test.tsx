/**
 * 상담사 CTA — 화면이 그린 사람(birth prop)을 localStorage 보다 우선한다
 * (캘린더 감사 consistency-10: 캘린더는 B 를 그렸는데 CTA 는 localStorage 의 A 를 실었다).
 */
import React from 'react'
import { render, screen } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/metrics/trackFunnel', () => ({ trackFunnel: vi.fn() }))

import CounselorCTA from '@/components/report/CounselorCTA'

const STORED = {
  name: 'SynthA',
  birthDate: '1990-05-15',
  birthTime: '14:30',
  birthTimeUnknown: false,
  gender: 'female',
  city: 'Seoul',
  latitude: 37.5665,
  longitude: 126.978,
  timeZone: 'Asia/Seoul',
  savedAt: '2026-12-01T00:00:00.000Z',
}

beforeEach(() => {
  window.localStorage.clear()
  window.localStorage.setItem('destinypal:birthInfo:v1', JSON.stringify(STORED))
})

describe('CounselorCTA — birth prop wins over localStorage', () => {
  it('links the counselor to the person the calendar rendered', () => {
    render(
      <CounselorCTA
        lang="en"
        question={{ ko: 'q', en: 'Help me read my fortune timing this month.' }}
        birth={{
          name: 'SynthB',
          birthDate: '1995-03-10',
          birthTime: '09:15',
          birthTimeUnknown: false,
          gender: 'male',
          city: 'Los Angeles',
          latitude: 34.05,
          longitude: -118.24,
          timeZone: 'America/Los_Angeles',
        }}
      />
    )
    const href = screen.getByRole('link').getAttribute('href') ?? ''
    expect(href).toContain('birthDate=1995-03-10')
    expect(href).toContain('timeZone=America%2FLos_Angeles')
    expect(href).not.toContain('1990-05-15')
  })

  it('without a birth prop it still falls back to the stored birth', () => {
    render(<CounselorCTA lang="en" />)
    expect(screen.getByRole('link').getAttribute('href')).toContain('birthDate=1990-05-15')
  })
})

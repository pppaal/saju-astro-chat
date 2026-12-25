/**
 * 오늘의 타로 날짜 — 보는 사람의 시계로 세고, UTC 날짜에서 하루 안쪽만, 한 사람 하루 한 장.
 */

import { describe, it, expect } from 'vitest'
import { dailyDate, dailyZone, openDate, secondsUntilDateIsOver } from '@/lib/tarot/dailyDate'

const utc = (iso: string) => new Date(iso)

describe('dailyZone', () => {
  it('브라우저 → 쿠키 → IP → 기본 존', () => {
    const all = { browserZone: 'Asia/Seoul', cookieZone: 'Europe/Paris', ipZone: 'America/Denver' }
    expect(dailyZone(all, 'en')).toBe('Asia/Seoul')
    expect(dailyZone({ ...all, browserZone: null }, 'en')).toBe('Europe/Paris')
    expect(dailyZone({ ipZone: 'America/Denver' }, 'en')).toBe('America/Denver')
    expect(dailyZone({}, 'en')).toBe('America/New_York')
    expect(dailyZone({}, 'ko')).toBe('Asia/Seoul')
  })

  it('정식 이름만 — UTC · 오프셋 · 모르는 이름은 다음 후보로', () => {
    for (const browserZone of ['UTC', '+05:00', 'Mars/Olympus', '', 'Etc/GMT-14']) {
      expect(dailyZone({ browserZone, ipZone: 'America/Denver' }, 'en')).toBe('America/Denver')
    }
  })
})

describe('dailyDate — 존의 오늘', () => {
  it('자정 앞뒤', () => {
    expect(dailyDate('America/New_York', utc('2026-12-24T04:59:59Z'))).toBe('2026-12-23')
    expect(dailyDate('America/New_York', utc('2026-12-24T05:00:00Z'))).toBe('2026-12-24')
    expect(dailyDate('Asia/Seoul', utc('2026-12-31T15:00:00Z'))).toBe('2027-01-01')
  })

  it('언제나 UTC 날짜에서 하루 안쪽', () => {
    for (const zone of ['Pacific/Kiritimati', 'Pacific/Pago_Pago', 'Asia/Kolkata', 'no/zone']) {
      for (let h = 0; h < 48; h++) {
        const now = new Date(Date.UTC(2026, 11, 31) + h * 3_600_000)
        const diff = Date.parse(dailyDate(zone, now)) - Date.parse(now.toISOString().slice(0, 10))
        expect(Math.abs(diff)).toBeLessThanOrEqual(86_400_000)
      }
    }
  })
})

describe('openDate — 하루 한 장', () => {
  const now = utc('2026-12-23T16:00:00Z') // 뉴욕 23일 · 서울 24일
  it('처음이면 지금 있는 곳의 오늘', () => {
    expect(openDate('America/New_York', now, null)).toBe('2026-12-23')
    expect(openDate('Asia/Seoul', now, null)).toBe('2026-12-24')
  })
  it('마지막 카드를 연 곳의 자정이 아직이면 그 카드 그대로', () => {
    const last = { date: '2026-12-23', zone: 'America/New_York' }
    expect(openDate('Asia/Seoul', now, last)).toBe('2026-12-23')
    expect(openDate('Asia/Seoul', utc('2026-12-24T05:00:00Z'), last)).toBe('2026-12-24')
  })
  it('날짜는 거꾸로 가지 않는다', () => {
    const last = { date: '2026-12-24', zone: 'Asia/Seoul' }
    expect(openDate('America/New_York', now, last)).toBe('2026-12-24')
    expect(openDate('America/New_York', utc('2026-12-25T05:00:00Z'), last)).toBe('2026-12-25')
  })
  it('오래된 기록은 막지 않는다', () => {
    const last = { date: '2026-12-01', zone: 'America/New_York' }
    expect(openDate('America/New_York', now, last)).toBe('2026-12-23')
  })
})

describe('secondsUntilDateIsOver', () => {
  it('UTC-12 의 자정까지, 지난 날짜는 60초', () => {
    expect(secondsUntilDateIsOver('2026-12-23', utc('2026-12-24T11:00:00Z'))).toBe(3600)
    expect(secondsUntilDateIsOver('2026-12-23', utc('2026-12-25T00:00:00Z'))).toBe(60)
  })
})

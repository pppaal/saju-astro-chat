/**
 * 어드민 화면의 날짜는 보는 사람의 브라우저 시간대가 아니라 한국시간(KST)으로 찍혀야
 * 한다 — 서버 집계(오늘·최근 N일·일별 버킷)가 전부 KST 라서. 뉴욕에 있는 운영자에게
 * 2026-12-09 00:30 KST 가입이 12-08 로 보이던 문제.
 */
import React from 'react'
import { readFileSync, readdirSync, statSync } from 'fs'
import path from 'path'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import AuditClient from '@/app/admin/audit/AuditClient'
import { formatKstDate, formatKstDateTime } from '@/lib/admin/formatKst'

const ADMIN_DIR = path.resolve(__dirname, '../../../src/app/admin')
// 다른 브랜치에서 수정 중인 파일은 이 가드에서 제외(tableOverflow 가드와 같은 기준).
const SKIP = new Set(['social'])

function clientFiles(dir: string): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name)
    if (statSync(full).isDirectory()) {
      if (!SKIP.has(name)) out.push(...clientFiles(full))
    } else if (/\.tsx?$/.test(name)) {
      out.push(full)
    }
  }
  return out
}

/** open 괄호 위치부터 짝이 맞는 닫는 괄호까지의 인자 텍스트. */
function callArgs(src: string, openIdx: number): string {
  let depth = 0
  for (let i = openIdx; i < src.length; i++) {
    if (src[i] === '(') depth += 1
    else if (src[i] === ')') {
      depth -= 1
      if (depth === 0) return src.slice(openIdx + 1, i)
    }
  }
  return src.slice(openIdx + 1)
}

describe('admin dates render in Korea time', () => {
  const savedTz = process.env.TZ
  const mockFetch = global.fetch as ReturnType<typeof vi.fn>

  beforeEach(() => {
    process.env.TZ = 'America/New_York'
    mockFetch.mockReset()
  })
  afterEach(() => {
    if (savedTz === undefined) delete process.env.TZ
    else process.env.TZ = savedTz
  })

  it('formats a 00:30 KST moment as the KST date even in New York', () => {
    const iso = '2026-12-08T15:30:00.000Z' // 2026-12-09 00:30 KST, 12-08 10:30 in New York
    // 로컬 시간대로 읽으면 뉴욕 날짜가 나온다(이 테스트가 TZ 를 실제로 바꿨다는 확인).
    expect(new Date(iso).getDate()).toBe(8)
    expect(formatKstDate(iso)).toBe('2026. 12. 9.')
    expect(formatKstDateTime(iso)).toBe('2026. 12. 9. 오전 12:30:00')
  })

  it('uses 오전/오후 with a 12-hour clock around noon and midnight', () => {
    expect(formatKstDateTime('2026-12-08T15:00:00.000Z')).toBe('2026. 12. 9. 오전 12:00:00')
    expect(formatKstDateTime('2026-12-09T02:59:59.000Z')).toBe('2026. 12. 9. 오전 11:59:59')
    expect(formatKstDateTime('2026-12-09T03:00:00.000Z')).toBe('2026. 12. 9. 오후 12:00:00')
    expect(formatKstDateTime('2026-12-09T14:05:09.000Z')).toBe('2026. 12. 9. 오후 11:05:09')
    expect(formatKstDateTime(Date.UTC(2026, 0, 1, 0, 7, 3))).toBe('2026. 1. 1. 오전 9:07:03')
    expect(formatKstDate(new Date('2026-12-31T15:00:00.000Z'))).toBe('2027. 1. 1.')
  })

  it('does not depend on the runtime ICU locale data', () => {
    // 어떤 ICU 는 ko-KR 오전/오후를 'AM'/'PM' 으로 찍는다(GitHub 러너에서 실제로 갈림).
    // 헬퍼가 Intl/toLocale* 를 아예 안 거치는지 — 다 막아도 같은 결과가 나와야 한다.
    const RealDTF = Intl.DateTimeFormat
    const boom = () => {
      throw new Error('ICU-dependent formatting used')
    }
    const spies = [
      vi.spyOn(Date.prototype, 'toLocaleString').mockImplementation(boom),
      vi.spyOn(Date.prototype, 'toLocaleDateString').mockImplementation(boom),
      vi.spyOn(Date.prototype, 'toLocaleTimeString').mockImplementation(boom),
    ]
    ;(Intl as { DateTimeFormat: unknown }).DateTimeFormat = boom
    try {
      expect(formatKstDateTime('2026-12-08T15:30:00.000Z')).toBe('2026. 12. 9. 오전 12:30:00')
      expect(formatKstDate('2026-12-08T15:30:00.000Z')).toBe('2026. 12. 9.')
    } finally {
      ;(Intl as { DateTimeFormat: unknown }).DateTimeFormat = RealDTF
      spies.forEach((s) => s.mockRestore())
    }
  })

  it('shows a dash for an unreadable date instead of "NaN" or throwing', () => {
    expect(formatKstDateTime('not a date')).toBe('—')
    expect(formatKstDate('not a date')).toBe('—')
  })

  it('renders the audit log time in KST for an admin in New York', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        data: {
          rangeDays: 30,
          totalLogs: 1,
          actionBreakdown: [{ action: 'grant_credits', count: 1 }],
          recentLogs: [
            {
              id: 'l1',
              createdAt: '2026-12-08T15:30:00.000Z',
              adminEmail: 'owner@example.test',
              action: 'grant_credits',
              targetType: 'user',
              targetId: 'user07',
              metadata: { amount: 10, source: 'gift' },
              success: true,
              errorMessage: null,
            },
          ],
        },
      }),
    })
    render(<AuditClient />)
    await waitFor(() => expect(screen.getByText('2026. 12. 9. 오전 12:30:00')).toBeInTheDocument())
  })

  const files = clientFiles(ADMIN_DIR)
  it.each(files.map((f) => [path.relative(ADMIN_DIR, f), f]))(
    '%s passes a time zone to every date format call',
    (_rel, file) => {
      const src = readFileSync(file as string, 'utf8')
      const bad: string[] = []
      // toLocaleDateString / toLocaleTimeString 은 항상 날짜. toLocaleString 은
      // new Date(...) 에 붙은 것만(숫자 천 단위 표기는 제외).
      const re =
        /(?:\.toLocale(?:Date|Time)String\()|(?:new Date\((?:[^()]|\([^()]*\))*\)\.toLocaleString\()/g
      let m: RegExpExecArray | null
      while ((m = re.exec(src))) {
        const open = m.index + m[0].length - 1
        if (!/timeZone/.test(callArgs(src, open))) {
          bad.push(
            src.slice(m.index, open + 1) +
              ' (line ' +
              src.slice(0, m.index).split('\n').length +
              ')'
          )
        }
      }
      expect(bad).toEqual([])
    }
  )
})

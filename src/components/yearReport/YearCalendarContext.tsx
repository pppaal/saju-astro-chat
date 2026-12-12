'use client'

/* 신년 리포트 v3 — 화면 안의 공용 상태: 열린 날 시트, 달마다 칸의 달, 보는 사람의 오늘, 달력 파일 링크.
   "오늘"은 서버가 준 값(serverToday)으로 그리고, 마운트 뒤 기기 시계로 다시 고른다(now 주입 가능).
   reportId 가 있으면(보관된 리포트) .ics 버튼은 서버 라우트 링크, 없으면(미리보기) 기기에서 만든다. */

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import {
  todayInTz,
  yearReportIcsHref,
  type ViewDay,
  type ViewLang,
} from '@/lib/destiny/yearReport/calendarViewTypes'
import DaySheet from './DaySheet'

interface YearCalendarCtx {
  lang: ViewLang
  stamp: string
  /** ref → .ics 링크(보관된 리포트만). null 이면 버튼이 기기에서 파일을 만든다. */
  icsHref: ((ref: string) => string) | null
  today: string
  /** 달마다 칸에서 지금 연 달(없으면 null — MonthByMonth 가 기본 달을 고른다). */
  month: string | null
  setMonth: (key: string) => void
  /** 달마다 칸으로 가서 그 달을 연다. */
  goMonth: (key: string) => void
  openDay: (ref: string) => void
}

const Ctx = createContext<YearCalendarCtx | null>(null)

export function useYearCalendar(): YearCalendarCtx {
  const c = useContext(Ctx)
  if (!c) throw new Error('useYearCalendar outside YearCalendarProvider')
  return c
}

const MONTHS_ID = 'yr-months'

export function YearCalendarProvider({
  lang,
  tz,
  stamp,
  reportId,
  days,
  serverToday,
  now,
  children,
}: {
  lang: ViewLang
  tz: string
  stamp: string
  /** 보관된 리포트 id — 있으면 .ics 를 서버 라우트(주인만)에서 받는다. */
  reportId?: string
  days: Record<string, ViewDay>
  /** 서버가 계산한 오늘 — 첫 그림(수화 불일치 없음). */
  serverToday: string
  /** 테스트 · 스크린샷용 고정 시각. 없으면 마운트 뒤 기기 시계. */
  now?: Date
  children: ReactNode
}) {
  const [today, setToday] = useState(() => (now ? todayInTz(now, tz) : serverToday))
  const [month, setMonth] = useState<string | null>(null)
  const [open, setOpen] = useState<string | null>(null)

  useEffect(() => {
    if (now) return
    const t = todayInTz(new Date(), tz)
    if (t !== serverToday) setToday(t)
  }, [now, tz, serverToday])

  const goMonth = useCallback((key: string) => {
    setMonth(key)
    window.requestAnimationFrame(() => {
      const el = document.getElementById(MONTHS_ID)
      if (!el) return
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      el.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' })
    })
  }, [])
  const openDay = useCallback((ref: string) => setOpen(ref), [])
  const icsHref = useMemo(
    () => (reportId ? (ref: string) => yearReportIcsHref(reportId, ref) : null),
    [reportId]
  )

  const value = useMemo(
    () => ({ lang, stamp, icsHref, today, month, setMonth, goMonth, openDay }),
    [lang, stamp, icsHref, today, month, goMonth, openDay]
  )
  const day = open ? days[open] : undefined
  return (
    <Ctx.Provider value={value}>
      {children}
      {day ? (
        <DaySheet
          key={day.ref}
          day={day}
          lang={lang}
          stamp={stamp}
          icsHref={icsHref ? icsHref(day.ref) : null}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </Ctx.Provider>
  )
}

export { MONTHS_ID }

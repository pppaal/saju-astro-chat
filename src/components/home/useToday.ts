'use client'

import { useEffect, useState } from 'react'
import { buildReportBirthQuery } from '@/app/(main)/birthInfoStorage'
import type { TodayAnswer } from '@/components/calendar/fortune/todayAnswer'
import { samePersonAsNow, TODAY_ANSWER_KEY } from '@/lib/auth/clearClientCache'
import { DAY_BASIS_COOKIE, deviceTimeZone, readBrowserCookie } from '@/lib/datetime/dayBasisShared'
import { useHome } from './HomeFace'

/** Longer than this nobody waits for one line. */
const WAIT_MS = 6000

/** null while we wait, 'none' when there is no answer to be had. */
export type Today = TodayAnswer | 'none' | null

/** Goes up when the answer says something new, so that no phone shows yesterday's kind of answer. */
const ANSWER = 'a2'

interface Kept {
  /** The question it answers: whose birthday, which clock, which day. */
  of: string
  today: TodayAnswer
}

function readKept(of: string): TodayAnswer | null {
  try {
    const kept = JSON.parse(localStorage.getItem(TODAY_ANSWER_KEY) ?? 'null') as Kept | null
    return kept?.of === of && kept.today?.title && kept.today.line ? kept.today : null
  } catch {
    return null
  }
}

function keep(of: string, today: TodayAnswer): void {
  try {
    localStorage.setItem(TODAY_ANSWER_KEY, JSON.stringify({ of, today } satisfies Kept))
  } catch {
    // No room, or storage is blocked. Then we ask again next time.
  }
}

/** Today's mark and sentence from the visitor's own calendar. The day's answer is kept on the device. */
export function useToday(): Today {
  const { locale, face, birth, ready, day, accountStamp } = useHome()
  // The same person as behind the link to the calendar (BandLink).
  const who = accountStamp ? '' : birth ? buildReportBirthQuery(birth, locale) : null
  const asks = ready && face === 'back' && who !== null
  const [answer, setAnswer] = useState<{ of: string; today: Today }>({ of: '', today: null })
  const zone = asks ? deviceTimeZone() : null
  // "Count days where I was born" has its own midnight, which this device cannot know.
  const bornClock = asks && readBrowserCookie(DAY_BASIS_COOKIE) === 'birth'
  const of = asks
    ? [who || `account ${accountStamp}`, locale, zone, day, bornClock, ANSWER].join('|')
    : ''

  useEffect(() => {
    if (!of) return
    const kept = bornClock ? null : readKept(of)
    if (kept) {
      setAnswer({ of, today: kept })
      return
    }
    setAnswer({ of, today: null })
    const samePerson = samePersonAsNow()
    const stop = new AbortController()
    let left = false
    const clock = setTimeout(() => stop.abort(), WAIT_MS)
    const query = new URLSearchParams(who || undefined)
    if (zone) query.set('vtz', zone)
    // The calendar does not need them, so they do not travel.
    query.delete('name')
    query.delete('place')
    fetch(`/api/calendar/today?${query}`, { credentials: 'include', signal: stop.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status))
        const body = (await res.json()) as { data?: { today?: TodayAnswer } }
        const today = body.data?.today
        if (!today?.title || !today.line) throw new Error('empty')
        if (left) return
        if (!bornClock && today.date === day && samePerson()) keep(of, today)
        setAnswer({ of, today })
      })
      .catch(() => {
        if (!left) setAnswer({ of, today: 'none' })
      })
      .finally(() => clearTimeout(clock))
    return () => {
      left = true
      clearTimeout(clock)
      stop.abort()
    }
    // `of` holds everything the request is made of.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [of])

  return answer.of === of ? answer.today : null
}

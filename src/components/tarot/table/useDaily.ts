// src/components/tarot/table/useDaily.ts
//
// 오늘의 카드를 받아 오는 일. 주소와 요청은 예전 오늘의 카드 화면과 같다: 이미 뽑은 카드가 있는지 묻고(GET),
// 없으면 뽑는다(POST). 무료이고 로그인도 필요 없다. 카드가 넘어가는 순간 그림이 있어야 하므로, 손님이
// 뒤집기 전에 미리 받아 둔다.

import { useCallback, useEffect, useRef, useState } from 'react'
import { apiFetch } from '@/lib/api'
import { deviceTimeZone } from '@/lib/datetime/dayBasisShared'
import { logger } from '@/lib/logger'

export interface DailyReading {
  /** YYYY-MM-DD. 서버가 센 날짜 — 이어서 본 날을 셀 때만 쓴다. */
  readonly date: string
  readonly card: { readonly name: string; readonly nameKo: string; readonly isReversed: boolean }
  readonly hook: string
  readonly message: string
}

export type Daily =
  /** 오늘 이미 뽑은 카드가 있는지 묻는 중. */
  | { readonly status: 'asking' }
  /** 뽑아서 쓰는 중. */
  | { readonly status: 'writing' }
  /** seen = 이 기기에서 이미 뒤집어 본 카드. */
  | { readonly status: 'here'; readonly reading: DailyReading; readonly seen: boolean }
  | { readonly status: 'failed' }

const PATH = '/api/tarot/daily'
/** 다른 탭에서 같은 카드를 쓰고 있으면(429) 잠시 뒤 다시 묻는다. */
const TRIES = 8
const WAIT_MS = 2500

/** 로그인하지 않은 사람도 하루 동안 같은 카드를 받게 하는 이름표(예전 화면과 같은 열쇠). */
function guestId(): string {
  try {
    const kept = localStorage.getItem('dp_guest')
    if (kept && /^[A-Za-z0-9_-]{8,64}$/.test(kept)) return kept
    const fresh = crypto.randomUUID().replace(/-/g, '').slice(0, 24)
    localStorage.setItem('dp_guest', fresh)
    return fresh
  } catch {
    return ''
  }
}

async function ask(method: 'GET' | 'POST'): Promise<DailyReading | 'busy' | null> {
  const guest = guestId()
  const zone = deviceTimeZone()
  const res = await apiFetch(PATH, {
    method,
    headers: { ...(guest && { 'x-dp-guest': guest }), ...(zone && { 'x-dp-tz': zone }) },
  })
  if (res.status === 429) return 'busy'
  if (!res.ok) return null
  const json = (await res.json()) as { data?: { reading?: DailyReading } }
  return json.data?.reading ?? null
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

async function find(onWriting: () => void): Promise<DailyReading | null> {
  try {
    const kept = await ask('GET')
    if (kept && kept !== 'busy') return kept
    onWriting()
    for (let i = 0; i < TRIES; i++) {
      if (i > 0) await pause(WAIT_MS)
      const got = await ask('POST')
      if (got !== 'busy') return got
    }
  } catch (error) {
    logger.warn('[tarot-daily] could not get the card', { error: String(error) })
  }
  return null
}

const OPENED_KEY = 'tarot:daily-opened'

/** 이 카드를 이미 뒤집어 본 날. 막힌 저장소면 언제나 null — 다시 뒤집으면 된다. */
function openedOn(): string | null {
  try {
    return localStorage.getItem(OPENED_KEY)
  } catch {
    return null
  }
}

export function rememberOpened(date: string): void {
  try {
    localStorage.setItem(OPENED_KEY, date)
  } catch {
    // 다시 들어오면 한 번 더 뒤집는다.
  }
}

export function useDaily(): { readonly daily: Daily; readonly again: () => void } {
  const [daily, setDaily] = useState<Daily>({ status: 'asking' })
  const [attempt, setAttempt] = useState(0)
  /** 한 번에 한 번만 묻는다(개발 모드의 두 번 실행 포함). */
  const job = useRef<{ attempt: number; done: Promise<DailyReading | null> } | null>(null)
  useEffect(() => {
    let live = true
    if (job.current?.attempt !== attempt) {
      job.current = { attempt, done: find(() => setDaily({ status: 'writing' })) }
    }
    void job.current.done.then((reading) => {
      if (!live) return
      setDaily(
        reading
          ? { status: 'here', reading, seen: openedOn() === reading.date }
          : { status: 'failed' }
      )
    })
    return () => {
      live = false
    }
  }, [attempt])
  const again = useCallback(() => {
    setDaily({ status: 'writing' })
    setAttempt((n) => n + 1)
  }, [])
  return { daily, again }
}

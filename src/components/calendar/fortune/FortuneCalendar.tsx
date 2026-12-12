'use client'

/**
 * 쉬운 달력(CALENDAR_V2) — 진짜 달력 화면.
 *
 * 서버가 그 달의 PlainMonth(문장까지 렌더된 것)를 넘기고, 이 컴포넌트는 그리기 · 이동 · 시트만
 * 한다. 판단은 하나도 하지 않는다(엔진 → buildPlainMonth). 다른 달은 /api/calendar/month 로
 * 받아 기억하고(같은 달을 다시 묻지 않음), 다음 달은 미리 받는다 — 오늘 뒤 7일이 달을 넘을 때,
 * 버튼에 손이 갈 때, 그리고 오늘의 달을 보고 있으면 화면이 한가해진 뒤(requestIdleCallback) 한 번.
 * 데이터 절약 모드 · 2G 에서는 한가할 때 미리 받지 않는다(누를 때 받는다).
 *
 * 모바일: 날짜를 누르면 바텀 시트(role=dialog · Escape · 좌우 화살표 · Tab 은 시트 안에서 돈다 ·
 * 뒤 화면은 inert · 배경 스크롤 잠금 · 닫으면 그날 칸으로 포커스).
 * 데스크톱(≥1000px): 오른쪽 고정 패널이 고른 날을 보여 준다(CSS 가 둘 중 하나만 보인다 — 서버
 * 렌더와 첫 하이드레이션이 같은 마크업을 내도록 화면 폭은 누를 때만 읽는다).
 *
 * 개인정보: 퍼널 이벤트는 이름만 보낸다(출생 정보 · 날짜 없음). 캘린더 파일에도 출생 정보는 없다.
 * 다른 달 fetch 에는 서버가 정한 fetchParams(검사를 통과한 override 의 계산 필드만)만 싣는다 —
 * 주소창의 name · place · utm 같은 값은 보내지 않는다.
 *
 * 오늘: 서버가 출생지 존으로 정한 todayIso 로 시작하고, 탭이 다시 보이거나 1분마다 그 존의 날짜를
 * 다시 본다(자정을 넘겨 열어 둔 탭이 어제를 '오늘'로 보여 주지 않게). 앞으로만 간다 — 기기 시계가
 * 늦어도 서버가 정한 오늘보다 뒤로 가지 않는다.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSession } from 'next-auth/react'
import type {
  ActivityGroup,
  PlainCalendarModel,
  PlainDay,
  PlainMonth,
} from '@/lib/calendar-engine/plain/plainTypes'
import { addDays, addMonths, longDate, say, ui } from '@/lib/calendar-engine/plain/plainWords'
import { buildIcs, type CalendarNote } from '@/lib/calendar-engine/plain/ics'
import { counselorCtaHref } from '@/components/report/CounselorCTA'
import type { StoredBirthInfo } from '@/app/(main)/birthInfoStorage'
import { CREDIT_COSTS } from '@/lib/config/creditCosts'
import { firstQuestionsFreeLine } from '@/lib/funnel/counselorSuggestions'
import { trackFunnel } from '@/lib/metrics/trackFunnel'
import { IconSprite } from './icons'
import { MonthGrid } from './MonthGrid'
import { TodayCard } from './TodayCard'
import { BestDays } from './BestDays'
import { MonthReport } from './MonthReport'
import { ADD_BIRTH_TIME_HREF, DayRead } from './DayRead'
import { indexMonths, shouldIdlePrefetch } from './calendarView'
import styles from './FortuneCalendar.module.css'

const DESKTOP_QUERY = '(min-width: 1000px)'
const SHEET_MS = 260
const TOAST_MS = 2600
/** 한가할 때 다음 달 미리 받기 — requestIdleCallback 최대 대기 / 없을 때의 지연. */
const IDLE_TIMEOUT_MS = 5000
const IDLE_FALLBACK_MS = 3000
/** 출생지 존의 날짜를 다시 보는 주기. */
const TODAY_TICK_MS = 60_000

/** 그 존의 지금 날짜 'YYYY-MM-DD'. 존을 모르면 null. */
export function zoneTodayIso(timeZone: string, now: Date = new Date()): string | null {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now)
  } catch {
    return null
  }
}

/** 그 존의 UTC 오프셋(분). */
function zoneOffsetMin(timeZone: string, now: Date): number | null {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).formatToParts(now)
    const n = (t: string) => Number(parts.find((x) => x.type === t)?.value)
    const wall = Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'))
    return Math.round((wall - Math.floor(now.getTime() / 60_000) * 60_000) / 60_000)
  } catch {
    return null
  }
}

/** 기기 시간대가 달력 존과 지금 다른 오프셋인가(날짜가 하루 어긋날 수 있다). */
export function deviceZoneDiffers(timeZone: string, now: Date = new Date()): boolean {
  const device = Intl.DateTimeFormat().resolvedOptions().timeZone
  if (!device || device === timeZone) return false
  const a = zoneOffsetMin(timeZone, now)
  const b = zoneOffsetMin(device, now)
  return a !== null && b !== null && a !== b
}

const FOCUSABLE =
  'a[href], button:not([disabled]), summary, [tabindex]:not([tabindex="-1"]), input, select, textarea'

/** Tab 으로 닿는가 — 숨긴 곳 · 닫힌 details 안(그 summary 는 제외)이면 아니다. */
function isReachable(el: HTMLElement): boolean {
  if (el.closest('[hidden]')) return false
  const closed = el.closest('details:not([open])')
  if (!closed) return true
  return el.tagName === 'SUMMARY' && el.parentElement === closed
}

export interface FortuneCalendarProps {
  model: PlainCalendarModel
  /**
   * 화면이 그린 사람 — 'Ask about this day' 가 이 명식으로 상담사를 연다(캘린더 감사
   * consistency-10). 예시 화면은 넘기지 않는다(상담사는 보는 사람 자신의 명식을 쓴다).
   */
  counselorBirth?: Omit<StoredBirthInfo, 'savedAt'>
  /**
   * 다른 달 fetch 에 실을 생일 override 쿼리 — 서버가 정한다(검사를 통과한 override 의 계산 필드만:
   * date · time · tu · lat · lng · tz · gender; 세션 본명이면 없음). 예시 화면 = 예시 인물.
   */
  fetchParams?: Record<string, string>
}

type MonthStatus = { ym: string; kind: 'loading' | 'failed' | 'range' } | null

function isDesktop(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.(DESKTOP_QUERY).matches
}

function firstSelection(m: PlainMonth, todayIso: string): string {
  if (todayIso.startsWith(m.ym)) return todayIso
  return `${m.ym}-${String(m.best ?? 1).padStart(2, '0')}`
}

const noteOf = (d: PlainDay): CalendarNote => ({ iso: d.iso, ...d.note })

function downloadIcs(text: string, name: string) {
  const blob = new Blob([text], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1500)
}

export default function FortuneCalendar({
  model,
  counselorBirth,
  fetchParams,
}: FortuneCalendarProps) {
  const L = model.locale
  const [todayIso, setTodayIso] = useState(model.todayIso)
  const todayYm = todayIso.slice(0, 7)
  const [zoneNote, setZoneNote] = useState(false)

  const [months, setMonths] = useState<Record<string, PlainMonth>>(() =>
    Object.fromEntries(model.months.map((m) => [m.ym, m]))
  )
  const [ym, setYm] = useState<string>(() =>
    model.months.some((m) => m.ym === todayYm) ? todayYm : (model.months[0]?.ym ?? todayYm)
  )
  const month = months[ym]
  const [sel, setSel] = useState<string | null>(() =>
    month ? firstSelection(month, todayIso) : null
  )
  const [tapped, setTapped] = useState(false)
  const [group, setGroup] = useState<ActivityGroup | null>(null)
  const [sheetIso, setSheetIso] = useState<string | null>(null)
  const [sheetOn, setSheetOn] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [status, setStatus] = useState<MonthStatus>(null)

  const idx = useMemo(() => indexMonths(months), [months])
  const inflight = useRef(new Map<string, Promise<PlainMonth | null>>())
  /** 지금 보려는 달 — 늦게 온 응답이 그사이 바뀐 화면을 덮지 않게(review F2) · 연타는 이 달에서 센다. */
  const wantedYm = useRef(ym)
  const lastTrigger = useRef<HTMLElement | null>(null)
  /** 시트를 연 날 — 시트 안에서 다른 날로 옮겨 가면 닫을 때 그날 칸으로 돌아간다(review M1). */
  const openedIso = useRef<string | null>(null)
  const rootRef = useRef<HTMLDivElement | null>(null)
  const sheetRef = useRef<HTMLElement | null>(null)
  const sheetTimer = useRef<number | undefined>(undefined)
  const toastTimer = useRef<number | undefined>(undefined)

  // ── 상담사 링크 · 크레딧 안내(실제 상수에서) ─────────────────────────
  const { status: authStatus } = useSession()
  const info: StoredBirthInfo | null = counselorBirth ? { ...counselorBirth, savedAt: '' } : null
  const freeLine = authStatus === 'unauthenticated' ? firstQuestionsFreeLine(L) : null
  // 로그인 확인 전에는 비워 둔다(자리는 CSS 가 잡는다) — 확인 뒤 한 번에 채워 줄이 뛰지 않게.
  const askCaption =
    authStatus === 'loading'
      ? ''
      : [say.askCaption(CREDIT_COSTS.counselorTurn, L), freeLine].filter(Boolean).join(' ')

  // ── 오늘 다시 보기 · 기기 시간대 안내 ───────────────────────────────
  useEffect(() => {
    const tz = model.timeZone
    if (!tz) return
    const tick = () => {
      const iso = zoneTodayIso(tz)
      if (iso) setTodayIso((prev) => (iso > prev ? iso : prev))
    }
    setZoneNote(deviceZoneDiffers(tz))
    const onVis = () => {
      if (document.visibilityState === 'visible') tick()
    }
    document.addEventListener('visibilitychange', onVis)
    const timer = window.setInterval(tick, TODAY_TICK_MS)
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      window.clearInterval(timer)
    }
  }, [model.timeZone])

  const showToast = useCallback((msg: string) => {
    setToast(msg)
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), TOAST_MS)
  }, [])

  // ── 달 받기 ───────────────────────────────────────────────────────
  const fetchMonth = useCallback(
    (target: string): Promise<PlainMonth | null> => {
      const known = inflight.current.get(target)
      if (known) return known
      // 서버가 정한 계산 필드만 — 주소창 쿼리(name · place · utm …)는 싣지 않는다(review F3).
      const qs = new URLSearchParams(fetchParams ?? {})
      qs.set('ym', target)
      const p = fetch(`/api/calendar/month?${qs.toString()}`)
        .then(async (res) => {
          if (!res.ok) {
            const body = (await res.json().catch(() => null)) as {
              error?: { message?: string }
            } | null
            throw new Error(body?.error?.message === 'month_out_of_range' ? 'range' : 'failed')
          }
          const json = (await res.json()) as { data?: { month?: PlainMonth } }
          const m = json?.data?.month
          if (!m || m.ym !== target) throw new Error('failed')
          setMonths((prev) => (prev[target] ? prev : { ...prev, [target]: m }))
          return m
        })
        .catch((err: unknown) => {
          inflight.current.delete(target)
          throw err
        })
      inflight.current.set(target, p)
      return p
    },
    [fetchParams]
  )

  const prefetch = useCallback(
    (target: string) => {
      if (months[target] || target < model.minYm || target > model.maxYm) return
      fetchMonth(target).catch(() => undefined)
    },
    [fetchMonth, model.maxYm, model.minYm, months]
  )

  // 오늘 뒤 7일(오늘 카드 띠 · 다음 좋은 날)이 달을 넘으면 다음 달을 미리.
  useEffect(() => {
    const ahead = addDays(todayIso, 7).slice(0, 7)
    if (ahead !== todayYm) prefetch(ahead)
  }, [prefetch, todayIso, todayYm])

  // 오늘의 달을 보고 있으면, 화면이 한가해진 뒤 다음 달을 한 번 미리 받는다 — 'Next' 가 바로
  // 열린다. 서버는 쉬운 달력 캐시 행이 있으면 작은 행 하나만 읽는다.
  const nextOfToday = addMonths(todayYm, 1)
  const haveNextOfToday = !!months[nextOfToday]
  useEffect(() => {
    if (ym !== todayYm || haveNextOfToday || nextOfToday > model.maxYm) return
    if (!shouldIdlePrefetch(typeof navigator === 'undefined' ? undefined : navigator)) return
    const run = () => prefetch(nextOfToday)
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number
      cancelIdleCallback?: (handle: number) => void
    }
    if (typeof w.requestIdleCallback === 'function') {
      const handle = w.requestIdleCallback(run, { timeout: IDLE_TIMEOUT_MS })
      return () => w.cancelIdleCallback?.(handle)
    }
    const timer = window.setTimeout(run, IDLE_FALLBACK_MS)
    return () => window.clearTimeout(timer)
  }, [haveNextOfToday, model.maxYm, nextOfToday, prefetch, todayYm, ym])

  const goMonth = useCallback(
    (target: string, selectIso?: string) => {
      if (target < model.minYm || target > model.maxYm) {
        setStatus({ ym: target, kind: 'range' })
        return
      }
      wantedYm.current = target
      const show = (m: PlainMonth) => {
        wantedYm.current = m.ym
        setYm(m.ym)
        setSel(selectIso ?? firstSelection(m, todayIso))
        setTapped(false)
        setGroup(null)
        setStatus(null)
      }
      const have = months[target]
      if (have) return show(have)
      setStatus({ ym: target, kind: 'loading' })
      // 늦게 온 응답 — 그사이 다른 달로 옮겼으면 화면은 그대로(받은 달은 fetchMonth 가 기억한다).
      fetchMonth(target).then(
        (m) => {
          if (m && wantedYm.current === target) show(m)
        },
        (err: unknown) => {
          if (wantedYm.current !== target) return
          wantedYm.current = ym
          setStatus({
            ym: target,
            kind: err instanceof Error && err.message === 'range' ? 'range' : 'failed',
          })
        }
      )
    },
    [fetchMonth, model.maxYm, model.minYm, months, todayIso, ym]
  )
  /** 이전 · 다음 — 읽는 중인 달이 있으면 그 달에서 센다(연타가 사라지지 않게 — review L1). */
  const stepMonth = useCallback(
    (n: number) => goMonth(addMonths(wantedYm.current || ym, n)),
    [goMonth, ym]
  )

  // ── 시트 뒤 화면: inert + 스크롤 잠금(review H3 · F9) ────────────────
  // 달력 안의 머리 · 본문 · 꼬리와, 달력 바깥(사이트 머리 · 건너뛰기 링크 …)의 형제들을 inert 로.
  // 시트 · 스크림(닫기 탭) · 토스트는 남긴다. 원래 inert 였던 것은 건드리지 않고, 건 것만 푼다.
  const inertOn = useRef<HTMLElement[]>([])
  const setBackgroundInert = useCallback((on: boolean) => {
    if (!on) {
      for (const el of inertOn.current) el.inert = false
      inertOn.current = []
      if (typeof document !== 'undefined') document.body.style.overflow = ''
      return
    }
    const root = rootRef.current
    if (!root || inertOn.current.length) return
    const targets: HTMLElement[] = []
    for (const el of Array.from(root.children)) {
      if (el instanceof HTMLElement && el !== sheetRef.current && el.dataset.inertKeep !== '1') {
        targets.push(el)
      }
    }
    for (let node: HTMLElement | null = root; node && node !== document.body; ) {
      const parent: HTMLElement | null = node.parentElement
      if (!parent) break
      for (const sib of Array.from(parent.children)) {
        if (
          sib !== node &&
          sib instanceof HTMLElement &&
          !/^(SCRIPT|STYLE|LINK)$/.test(sib.tagName)
        ) {
          targets.push(sib)
        }
      }
      node = parent
    }
    for (const el of targets) {
      if (el.inert) continue
      el.inert = true
      inertOn.current.push(el)
    }
    document.body.style.overflow = 'hidden'
  }, [])

  // ── 하루 열기 · 시트 ──────────────────────────────────────────────
  const openDay = useCallback(
    (iso: string, trigger?: HTMLElement | null) => {
      const day = idx.byIso.get(iso)
      if (!day) return
      if (!iso.startsWith(ym)) {
        const m = months[iso.slice(0, 7)]
        if (m) {
          wantedYm.current = m.ym
          setYm(m.ym)
          setGroup(null)
          setStatus(null)
        }
      }
      setSel(iso)
      setTapped(true)
      trackFunnel('calendar.day_open')
      if (isDesktop()) return
      // 시트 밖에서 연 버튼만 기억한다 — 시트 안 버튼은 다른 날로 옮겨 가면 사라진다.
      if (trigger && !sheetRef.current?.contains(trigger)) {
        lastTrigger.current = trigger
        openedIso.current = iso
      }
      window.clearTimeout(sheetTimer.current)
      setSheetIso(iso)
      window.requestAnimationFrame(() => setSheetOn(true))
    },
    [idx, months, ym]
  )

  const closeSheet = useCallback(() => {
    if (!sheetIso) return
    setSheetOn(false)
    setBackgroundInert(false)
    window.clearTimeout(sheetTimer.current)
    sheetTimer.current = window.setTimeout(() => setSheetIso(null), SHEET_MS)
    // 연 버튼으로 — 시트 안에서 다른 날로 옮겨 갔으면 그날의 격자 칸으로(없으면 달 제목).
    const t = lastTrigger.current
    const same = openedIso.current === sheetIso
    const target =
      (same && t && document.body.contains(t) ? t : null) ??
      rootRef.current?.querySelector<HTMLElement>(`[data-iso="${sheetIso}"]`) ??
      (t && document.body.contains(t) ? t : null) ??
      rootRef.current?.querySelector<HTMLElement>('#fc-mtitle')
    target?.focus({ preventScroll: true })
  }, [sheetIso, setBackgroundInert])

  // 시트가 열리면(또는 다른 날로 바뀌면) 맨 위로 · 닫기 버튼에 포커스 · 뒤 화면 inert.
  useEffect(() => {
    if (!sheetIso || !sheetOn) return
    const sh = sheetRef.current
    if (!sh) return
    setBackgroundInert(true)
    sh.scrollTop = 0
    sh.querySelector<HTMLElement>('[data-close]')?.focus({ preventScroll: true })
  }, [sheetIso, sheetOn, setBackgroundInert])

  // 언마운트 · 데스크톱 전환 때 잠금을 푼다.
  useEffect(() => {
    if (!sheetIso) setBackgroundInert(false)
  }, [sheetIso, setBackgroundInert])
  useEffect(() => () => setBackgroundInert(false), [setBackgroundInert])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!sheetIso) return
      if (e.key === 'Escape') {
        closeSheet()
        return
      }
      // Tab 은 시트 안에서 돈다(뒤 화면이 inert 를 모르는 브라우저 · 테스트 환경에서도).
      if (e.key === 'Tab') {
        const sh = sheetRef.current
        if (!sh) return
        const items = Array.from(sh.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(isReachable)
        if (!items.length) return
        const first = items[0]
        const last = items[items.length - 1]
        const active = document.activeElement as HTMLElement | null
        if (!active || !sh.contains(active)) {
          e.preventDefault()
          first.focus()
        } else if (e.shiftKey && active === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && active === last) {
          e.preventDefault()
          first.focus()
        }
        return
      }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        const n = addDays(sheetIso, e.key === 'ArrowLeft' ? -1 : 1)
        if (idx.byIso.has(n)) {
          e.preventDefault()
          openDay(n)
        }
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [closeSheet, idx, openDay, sheetIso])

  // 화면 폭이 바뀌면(회전 · 창 크기) 열린 시트는 닫는다 — 데스크톱은 패널이 그 날을 보여 준다.
  useEffect(() => {
    const mq = window.matchMedia?.(DESKTOP_QUERY)
    if (!mq) return
    const onChange = () => {
      if (mq.matches) {
        setSheetOn(false)
        setSheetIso(null)
      }
    }
    mq.addEventListener?.('change', onChange)
    return () => mq.removeEventListener?.('change', onChange)
  }, [])

  useEffect(
    () => () => {
      window.clearTimeout(sheetTimer.current)
      window.clearTimeout(toastTimer.current)
    },
    []
  )

  // ── 캘린더에 넣기 · 묻기 ──────────────────────────────────────────
  const onAddGoogle = useCallback(() => trackFunnel('calendar.add_to_calendar'), [])
  const onAddIcs = useCallback(
    (d: PlainDay) => {
      downloadIcs(buildIcs([noteOf(d)], todayIso), `destinypal-${d.iso}.ics`)
      trackFunnel('calendar.add_to_calendar')
      showToast(ui('icsSaved', L))
    },
    [L, showToast, todayIso]
  )
  const onAddMonth = useCallback(
    (isos: string[]) => {
      const days = isos.map((iso) => idx.byIso.get(iso)).filter((d): d is PlainDay => !!d)
      if (!days.length) return
      downloadIcs(buildIcs(days.map(noteOf), todayIso), `destinypal-good-days-${ym}.ics`)
      trackFunnel('calendar.add_to_calendar')
      showToast(say.monthSaved(days.length, L))
    },
    [L, idx, showToast, todayIso, ym]
  )
  const onAsk = useCallback(() => trackFunnel('calendar.counselor_day'), [])

  if (!month) return null

  const loadingNext = status?.kind === 'loading'
  const statusText =
    status?.kind === 'loading'
      ? ui('loadingMonth', L)
      : status?.kind === 'failed'
        ? ui('monthFailed', L)
        : status?.kind === 'range'
          ? ui('outOfRange', L)
          : null
  const today = idx.byIso.get(todayIso)
  const selDay = (sel && idx.byIso.get(sel)) || today || month.days[0]
  const selMonth = months[selDay.iso.slice(0, 7)] ?? month
  const sheetDay = sheetIso ? idx.byIso.get(sheetIso) : undefined
  const sheetMonth = sheetDay ? (months[sheetDay.iso.slice(0, 7)] ?? month) : undefined
  const [whoHead, ...whoRest] = model.who.split(' · ')

  const readProps = {
    locale: L,
    todayIso,
    zone: model.zone,
    timeUnknown: model.timeUnknown,
    balanceStable: model.balanceStable,
    idx,
    onOpen: openDay,
    askCaption,
    onAsk,
    onAddGoogle,
    onAddIcs,
  }

  return (
    <div className={styles.root} ref={rootRef}>
      <IconSprite />
      <header className={styles.top}>
        <div className={styles.brand}>
          <span className={styles.logo} aria-hidden="true">
            <svg className={styles.ic}>
              <use href="#fc-logo" />
            </svg>
          </span>
          <span className={styles.bt}>
            <b>DestinyPal</b>
            <span>{ui('brandSub', L)}</span>
          </span>
        </div>
        {model.who && (
          <p className={styles.who}>
            <span className={styles.vh}>{ui('whoLabel', L)}: </span>
            <b>{whoHead}</b>
            {whoRest.join(' · ')}
          </p>
        )}
      </header>

      <main className={styles.layout}>
        <div className={styles.colMain}>
          <MonthGrid
            month={month}
            locale={L}
            todayIso={todayIso}
            zone={model.zone}
            selected={sel}
            selectedQuiet={!tapped}
            group={group}
            loading={loadingNext}
            status={statusText}
            canPrev={addMonths(ym, -1) >= model.minYm}
            canNext={addMonths(ym, 1) <= model.maxYm}
            onPrev={() => stepMonth(-1)}
            onNext={() => stepMonth(1)}
            onNextIntent={() => prefetch(addMonths(ym, 1))}
            onToday={() => goMonth(todayYm, todayIso)}
            onOpen={openDay}
          />

          {/* 출생시각 미상 — 페이지에 차분한 메모 하나(시트마다 상자를 달지 않는다). */}
          {model.timeUnknown && (
            <div className={styles.note}>
              <b>{ui('tuNoteTitle', L)}</b> {ui('tuNoteText', L)}
              {!model.balanceStable && <> {ui('tuNoteUnstable', L)}</>}{' '}
              <a className={styles.addtime} href={ADD_BIRTH_TIME_HREF}>
                {ui('addBirthTime', L)}
              </a>
            </div>
          )}

          {today && ym === todayYm && (
            <div className={styles.todayWrap}>
              <TodayCard
                day={today}
                month={month}
                locale={L}
                todayIso={todayIso}
                idx={idx}
                onOpen={openDay}
              />
            </div>
          )}

          <div className={styles.bestReport}>
            <BestDays
              month={month}
              locale={L}
              todayIso={todayIso}
              group={group}
              onGroup={setGroup}
              onOpen={openDay}
            />
            <MonthReport
              month={month}
              locale={L}
              todayIso={todayIso}
              onOpen={openDay}
              onAddMonth={onAddMonth}
            />
          </div>
        </div>

        <aside className={`${styles.card} ${styles.panel}`} aria-label={ui('dayOpenTitle', L)}>
          <DayRead
            key={`panel-${selDay.iso}`}
            {...readProps}
            day={selDay}
            month={selMonth}
            where="panel"
            askHref={counselorCtaHref(info, selDay.ask, L, 'prefill')}
          />
        </aside>
      </main>

      <footer className={styles.foot}>
        <p>{ui('howItWorks', L)}</p>
        <p>
          {say.zoneFooter(model.zone, L)}
          {zoneNote && <> {ui('zoneDiffers', L)}</>}
        </p>
        {model.sample ? (
          <p>
            {ui('sampleNote', L)} <a href="/calendar">{ui('seeMine', L)}</a>
          </p>
        ) : (
          <p>
            <a href="/destiny">{ui('biggerPicture', L)}</a>
          </p>
        )}
      </footer>

      <div
        className={`${styles.scrim} ${sheetOn ? styles.scrimOn : ''}`}
        onClick={closeSheet}
        aria-hidden="true"
        data-inert-keep="1"
      />
      <aside
        ref={sheetRef}
        className={`${styles.sheet} ${sheetOn ? styles.sheetOn : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={
          sheetDay
            ? `${ui('dayOpenTitle', L)}: ${longDate(sheetDay.iso, L)}`
            : ui('dayOpenTitle', L)
        }
        hidden={!sheetDay}
      >
        <div className={styles.grab} aria-hidden="true" />
        {sheetDay && sheetMonth && (
          <DayRead
            key={`sheet-${sheetDay.iso}`}
            {...readProps}
            day={sheetDay}
            month={sheetMonth}
            where="sheet"
            onClose={closeSheet}
            askHref={counselorCtaHref(info, sheetDay.ask, L, 'prefill')}
          />
        )}
      </aside>

      <div
        className={`${styles.toast} ${toast ? styles.toastOn : ''}`}
        role="status"
        aria-live="polite"
        data-inert-keep="1"
      >
        {toast}
      </div>
    </div>
  )
}

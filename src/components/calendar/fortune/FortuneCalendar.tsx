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
 * 넓은 화면(≥960px): 왼쪽 고정 패널이 고른 날을 보여 주고 오늘 카드는 숨는다(CSS 가 둘 중 하나만
 * 보인다 — 서버 렌더와 첫 하이드레이션이 같은 마크업을 내도록 화면 폭은 누를 때만 읽는다).
 *
 * 압축 달력(K1r2r3): 머리(내 차트/예시 줄 · 한 줄 소개) → 오늘 카드(버튼 하나) → 달 카드(열쇠
 * 줄 한 줄 · 격자) → 고른 날의 카드(휴대폰만, 그날의 종류를 아는 달만: 큰 그림 · 이름 · 시간 · 이유) → 달 줄(내 달력만: 이달 공유 · 남은 좋은 날 넣기) → 꼬리 접힘 'How this calendar
 * works' + 2027 링크. 표시는 엔진 종류(PlainDay.k)에서만. 사이트 머리 · 꼬리와 글꼴 · 색은 이 화면을
 * 감싸는 SitePage(components/site)가 준다.
 *
 * 개인정보: 퍼널 이벤트는 이름만 보낸다(출생 정보 · 날짜 없음). 캘린더 파일에도 출생 정보는 없다.
 * 다른 달 fetch 에는 서버가 정한 fetchParams(검사를 통과한 override 의 계산 필드만)만 싣는다 —
 * 주소창의 name · place · utm 같은 값은 보내지 않는다.
 *
 * 오늘: 서버가 하루를 세는 존(model.timeZone)으로 정한 todayIso 로 시작하고, 탭이 다시 보이거나
 * 1분마다 그 존의 날짜를 다시 본다(자정을 넘겨 열어 둔 탭이 어제를 '오늘'로 보여 주지 않게). 앞으로만
 * 간다 — 기기 시계가 늦어도 서버가 정한 오늘보다 뒤로 가지 않는다.
 *
 * 하루 기준(date basis, 오너 옵션 D): 하루를 세는 존은 기본 지금 있는 곳이다. 서버는 dp_tz 쿠키(없으면
 * IP 존 헤더)로 정하고, 이 화면은 처음 뜰 때 기기 Intl 존을 dp_tz 에 적어 둔다 — 서버가 쓴 값과
 * 다르면 한 번 새로 받는다(세션마다 기기 존 하나당 한 번). 'Change' 는 시계 고르기(ClockChoice)를 열고,
 * 고른 값은 dp_basis 쿠키에 남는다. 다른 달 fetch 는 `vtz` 로 같은 존을 싣는다. 출생 차트는 늘 태어난 곳.
 */
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'
import { useSession } from 'next-auth/react'
import type {
  PlainCalendarModel,
  PlainDay,
  PlainMonth,
} from '@/lib/calendar-engine/plain/plainTypes'
import {
  addDays,
  addMonths,
  longDate,
  say,
  ui,
  zoneLabel,
} from '@/lib/calendar-engine/plain/plainWords'
import { buildIcs, type CalendarNote } from '@/lib/calendar-engine/plain/ics'
import {
  dayShareBody,
  dayShareText,
  monthShareBody,
  monthShareText,
} from '@/lib/calendar-engine/plain/shareCalendar'
import { counselorCtaHref } from '@/components/report/CounselorCTA'
import type { StoredBirthInfo } from '@/app/(main)/birthInfoStorage'
import { CREDIT_COSTS } from '@/lib/config/creditCosts'
import { firstQuestionsFreeLine } from '@/lib/funnel/counselorSuggestions'
import { trackFunnel } from '@/lib/metrics/trackFunnel'
import { currentViewKey, trackFunnelOnce } from '@/lib/metrics/funnelOnce'
import {
  DAY_BASIS_COOKIE,
  VIEWER_TZ_COOKIE,
  deviceTimeZone,
  readBrowserCookie,
  writeBrowserCookie,
  type DayBasis,
} from '@/lib/datetime/dayBasisShared'
import { MAKE_MINE_HREF, makeMineLabel } from '@/app/calendar/preview/makeMine'
import { Button, IconButton } from '@/components/site/Button'
import { CloseMark } from '@/components/site/icons'
import { NextCard, useNextCard } from '@/components/site/NextCard'
import { Icon, IconSprite } from './icons'
import { markInk } from './markInk'
import { Fold } from './Fold'
import { Press } from './Press'
import { MonthGrid } from './MonthGrid'
import { PurposeRow } from './PurposeRow'
import { TodayCard } from './TodayCard'
import { YourSigns } from './YourSigns'
import { DayRead } from './DayRead'
import { picturedActs } from './DayFace'
import { EditBirthLink } from './EditBirthLink'
import { ClockChoice } from './ClockChoice'
import { dayInHistory, dropDayFromHistory, putDayInHistory } from './dayInHistory'
import { DAY_SHARE_API, MONTH_SHARE_API, createShareUrl, handOff } from './shareLink'
import {
  cx,
  goodsLeft,
  indexMonths,
  monthAhead,
  monthPlan,
  shouldIdlePrefetch,
  whoParts,
  wholeTimes,
  type PurposePick,
} from './calendarView'
import styles from './FortuneCalendar.module.css'

// 출생 정보 창은 누를 때만 받는다 — 달력 첫 그림의 자바스크립트는 그대로.
const EditBirth = dynamic(() => import('./EditBirth'), { ssr: false })

const DESKTOP_QUERY = '(min-width: 960px)'
const SHEET_MS = 260
const TOAST_MS = 2600
const LINK_TOAST_MS = 20_000
/** 한가할 때 다음 달 미리 받기 — requestIdleCallback 최대 대기 / 없을 때의 지연. */
const IDLE_TIMEOUT_MS = 5000
const IDLE_FALLBACK_MS = 3000
/** 하루를 세는 존의 날짜를 다시 보는 주기. */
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
  const device = deviceTimeZone()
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
  // 닫힌 details 안은 그 details 의 summary 만 — 바깥 접힘('More about this day')이 닫혀 있으면 그 안의
  // 접힘 summary 도 닿지 않는다(겹친 접힘).
  for (
    let d: HTMLDetailsElement | null = el.parentElement?.closest('details') ?? null;
    d;
    d = d.parentElement?.closest('details') ?? null
  ) {
    if (d.open) continue
    if (!(el.tagName === 'SUMMARY' && el.parentElement === d)) return false
  }
  return true
}

/** 상자 안 Tab 순서 — 잠긴 입력 · 고른 것이 있는 라디오 묶음의 다른 라디오는 뺀다(Tab 이 안 간다). */
function tabbables(box: HTMLElement): HTMLElement[] {
  return Array.from(box.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => {
    if (!isReachable(el)) return false
    if (el instanceof HTMLInputElement) {
      if (el.disabled) return false
      if (el.type === 'radio' && !el.checked && el.name) {
        const group = Array.from(
          box.querySelectorAll<HTMLInputElement>('input[type="radio"]')
        ).filter((r) => r.name === el.name)
        if (group.some((r) => r.checked)) return false
      }
    }
    return true
  })
}

/** Tab 을 상자 안에서 돌린다(뒤 화면이 inert 를 모르는 브라우저 · 테스트 환경에서도). */
function trapTab(box: HTMLElement | null, e: KeyboardEvent): void {
  if (!box) return
  const items = tabbables(box)
  if (!items.length) return
  const first = items[0]
  const last = items[items.length - 1]
  const active = document.activeElement as HTMLElement | null
  if (!active || !box.contains(active)) {
    e.preventDefault()
    first.focus()
  } else if (e.shiftKey && active === first) {
    e.preventDefault()
    last.focus()
  } else if (!e.shiftKey && active === last) {
    e.preventDefault()
    first.focus()
  }
}

/** 기기 존 고쳐 받기를 한 세션에 한 번만 — 서버가 그 존을 받아 주지 않아도 되풀이하지 않게. */
const TZ_REFRESH_GUARD = 'dp_tz_refreshed'
/** 장소가 없는 존 이름 — 서버(strictIanaZone)가 받지 않는다. */
const NO_PLACE_ZONE = /^(UTC|GMT|UCT|Zulu|Universal|Greenwich|Etc\/)/
/**
 * 시계를 바꾸면 page 의 key(model.timeZone)로 달력이 새로 뜬다 — 보던 날과 시트가 열려 있었는지를
 * 잠깐 적어 두고, 존이 바뀐 새 화면에서 그날을 다시 연다(리뷰 P11). 같은 존으로 다시 뜨면(새로 고침)
 * 쓰지 않고, 오래된 기록도 쓰지 않는다.
 */
const KEEP_DAY_KEY = 'dp_cal_keep_day'
const KEEP_DAY_MS = 60_000

interface KeptDay {
  iso: string
  open: boolean
  from: string
  at: number
}

function keepDay(day: KeptDay): void {
  try {
    window.sessionStorage.setItem(KEEP_DAY_KEY, JSON.stringify(day))
  } catch {
    // 저장소가 막혀 있으면 새 화면은 달에서 시작한다(예전 그대로).
  }
}

/** 적어 둔 날을 한 번만 꺼낸다 — 다른 존에서 막 바꾼 것일 때만. */
function takeKeptDay(timeZone: string, now: number = Date.now()): KeptDay | null {
  let raw: string | null = null
  try {
    raw = window.sessionStorage.getItem(KEEP_DAY_KEY)
    if (raw) window.sessionStorage.removeItem(KEEP_DAY_KEY)
  } catch {
    return null
  }
  if (!raw) return null
  try {
    const v = JSON.parse(raw) as Partial<KeptDay>
    if (typeof v.iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v.iso)) return null
    if (typeof v.from !== 'string' || v.from === timeZone) return null
    if (typeof v.at !== 'number' || Math.abs(now - v.at) > KEEP_DAY_MS) return null
    return { iso: v.iso, open: v.open === true, from: v.from, at: v.at }
  } catch {
    return null
  }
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
  /**
   * 무료 2027 미리보기 링크(성장 계획 #2) — 서버 페이지가 판매 플래그(isYearReportEnabled)를 읽어
   * 켜졌을 때만 '/2027' 을 넘긴다. 없으면 달력 아래 · 하루 시트의 "When does your 2027 start?" 를 그리지 않는다.
   */
  yearHref?: string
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
  yearHref,
}: FortuneCalendarProps) {
  const L = model.locale
  const dayBasis = model.dayBasis
  const router = useRouter()
  const [todayIso, setTodayIso] = useState(model.todayIso)
  const todayYm = todayIso.slice(0, 7)
  const [zoneNote, setZoneNote] = useState(false)
  // 첫 방문에는 서버가 기기 존을 모른다 — 브라우저가 같은 시계라고 확인하면 '내가 있는 곳'으로 말한다.
  const [onThisClock, setOnThisClock] = useState(false)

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
  const [sheetIso, setSheetIso] = useState<string | null>(null)
  const [sheetOn, setSheetOn] = useState(false)
  /** What the last opened day was picked for ('A first date'). null: it was opened from the calendar. */
  const [pick, setPick] = useState<PurposePick | null>(null)
  /** 아래 알림 — link 가 있으면 링크와 'Copy link' 버튼(공유 · 복사가 막혔을 때, 새로 누르면 복사된다). */
  const [toast, setToast] = useState<{ msg: string; link?: string } | null>(null)
  const [status, setStatus] = useState<MonthStatus>(null)

  const idx = useMemo(() => indexMonths(months), [months])
  const inflight = useRef(new Map<string, Promise<PlainMonth | null>>())
  /** 지금 보려는 달 — 늦게 온 응답이 그사이 바뀐 화면을 덮지 않게(review F2) · 연타는 이 달에서 센다. */
  const wantedYm = useRef(ym)
  const lastTrigger = useRef<HTMLElement | null>(null)
  /** 시트를 연 날 — 시트 안에서 다른 날로 옮겨 가면 닫을 때 그날 칸으로 돌아간다(review M1). */
  const openedIso = useRef<string | null>(null)
  /** The window was opened from the purpose list, which stands below the chosen day. */
  const fromList = useRef(false)
  const rootRef = useRef<HTMLDivElement | null>(null)
  const sheetRef = useRef<HTMLElement | null>(null)
  const panelRef = useRef<HTMLElement | null>(null)
  const sheetTimer = useRef<number | undefined>(undefined)
  const toastTimer = useRef<number | undefined>(undefined)
  // 시계 고르기 — 열림 · 고른 뒤 새로 받는 중 · 연 버튼(닫으면 그리로 포커스).
  const [clockOpen, setClockOpen] = useState(false)
  const [clockApplying, setClockApplying] = useState(false)
  const [refreshing, startRefresh] = useTransition()
  const clockRef = useRef<HTMLDivElement | null>(null)
  const clockTrigger = useRef<HTMLElement | null>(null)
  const tzChecked = useRef(false)
  /** 출생 정보 창 — 'change' = 고치기, 'time' = 태어난 시각 넣기. */
  const [editBirth, setEditBirth] = useState<'change' | 'time' | null>(null)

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
  // 하루를 세는 존이 기기 존이면(기본) 안내는 뜨지 않는다 — 태어난 곳을 골랐거나 서버가 기기 존을
  // 아직 모를 때만.
  useEffect(() => {
    const tz = model.timeZone
    if (!tz) return
    const tick = () => {
      const iso = zoneTodayIso(tz)
      if (iso) setTodayIso((prev) => (iso > prev ? iso : prev))
    }
    const differs = deviceZoneDiffers(tz)
    setZoneNote(differs)
    setOnThisClock(!differs && !!deviceTimeZone())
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

  const showToast = useCallback((msg: string, link?: string) => {
    setToast(link ? { msg, link } : { msg })
    window.clearTimeout(toastTimer.current)
    // 링크 알림은 버튼을 누를 시간을 넉넉히(닫기 버튼도 있다).
    toastTimer.current = window.setTimeout(() => setToast(null), link ? LINK_TOAST_MS : TOAST_MS)
  }, [])
  const closeToast = useCallback(() => {
    window.clearTimeout(toastTimer.current)
    setToast(null)
  }, [])

  // ── 달 받기 ───────────────────────────────────────────────────────
  const fetchMonth = useCallback(
    (target: string): Promise<PlainMonth | null> => {
      const known = inflight.current.get(target)
      if (known) return known
      // 서버가 정한 계산 필드만 — 주소창 쿼리(name · place · utm …)는 싣지 않는다(review F3).
      const qs = new URLSearchParams(fetchParams ?? {})
      qs.set('ym', target)
      // 이 화면이 센 존 그대로 — 다른 달도 같은 시계로(쿠키가 그사이 바뀌어도 화면 안에서는 한 기준).
      if (model.timeZone) qs.set('vtz', model.timeZone)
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
    [fetchParams, model.timeZone]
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
      // 다른 달로 넘기려는 순간(받기 전) — 이름만. 예시 달은 세지 않는다.
      if (target !== (wantedYm.current || ym) && !model.sample) trackFunnel('calendar.month_switch')
      wantedYm.current = target
      const show = (m: PlainMonth) => {
        wantedYm.current = m.ym
        setYm(m.ym)
        setSel(selectIso ?? firstSelection(m, todayIso))
        setTapped(false)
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
    [fetchMonth, model.maxYm, model.minYm, model.sample, months, todayIso, ym]
  )
  /** 이전 · 다음 — 읽는 중인 달이 있으면 그 달에서 센다(연타가 사라지지 않게 — review L1). */
  const stepMonth = useCallback(
    (n: number) => goMonth(addMonths(wantedYm.current || ym, n)),
    [goMonth, ym]
  )

  // ── 시트 뒤 화면: inert + 스크롤 잠금(review H3 · F9) ────────────────
  // 달력 안의 머리 · 본문 · 꼬리와, 달력 바깥(사이트 머리 · 건너뛰기 링크 …)의 형제들을 inert 로.
  // 시트 · 스크림(닫기 탭) · 토스트는 남긴다. 원래 inert 였던 것은 건드리지 않고, 건 것만 푼다.
  // 스크롤을 잠그는 건 실제로 스크롤하는 <html>. <body> 는 height: 100%(globals.css)라 그것을 잠그면 문서가
  // 한 화면으로 줄어 닫을 때 페이지가 맨 위로 튄다(yearReport/DaySheet 와 같은 까닭).
  const inertOn = useRef<HTMLElement[]>([])
  const setBackgroundInert = useCallback((on: boolean) => {
    if (!on) {
      for (const el of inertOn.current) el.inert = false
      inertOn.current = []
      if (typeof document !== 'undefined') document.documentElement.style.overflow = ''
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
          !/^(SCRIPT|STYLE|LINK)$/.test(sib.tagName) &&
          // 출생 정보 창은 body 끝에 걸린다 — 창까지 잠그면 아무것도 누를 수 없다.
          sib.getAttribute('aria-modal') !== 'true'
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
    document.documentElement.style.overflow = 'hidden'
  }, [])

  // ── 하루 열기 · 시트 ──────────────────────────────────────────────
  const openDay = useCallback(
    (iso: string, trigger?: HTMLElement | null, pick?: PurposePick) => {
      const day = idx.byIso.get(iso)
      if (!day) return
      // Walking on to the next day and back (no trigger) keeps what the window was opened for.
      if (pick || trigger) {
        setPick(pick ?? null)
        fromList.current = !!pick
      }
      // Another month or day above the list would push it away under the visitor's finger, so on a phone
      // the page behind a window opened from the list stays as it is.
      if (!fromList.current || isDesktop()) {
        const m = iso.startsWith(ym) ? null : months[iso.slice(0, 7)]
        if (m) {
          wantedYm.current = m.ym
          setYm(m.ym)
          setStatus(null)
        }
        setSel(iso)
        setTapped(true)
      }
      trackFunnel('calendar.day_open')
      if (isDesktop()) return
      // 시트 밖에서 연 버튼만 기억한다 — 시트 안 버튼은 다른 날로 옮겨 가면 사라진다.
      if (trigger && !sheetRef.current?.contains(trigger)) {
        lastTrigger.current = trigger
        openedIso.current = iso
      }
      window.clearTimeout(sheetTimer.current)
      putDayInHistory(iso)
      setSheetIso(iso)
      window.requestAnimationFrame(() => setSheetOn(true))
    },
    [idx, months, ym]
  )

  /** The window goes, the history entry stays as it is: for the back button, which has taken it already. */
  const hideSheet = useCallback(() => {
    if (!sheetIso) return
    setSheetOn(false)
    setBackgroundInert(false)
    window.clearTimeout(sheetTimer.current)
    sheetTimer.current = window.setTimeout(() => setSheetIso(null), SHEET_MS)
    // 연 버튼으로 — 시트 안에서 다른 날로 옮겨 갔으면 그날의 격자 칸으로(없으면 달 제목).
    const t = lastTrigger.current
    const same = openedIso.current === sheetIso || fromList.current
    const target =
      (same && t && document.body.contains(t) ? t : null) ??
      rootRef.current?.querySelector<HTMLElement>(`[data-iso="${sheetIso}"]`) ??
      (t && document.body.contains(t) ? t : null) ??
      rootRef.current?.querySelector<HTMLElement>('#fc-mtitle')
    target?.focus({ preventScroll: true })
  }, [sheetIso, setBackgroundInert])
  const closeSheet = useCallback(() => {
    if (!sheetIso) return
    hideSheet()
    dropDayFromHistory()
  }, [hideSheet, sheetIso])

  // The phone's back button closes the open day; forward opens it again.
  useEffect(() => {
    const onPop = () => {
      const iso = dayInHistory()
      if (!iso) {
        if (sheetOn) hideSheet()
      } else if (!sheetOn) openDay(iso)
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [hideSheet, openDay, sheetOn])

  // 시트가 열리면(또는 다른 날로 바뀌면) 맨 위로 · 닫기 버튼에 포커스 · 뒤 화면 inert.
  useEffect(() => {
    if (!sheetIso || !sheetOn) return
    const sh = sheetRef.current
    if (!sh) return
    setBackgroundInert(true)
    sh.scrollTop = 0
    sh.querySelector<HTMLElement>('[data-close]')?.focus({ preventScroll: true })
  }, [sheetIso, sheetOn, setBackgroundInert])

  // 데스크톱 패널(자기 스크롤)도 다른 날을 고르면 맨 위로 — 예전 스크롤 자리에 남으면 날짜 · 표시 ·
  // 한 줄 · 근거 카드가 위로 숨어 첫 화면이 빈다(리뷰 P2).
  useEffect(() => {
    const p = panelRef.current
    if (p) p.scrollTop = 0
  }, [sel, ym])

  // 언마운트 · 데스크톱 전환 때 잠금을 푼다.
  useEffect(() => {
    if (!sheetIso) setBackgroundInert(false)
  }, [sheetIso, setBackgroundInert])
  useEffect(() => () => setBackgroundInert(false), [setBackgroundInert])

  // ── 시계 고르기 ────────────────────────────────────────────────────
  const openClock = useCallback((trigger: HTMLElement) => {
    clockTrigger.current = trigger
    setClockApplying(false)
    setClockOpen(true)
  }, [])
  const closeClock = useCallback(() => {
    setClockOpen(false)
    // 연 버튼이 꼬리(뒤 화면)에 있으면 inert 를 먼저 풀어야 포커스가 간다. 시트가 열려 있으면 그대로.
    if (!sheetIso) setBackgroundInert(false)
    const t = clockTrigger.current
    if (t && document.body.contains(t)) t.focus({ preventScroll: true })
  }, [sheetIso, setBackgroundInert])
  // ── 출생 정보 창 — 시트에서 열면 시트를 먼저 닫는다. 닫을 때는 inert 를 먼저 풀어야 연 자리로
  // 포커스가 돌아간다(포커스는 창의 useFocusTrap 이 되돌린다).
  const openBirthTime = useCallback(() => {
    closeSheet()
    setEditBirth('time')
  }, [closeSheet])
  const closeEditBirth = useCallback(() => {
    setBackgroundInert(false)
    setEditBirth(null)
  }, [setBackgroundInert])
  // 열려 있는 동안 뒤 화면 inert(시트가 열려 있으면 이미 inert — 시트가 닫혀 있을 때만 푼다).
  useEffect(() => {
    if (clockOpen || editBirth) setBackgroundInert(true)
    else if (!sheetIso) setBackgroundInert(false)
  }, [clockOpen, editBirth, sheetIso, setBackgroundInert])
  // 고른 뒤 새로 받기가 끝나면 닫는다(존이 바뀌면 page 의 key 로 화면이 새로 뜬다).
  useEffect(() => {
    if (clockApplying && !refreshing) {
      setClockApplying(false)
      setClockOpen(false)
    }
  }, [clockApplying, refreshing])

  const applyClock = useCallback(
    (choice: DayBasis) => {
      if (choice === dayBasis.basis) {
        closeClock()
        return
      }
      let saved: boolean
      if (choice === 'here') {
        const device = deviceTimeZone()
        if (device) writeBrowserCookie(VIEWER_TZ_COOKIE, device)
        saved = writeBrowserCookie(DAY_BASIS_COOKIE, 'here')
      } else {
        saved = writeBrowserCookie(DAY_BASIS_COOKIE, 'birth')
      }
      if (!saved) {
        closeClock()
        showToast(ui('clockFailed', L))
        return
      }
      // 보던 날을 적어 둔다 — 존이 바뀌어 달력이 새로 뜨면 그날(열린 시트까지)로 돌아온다.
      const keep = sheetIso ?? (tapped ? sel : null)
      if (keep) keepDay({ iso: keep, open: !!sheetIso, from: model.timeZone, at: Date.now() })
      setClockApplying(true)
      startRefresh(() => router.refresh())
    },
    [L, closeClock, dayBasis.basis, model.timeZone, router, sel, sheetIso, showToast, tapped]
  )

  // 시계를 바꾼 뒤 새로 뜬 달력 — 보던 날을 다시 고르고, 시트가 열려 있었으면 다시 연다.
  const keptChecked = useRef(false)
  useEffect(() => {
    if (keptChecked.current) return
    keptChecked.current = true
    // Back from the counselor or another page: the day that was open stands in the history.
    const back = dayInHistory()
    const kept = takeKeptDay(model.timeZone) ?? (back ? { iso: back, open: true } : null)
    if (!kept || !idx.byIso.has(kept.iso)) return
    const keptYm = kept.iso.slice(0, 7)
    if (keptYm !== ym && months[keptYm]) {
      wantedYm.current = keptYm
      setYm(keptYm)
    }
    setSel(kept.iso)
    setTapped(true)
    if (!kept.open || isDesktop()) return
    putDayInHistory(kept.iso)
    setSheetIso(kept.iso)
    window.requestAnimationFrame(() => setSheetOn(true))
  }, [idx, model.timeZone, months, ym])

  // 처음 뜰 때 기기 존을 dp_tz 에 적고, 서버가 쓴 '지금 있는 곳'과 다르면 한 번 새로 받는다.
  useEffect(() => {
    if (tzChecked.current) return
    tzChecked.current = true
    const device = deviceTimeZone()
    if (!device) return
    if (readBrowserCookie(VIEWER_TZ_COOKIE) !== device) {
      // 쿠키가 막힌 브라우저 — 새로 받아도 서버는 모른다. 그대로 둔다(태어난 곳 · IP 존).
      if (!writeBrowserCookie(VIEWER_TZ_COOKIE, device)) return
    }
    if (dayBasis.basis === 'birth') return
    if (device === dayBasis.hereZone || device === dayBasis.hereInput) return
    // 옛 이름('Asia/Calcutta')도 같은 곳 — 서버가 정식 이름으로 바꿔 같은 화면이 온다.
    if (dayBasis.hereAliases?.includes(device)) return
    // 'UTC' · 'Etc/*' 는 서버가 받지 않는다(도시가 없다) — 새로 받아도 같은 화면이다.
    if (NO_PLACE_ZONE.test(device)) return
    try {
      const key = `${TZ_REFRESH_GUARD}:${device}`
      if (window.sessionStorage.getItem(key)) return
      window.sessionStorage.setItem(key, '1')
    } catch {
      // 저장소가 막혀 있으면 이 화면 안의 가드(tzChecked)만 — 한 번은 새로 받는다.
    }
    startRefresh(() => router.refresh())
  }, [dayBasis.basis, dayBasis.hereAliases, dayBasis.hereInput, dayBasis.hereZone, router])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // 시계 고르기가 열려 있으면 그 안에서만 — Escape 는 고르기만 닫는다(시트는 그대로).
      if (clockOpen) {
        if (e.key === 'Escape') {
          if (!clockApplying) closeClock()
          return
        }
        if (e.key === 'Tab') trapTab(clockRef.current, e)
        return
      }
      if (!sheetIso) return
      if (e.key === 'Escape') {
        closeSheet()
        return
      }
      // Tab 은 시트 안에서 돈다(뒤 화면이 inert 를 모르는 브라우저 · 테스트 환경에서도).
      if (e.key === 'Tab') {
        trapTab(sheetRef.current, e)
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
  }, [clockApplying, clockOpen, closeClock, closeSheet, idx, openDay, sheetIso])

  // 화면 폭이 바뀌면(회전 · 창 크기) 열린 시트는 닫는다 — 데스크톱은 패널이 그 날을 보여 준다.
  useEffect(() => {
    const mq = window.matchMedia?.(DESKTOP_QUERY)
    if (!mq) return
    const onChange = () => {
      if (mq.matches) {
        setSheetOn(false)
        setSheetIso(null)
        dropDayFromHistory()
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

  // ── 퍼널: 내 달력이 보임(예시 달 제외) — 시계 바꾸기 · 새로 받기로 다시 그려져도 한 화면에 한 번.
  useEffect(() => {
    if (!model.sample) trackFunnelOnce('calendar.shown', currentViewKey())
  }, [model.sample])
  const onWhyOpen = useCallback(() => {
    if (!model.sample) trackFunnel('calendar.why_open')
  }, [model.sample])
  // 2027 미리보기로 건너감(예시 달 제외) — 링크엔 꼬리표가 없어 여기서만 센다.
  const onYearClick = useCallback(() => {
    if (!model.sample) trackFunnel('calendar.year_click')
  }, [model.sample])

  // ── 무료 달력 다음의 한 걸음 — 예시 달(과 생일을 모르는 화면)은 늘 처음 그대로이고 세지도 않는다.
  const {
    card: nextCard,
    watch: watchNext,
    press: pressNext,
  } = useNextCard(!model.sample && counselorBirth ? 'calendar' : null, L, {
    year: yearHref,
    ask: counselorCtaHref(info, '', L, 'prefill'),
  })

  // ── 캘린더에 넣기 · 묻기 ──────────────────────────────────────────
  const onAddGoogle = useCallback(() => trackFunnel('calendar.add_to_calendar'), [])
  const onAddIcs = useCallback(
    (d: PlainDay) => {
      downloadIcs(buildIcs([noteOf(d)], todayIso, L), `destinypal-${d.iso}.ics`)
      trackFunnel('calendar.add_to_calendar')
      showToast(ui('icsSaved', L))
    },
    [L, showToast, todayIso]
  )
  const onAddMonth = useCallback(
    (isos: string[]) => {
      const days = isos.map((iso) => idx.byIso.get(iso)).filter((d): d is PlainDay => !!d)
      if (!days.length) return
      downloadIcs(
        buildIcs(days.map(noteOf), todayIso, L),
        `destinypal-good-days-${days[0].iso.slice(0, 7)}.ics`
      )
      trackFunnel('calendar.add_to_calendar')
      showToast(say.monthSaved(days.length, L))
    },
    [L, idx, showToast, todayIso]
  )
  const onAsk = useCallback(() => trackFunnel('calendar.counselor_day'), [])

  // ── 공유(성장 계획 #5) — 기존 공유 라우트로 /r/{token} 링크. 본문은 PlainMonth 의 표시 · 짧은 글만
  // (shareCalendar.ts), 주소창의 출생 쿼리는 쓰지 않는다. 같은 본문이면 만든 링크를 다시 쓴다(행 하나).
  // 퍼널 calendar.share 는 공유 시트로 보냈거나 링크를 복사했을 때, 만든 링크(토큰) 하나에 이 화면에서 한 번
  // — 같은 링크를 다시 공유해도 또 세지 않는다(닫거나 실패하면 세지 않는다).
  const [sharingKey, setSharingKey] = useState<string | null>(null)
  const shareBusy = useRef(false)
  const shareUrls = useRef(new Map<string, string>())
  const shareCounted = useRef(new Set<string>())
  const countShare = useCallback((url: string) => {
    if (shareCounted.current.has(url)) return
    shareCounted.current.add(url)
    trackFunnel('calendar.share')
  }, [])
  // 링크 알림의 'Copy link' — 새로 누른 탭이라 iOS 에서도 복사가 된다. 그래도 막히면 링크는 화면에 남는다.
  const copyShownLink = useCallback(
    async (url: string) => {
      try {
        if (!navigator.clipboard) return
        await navigator.clipboard.writeText(url)
        countShare(url)
        showToast(ui('shareCopied', L))
      } catch {
        /* 링크 글은 알림에 남아 있어 길게 눌러 복사할 수 있다 */
      }
    },
    [L, countShare, showToast]
  )
  const runShare = useCallback(
    async (key: string, endpoint: string, body: object, text: string) => {
      if (shareBusy.current) return
      shareBusy.current = true
      setSharingKey(key)
      try {
        const cacheKey = `${endpoint} ${JSON.stringify(body)}`
        let url = shareUrls.current.get(cacheKey) ?? null
        if (!url) {
          url = await createShareUrl(endpoint, body)
          if (url) shareUrls.current.set(cacheKey, url)
        }
        if (!url) {
          showToast(ui('shareFailed', L))
          return
        }
        const out = await handOff(url, 'DestinyPal', text)
        if (out === 'shared' || out === 'copied') countShare(url)
        if (out === 'copied') showToast(ui('shareCopied', L))
        // 링크는 있는데 공유 · 복사가 막혔다(iOS Safari 는 링크를 기다린 뒤의 공유 · 복사를 사용자 동작이
        // 끝났다며 거절한다) — 실패라고 하지 않고 링크와 'Copy link' 버튼을 보여 준다.
        else if (out === 'failed') showToast(ui('shareLinkReady', L), url)
      } finally {
        shareBusy.current = false
        setSharingKey(null)
      }
    },
    [L, countShare, showToast]
  )
  const onShareMonth = useCallback(
    (m: PlainMonth) => {
      const body = monthShareBody(m, L)
      void runShare(`month:${m.ym}`, MONTH_SHARE_API, body, monthShareText(m, todayIso, L))
    },
    [L, runShare, todayIso]
  )
  const onShareDay = useCallback(
    (d: PlainDay, pick?: PurposePick) => {
      const body = dayShareBody(d, L)
      const text = pick
        ? say.purposeShare(d.iso, pick.label, pick.word === 'purposeBest', L)
        : dayShareText(d, L)
      void runShare(d.iso, DAY_SHARE_API, body, text)
    },
    [L, runShare]
  )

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
  /** The chosen day has a picture: then it stands right under the month, and the plan of the month below it. */
  const pictured = !!picturedActs(selDay)
  const sheetDay = sheetIso ? idx.byIso.get(sheetIso) : undefined
  const sheetMonth = sheetDay ? (months[sheetDay.iso.slice(0, 7)] ?? month) : undefined
  const who = whoParts(model.who, model.sample)
  const zone = zoneLabel(model.zone, L)
  // The month the line and the two buttons under the month talk about: the next one when this one has no
  // good day left. The days to add are the ones still to come.
  const ahead = monthAhead(month, months[addMonths(month.ym, 1)], todayIso)
  const goods = goodsLeft(ahead, todayIso)
  const sharingMonth = sharingKey === `month:${ahead.ym}`

  const readProps = {
    locale: L,
    todayIso,
    zone: model.zone,
    timeUnknown: model.timeUnknown,
    balanceStable: model.balanceStable,
    lunarYearAnimal: model.lunarYearAnimal,
    idx,
    onOpen: openDay,
    askCaption,
    onAsk,
    onAddGoogle,
    onAddIcs,
    onWhyOpen,
    onAddTime: counselorBirth ? openBirthTime : undefined,
    // 예시 달(모두에게 같은 견본)은 '내' 것이 아니라 공유 버튼을 두지 않는다.
    onShare: model.sample ? undefined : onShareDay,
    sharingIso: sharingKey,
    pick,
  }

  // 나는 누구고 이 달의 좋은 날은 무엇이 같은가 — 예시 달은 남의 생일이라 예시 말을 그대로 쓴다.
  const key = model.sample ? undefined : month.key
  const plan = key && monthPlan(ahead, todayIso, L, ahead !== month)

  return (
    <div className={styles.root} ref={rootRef} style={markInk}>
      <IconSprite />
      <div>
        <div>
          {model.sample ? (
            <p className={styles.who}>
              <b>{ui('sampleTag', L)}</b>
              <a className={styles.mine} href={MAKE_MINE_HREF} data-testid="make-mine">
                {ui('makeYours', L)}
                <Icon id="right" className={styles.arrow} />
              </a>
            </p>
          ) : (
            model.who && (
              <p className={cx(styles.who, styles.own)}>
                <b>{ui('yourChart', L)}</b>
                <span>
                  {who.city
                    ? wholeTimes(say.bornLine(who.city, who.date, who.time, L))
                    : [who.date, who.time].filter(Boolean).join(' · ')}
                </span>
                {model.timeUnknown ? (
                  <EditBirthLink
                    className={cx(styles.mine, styles.change)}
                    label={ui('addTimeLabel', L)}
                    onOpen={readProps.onAddTime}
                  >
                    {ui('addTime', L)}
                  </EditBirthLink>
                ) : (
                  counselorBirth && (
                    <EditBirthLink
                      className={cx(styles.mine, styles.change)}
                      label={ui('changeBirth', L)}
                      onOpen={() => setEditBirth('change')}
                    >
                      {ui('clockChange', L)}
                    </EditBirthLink>
                  )
                )}
              </p>
            )
          )}
          <p className={styles.lede}>
            {key?.who ? (
              <span data-engine-text="">{key.who.text}</span>
            ) : (
              ui(model.timeUnknown ? 'ledeNoTime' : 'lede', L)
            )}
          </p>
        </div>

        <div className={styles.main}>
          {/* 왼쪽 칸 — 휴대폰: 오늘 카드(패널은 숨는다) · 넓은 화면: 하루 패널(오늘 카드는 숨는다). 오늘 카드는
              어느 달을 보든 남겨 둬서, 달을 넘겨도 격자와 넘김 버튼이 위아래로 뛰지 않는다. */}
          <div className={styles.col}>
            {today && (
              <TodayCard
                day={today}
                month={months[todayYm] ?? month}
                locale={L}
                todayIso={todayIso}
                idx={idx}
                lunarYearAnimal={model.lunarYearAnimal}
                onOpen={openDay}
              />
            )}
            <aside
              ref={panelRef}
              className={cx(styles.card, styles.panel)}
              aria-label={ui('dayOpenTitle', L)}
            >
              <DayRead
                key={`panel-${selDay.iso}`}
                {...readProps}
                day={selDay}
                month={selMonth}
                where="panel"
                askHref={counselorCtaHref(info, selDay.ask, L, 'prefill')}
              />
            </aside>
          </div>

          <div className={styles.col}>
            <MonthGrid
              month={month}
              locale={L}
              todayIso={todayIso}
              selected={sel}
              selectedQuiet={!tapped}
              loading={loadingNext}
              status={statusText}
              canPrev={addMonths(ym, -1) >= model.minYm}
              canNext={addMonths(ym, 1) <= model.maxYm}
              onPrev={() => stepMonth(-1)}
              onNext={() => stepMonth(1)}
              onNextIntent={() => prefetch(addMonths(ym, 1))}
              onToday={() => goMonth(todayYm, todayIso)}
              onOpen={openDay}
              under={pictured ? null : plan}
              brief={pictured}
            />

            {/* The chosen day, on a phone. On a laptop the panel beside the month shows it. */}
            {pictured && (
              <section
                className={cx(styles.card, styles.dayCard)}
                aria-label={longDate(selDay.iso, L)}
                data-testid="day-card"
              >
                <DayRead
                  key={`card-${selDay.iso}`}
                  {...readProps}
                  day={selDay}
                  month={selMonth}
                  where="card"
                  askHref={counselorCtaHref(info, selDay.ask, L, 'prefill')}
                />
              </section>
            )}

            {key && (
              <PurposeRow
                month={month}
                next={months[addMonths(ym, 1)]}
                locale={L}
                todayIso={todayIso}
                onOpen={openDay}
                onNext={addMonths(ym, 1) <= model.maxYm ? () => stepMonth(1) : undefined}
              />
            )}

            {/* 달 줄(내 달력만) — 달 공유하기 · 남은 좋은 날을 내 캘린더에(성장 계획 #5). 예시 달은 없다. */}
            {!model.sample && (
              <div className={styles.monthActions}>
                {pictured && plan && (
                  <p className={styles.plan} data-engine-text="">
                    {plan}
                  </p>
                )}
                <div className={styles.maRow}>
                  <Button
                    kind="second"
                    compact
                    data-share="month"
                    busy={sharingMonth}
                    onClick={() => onShareMonth(ahead)}
                  >
                    <Icon id="share" className={styles.mark} />
                    {sharingMonth ? ui('shareMaking', L) : say.shareMonth(ahead.name, L)}
                  </Button>
                  <p className={styles.small}>
                    {say.shareNote(monthShareText(ahead, todayIso, L), L)}
                  </p>
                  {goods.length > 0 && (
                    <Button
                      kind="second"
                      compact
                      data-add="month"
                      onClick={() => onAddMonth(goods.map((d) => d.iso))}
                    >
                      <Icon id="cal" className={styles.mark} />
                      {goods.length <= 2
                        ? say.addDays(
                            goods.map((d) => d.iso),
                            L
                          )
                        : say.addMonth(ahead.name, L)}
                    </Button>
                  )}
                </div>
              </div>
            )}

            {/* 이유가 부르는 'your birth-month Rabbit (work)' 가 무엇인지 한 번 설명한다 — 첫 화면 아래, 조용히. */}
            {key && <YourSigns monthKey={key} locale={L} />}
          </div>
        </div>

        <div className={styles.foot} data-testid="calendar-foot">
          <Fold title={ui('howCalendar', L)}>
            {model.sample && (
              <p>
                {say.sampleBorn(who.date, who.time ?? '', who.city ?? dayBasis.birthCity, L)}{' '}
                <a href={MAKE_MINE_HREF}>{makeMineLabel(L)}</a>
              </p>
            )}
            <p>{ui(model.timeUnknown ? 'howCalendarTextNoTime' : 'howCalendarText', L)}</p>
            {/* 시각이 없다는 말은 달 위(lede)에 있다. 무엇이 빠지는지는 여기서만. */}
            {model.timeUnknown && <p>{ui('tuNoteText', L)}</p>}
            <p>
              {say.zoneLine(
                zone,
                // 'same': the reader's own clock is the one at the birthplace.
                (dayBasis.hereInput || onThisClock) && !dayBasis.canSwitch ? 'same' : dayBasis.role,
                zoneLabel(dayBasis.birthCity, L),
                model.sample,
                L
              )}
              {zoneNote && <> {ui('zoneDiffers', L)}</>}
              {dayBasis.canSwitch && (
                <>
                  {' '}
                  <Press
                    className={styles.footBtn}
                    aria-label={ui('clockChangeLabel', L)}
                    aria-haspopup="dialog"
                    onClick={(e) => openClock(e.currentTarget)}
                  >
                    {ui('clockChange', L)}
                  </Press>
                </>
              )}
            </p>
          </Fold>
          {/* The first card of this place. Below it may stand one about a question: then it is only a link again. */}
          {yearHref && nextCard?.goal !== 'year' && (
            <p ref={nextCard ? undefined : watchNext} className={styles.yearLine}>
              <a
                href={yearHref}
                data-cross="year"
                referrerPolicy="origin"
                onClick={() => {
                  onYearClick()
                  if (!nextCard) pressNext()
                }}
              >
                {ui('yearLink', L)}
              </a>
            </p>
          )}
        </div>
        {nextCard && (
          <NextCard
            card={nextCard}
            watch={watchNext}
            press={pressNext}
            onPress={(goal) =>
              goal === 'year' ? onYearClick() : trackFunnel('calendar.counselor_cta')
            }
            wide
          />
        )}
      </div>

      <div
        className={cx(styles.scrim, sheetOn && styles.scrimOn)}
        onClick={closeSheet}
        aria-hidden="true"
        data-inert-keep="1"
      />
      <aside
        ref={sheetRef}
        className={cx(styles.sheet, sheetOn && styles.sheetOn)}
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

      {dayBasis.canSwitch && (
        <ClockChoice
          open={clockOpen}
          basis={dayBasis}
          locale={L}
          applying={clockApplying}
          boxRef={clockRef}
          onClose={closeClock}
          onApply={applyClock}
        />
      )}

      {editBirth && counselorBirth && (
        <div data-inert-keep="1">
          <EditBirth
            locale={L}
            birth={counselorBirth}
            addTime={editBirth === 'time'}
            signedIn={
              authStatus === 'authenticated'
                ? true
                : authStatus === 'unauthenticated'
                  ? false
                  : undefined
            }
            onClose={closeEditBirth}
          />
        </div>
      )}

      <div
        className={cx(styles.toast, toast && styles.toastOn, toast?.link && styles.toastLink)}
        role="status"
        aria-live="polite"
        data-inert-keep="1"
      >
        {toast?.msg}
        {toast?.link ? (
          <>
            {' '}
            <span className={styles.toastUrl} data-testid="share-link-url">
              {toast.link}
            </span>
            <span className={styles.toastActs}>
              <Button
                compact
                data-testid="share-copy-link"
                onClick={() => void copyShownLink(toast.link!)}
              >
                {ui('shareCopyLink', L)}
              </Button>
              <IconButton label={ui('close', L)} onClick={closeToast}>
                <CloseMark />
              </IconButton>
            </span>
          </>
        ) : null}
      </div>
    </div>
  )
}

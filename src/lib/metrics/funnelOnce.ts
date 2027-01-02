/**
 * 한 화면에 한 번만 보내는 퍼널 이벤트 — '보임' 류(calendar.shown · year.preview_view ·
 * calendar.form_view · year.form_view)는 다시 그리기(시계 바꾸기 · router.refresh · 리마운트)나
 * 같은 탭에서 다시 들어오기(예시 달 → 'Make mine, free' → /calendar 같은 <a href> 전체 이동 ·
 * 새로고침)마다 또 세면 안 된다. 같은 key 로 이 탭에서 이미 보냈으면 건너뛴다.
 *
 * 이 탭의 기록은 sessionStorage 에 둔다(탭을 닫으면 사라진다 — 리포트 초대 비콘
 * ReportInviteTracker 와 같은 방식) — 전체 이동으로 모듈 메모리가 새로 시작돼도 한 탭에 한 번.
 * 저장소를 못 쓰면(사생활 모드 · 막힘) 메모리로만 센다. 저장하는 것은 key 의 짧은 해시뿐이고(출생 값
 * 원문 없음), 밖으로 보내지 않는다. 보내는 것은 trackFunnel 과 똑같이 이벤트 이름뿐이고, 모으는
 * 규칙(동의 · 저장)도 같다.
 */
import { resultViewKey } from '@/lib/analytics/resultView'
import { trackFunnel, type FunnelEvent } from './trackFunnel'

const STORE_KEY = 'dp-funnel-once'
/** 한 탭에 남기는 기록 수 상한(오래된 것부터 버린다). */
const MAX_KEYS = 64

const memory = new Set<string>()

/** 짧은 비암호 해시(53비트, cyrb53) — 기록에 원문 key 를 남기지 않으려는 것뿐. */
function shortHash(s: string): string {
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 2654435761)
    h2 = Math.imul(h2 ^ c, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36)
}

function loadStored(): string[] {
  try {
    const raw = window.sessionStorage.getItem(STORE_KEY)
    const list: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

function saveStored(list: string[]): void {
  try {
    window.sessionStorage.setItem(STORE_KEY, JSON.stringify(list.slice(-MAX_KEYS)))
  } catch {
    /* 저장소를 못 쓰면 메모리로만 — 이 페이지 안에서는 그래도 한 번 */
  }
}

/** 이 탭에서 처음이면 true, 그리고 기억해 둔다. */
export function firstInTab(event: string, key: string): boolean {
  const k = shortHash(`${event}\u0000${key}`)
  if (memory.has(k)) return false
  memory.add(k)
  if (typeof window !== 'undefined') {
    const stored = loadStored()
    if (stored.includes(k)) return false
    saveStored([...stored, k])
  }
  return true
}

export function trackFunnelOnce(event: FunnelEvent, key: string): void {
  if (firstInTab(event, key)) trackFunnel(event)
}

/**
 * 지금 화면의 key — 출생 쿼리 결과면 경로 + 출생 필드만(resultViewKey: lang · vtz · 이름 · utm 은
 * 같은 화면), 아니면 경로만(소셜 꼬리표가 붙은 첫 폼과 예시에서 돌아온 폼은 같은 폼이다).
 * 브라우저 안에서만 쓴다.
 */
export function currentViewKey(): string {
  if (typeof window === 'undefined') return ''
  const { pathname, search } = window.location
  return resultViewKey(pathname, search) ?? pathname
}

/** 테스트 전용 — 보낸 기록을 비운다. */
export function resetFunnelOnceForTests(): void {
  memory.clear()
  try {
    window.sessionStorage.removeItem(STORE_KEY)
  } catch {
    /* noop */
  }
}

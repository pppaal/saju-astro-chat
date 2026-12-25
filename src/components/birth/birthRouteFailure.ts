/**
 * 생일 기반 페이지(/calendar · /destiny …)가 서버에서 실패한 출생 주소를 잠깐 기억한다.
 *
 * 왜(사이트 점검 FX-15): BirthStart 는 저장된 생일이 있으면 그 주소로 바로 다시 보낸다. 그 주소가
 * 서버에서 실패하면, 다시 들어올 때마다 같은 실패 주소로 자동 이동해 오류 화면에 갇혔다.
 * 오류 화면이 실패한 주소를 여기 적어 두면, BirthStart 는 같은 주소로 자동 이동하는 대신 입력 폼
 * (저장된 값으로 채워진)을 보여 준다.
 *
 * - 비교는 출생 계산 필드만 본다(lang · name · place · utm 같은 값은 무시).
 * - sessionStorage(탭 단위) + 30분 — 서버가 나아지면 다음 방문엔 다시 자동 경로를 탄다.
 * - 저장소가 막힌 브라우저(사파리 사생활 보호 등)에서는 아무 일도 하지 않는다(예전 동작).
 */

const KEY = 'dp_birth_page_failed'
/** 실패 기억 시간 — 이보다 오래된 기록은 무시한다. */
export const BIRTH_ROUTE_FAILURE_TTL_MS = 30 * 60 * 1000

/** 출생 계산에 쓰이는 주소 필드(loadTierData.parseBirthOverrideQuery 와 같은 이름). */
const BIRTH_FIELDS = ['date', 'time', 'tu', 'lat', 'lng', 'tz', 'gender'] as const

interface StoredFailure {
  path: string
  key: string
  at: number
}

/** '?date=…&lang=en' → 'date=…&gender=…' (출생 필드만, 고정 순서). 날짜가 없으면 null. */
export function birthQueryKey(search: string): string | null {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
  const date = params.get('date')
  if (!date || !date.trim()) return null
  return BIRTH_FIELDS.map((f) => `${f}=${params.get(f) ?? ''}`).join('&')
}

/** 두 주소가 같은 사람 · 같은 출생 정보를 가리키는가. */
export function sameBirthQuery(a: string, b: string): boolean {
  const ka = birthQueryKey(a)
  return ka !== null && ka === birthQueryKey(b)
}

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage
  } catch {
    return null
  }
}

/** 오류 화면에서 — 이 페이지 · 이 출생 주소가 실패했다고 적는다. 출생 주소가 아니면 적지 않는다. */
export function markBirthRouteFailed(path: string, search: string, now: number = Date.now()): void {
  const key = birthQueryKey(search)
  if (!key) return
  try {
    storage()?.setItem(KEY, JSON.stringify({ path, key, at: now } satisfies StoredFailure))
  } catch {
    // 저장 공간 없음 · 차단 — 무시(예전 동작).
  }
}

/** BirthStart 에서 — 이 페이지를 이 출생 주소로 열다가 최근에 실패했는가. */
export function birthRouteFailedRecently(
  path: string,
  search: string,
  now: number = Date.now()
): boolean {
  const key = birthQueryKey(search)
  if (!key) return false
  try {
    const raw = storage()?.getItem(KEY)
    if (!raw) return false
    const f = JSON.parse(raw) as Partial<StoredFailure>
    if (f.path !== path || f.key !== key || typeof f.at !== 'number') return false
    return now - f.at >= 0 && now - f.at < BIRTH_ROUTE_FAILURE_TTL_MS
  } catch {
    return false
  }
}

/** 사용자가 직접 다시 보내면(폼 제출) 기록을 지운다 — 또 실패하면 오류 화면이 다시 적는다. */
export function clearBirthRouteFailure(): void {
  try {
    storage()?.removeItem(KEY)
  } catch {
    // 무시
  }
}

/**
 * 보고서용 출생 주소(?date=&time=&tu=&lat=&lng=&tz=&gender=&name=&place=) → 폼에 채울 값.
 * buildReportBirthQuery 의 반대 방향. 날짜 · 성별이 없으면 null(폼은 저장된 값으로 채운다).
 */
export function birthInfoFromQuery(search: string): {
  name?: string
  birthDate: string
  birthTime: string
  birthTimeUnknown: boolean
  gender: 'male' | 'female'
  city?: string
  latitude?: number
  longitude?: number
  timeZone?: string
  savedAt: string
} | null {
  const p = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
  const date = p.get('date') ?? ''
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null
  const g = p.get('gender')
  const gender = g === 'male' || g === 'female' ? g : null
  if (!gender) return null
  const time = p.get('time') ?? ''
  const tu = p.get('tu')
  // tri-state — tu=1|0 이 있으면 그대로, 없으면 서버와 같은 레거시 휴리스틱(생략 · '00:00' = 미상).
  const validTime = /^\d{2}:\d{2}$/.test(time)
  const unknown = tu === '1' ? true : tu === '0' ? !validTime : !validTime || time === '00:00'
  const num = (v: string | null) => {
    if (v === null || v.trim() === '') return undefined
    const n = Number(v)
    return Number.isFinite(n) ? n : undefined
  }
  const lat = num(p.get('lat'))
  const lng = num(p.get('lng'))
  return {
    ...(p.get('name') ? { name: p.get('name') as string } : {}),
    birthDate: date,
    birthTime: unknown ? '12:00' : time,
    birthTimeUnknown: unknown,
    gender,
    ...(p.get('place') ? { city: p.get('place') as string } : {}),
    ...(lat !== undefined && lng !== undefined ? { latitude: lat, longitude: lng } : {}),
    ...(p.get('tz') ? { timeZone: p.get('tz') as string } : {}),
    savedAt: new Date(0).toISOString(),
  }
}

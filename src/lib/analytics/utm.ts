// src/lib/analytics/utm.ts
//
// 방문 비콘이 싣는 링크 꼬리표(UTM) — utm_source / utm_medium / utm_campaign 세 개만.
// 순수 함수, 서버/클라 공용(import 없음).
//
// 값은 집계용 라벨이라 문자 집합을 좁힌다: 소문자 a-z·0-9·'.'·'_'·'-' 만 남기고(공백·'+'
// 는 '_'), 최대 64자. 카디널리티를 묶어 두고 마크업·자유 문자열이 그대로 쌓이지 않게 한다.
// 이메일 주소처럼 보이는 값('@'·'%40' 이 있거나 user.name(at)domain.tld 꼴)은 글자를 걸러
// 남기지 않고 통째로 버린다(null) — 뉴스레터·손으로 만든 링크에 받는 사람 주소가 실리는 일이
// 있다. 사람 이름은 코드로 가려낼 수 없어서(예: 'Jane Smith' → 'jane_smith') 라벨로 남을 수
// 있다 — 링크를 만들 때 이름을 넣지 말 것. 남는 게 없으면 null. 쿠키·식별자는 쓰지 않는다.

export const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign'] as const
export type UtmKey = (typeof UTM_KEYS)[number]
export type UtmFields = {
  utmSource: string | null
  utmMedium: string | null
  utmCampaign: string | null
}

export const UTM_MAX_LENGTH = 64

/** '@'·'%40'(인코딩된 '@') 또는 이름(at)도메인.tld 꼴 — 이메일 주소로 보고 버린다. */
const EMAIL_LIKE_RE =
  /@|%40|[a-z0-9._%+-]+\s*[([{<]\s*at\s*[)\]}>]\s*[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}/i

/** 원시 값 → 허용 문자만 남긴 소문자 라벨(최대 64자). 문자열이 아니거나 비면, 이메일처럼 보이면 null. */
export function sanitizeUtmValue(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const head = raw.slice(0, 512) // 정규식 비용 상한
  if (EMAIL_LIKE_RE.test(head)) return null
  const v = head
    .trim()
    .toLowerCase()
    .replace(/[\s+]+/g, '_')
    .replace(/[^a-z0-9._-]/g, '')
    .slice(0, UTM_MAX_LENGTH)
  return v.length > 0 ? v : null
}

/** location.search 같은 쿼리스트링 → 세 UTM 원시 값(있는 것만). 클라이언트 비콘용. */
export function readUtmParams(search: string): Partial<Record<UtmKey, string>> {
  const out: Partial<Record<UtmKey, string>> = {}
  if (!search) return out
  let params: URLSearchParams
  try {
    params = new URLSearchParams(search)
  } catch {
    return out
  }
  for (const key of UTM_KEYS) {
    const v = params.get(key)
    if (v) out[key] = v.slice(0, 512)
  }
  return out
}

/** 비콘 바디(utm_source 등 원시 값) → 정제된 PageView 필드. */
export function sanitizeUtmFields(body: Partial<Record<UtmKey, unknown>>): UtmFields {
  return {
    utmSource: sanitizeUtmValue(body.utm_source),
    utmMedium: sanitizeUtmValue(body.utm_medium),
    utmCampaign: sanitizeUtmValue(body.utm_campaign),
  }
}

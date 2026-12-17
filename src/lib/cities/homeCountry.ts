/**
 * 도시 자동완성에서 "보는 사람 나라" — 그 나라 도시를 먼저 올린다(사이트 점검 FX-05).
 *
 * 순서: ?country= (검사 통과한 ISO2) → 배포 플랫폼의 IP 나라 헤더 → 로케일 기본(영어 = 미국,
 * 한국어 = 한국). 로케일은 enabledLocale 을 거친다(영어 전용 중엔 늘 미국).
 */
import { enabledLocale } from '@/i18n/localeSwitch'

/** 배포 플랫폼이 붙이는 IP 나라 헤더. */
export const IP_COUNTRY_HEADER = 'x-vercel-ip-country'

const ISO2 = /^[A-Za-z]{2}$/
/** IP 나라를 모를 때 플랫폼이 쓰는 값(XX = 모름, T1 = Tor). */
const UNKNOWN_COUNTRY = new Set(['XX', 'T1'])

function iso2(v: string | null | undefined): string | null {
  if (!v) return null
  const t = v.trim().toUpperCase()
  return ISO2.test(t) && !UNKNOWN_COUNTRY.has(t) ? t : null
}

export function resolveHomeCountry(input: {
  param?: string | null
  ipCountry?: string | null
  lang?: string | null
}): string {
  return (
    iso2(input.param) ?? iso2(input.ipCountry) ?? (enabledLocale(input.lang) === 'ko' ? 'KR' : 'US')
  )
}

/* ============================================================
   /2027 — 무료 미리보기 로더 (엔진만 · LLM 없음 · 과금 없음)
   ───────────────────────────────────────────────────────────
   출생 입력은 캘린더·인생 흐름과 같은 두 경로를 쓴다.
     1) ?date=&time=&tu=&lat=&lng=&tz=&gender= 쿼리(BirthGate 가 localStorage 에서 붙여 준다)
        — 익명 풀빌드 남용을 IP 한도로 막는다(캘린더와 같은 규약, 키만 다름).
     2) 쿼리가 없으면 로그인 사용자의 저장된 본명(loadSessionBirth).
   날짜는 보는 사람의 tz(?vtz=)로 쓴다 — 입춘 2027 은 UTC 2월 4일 01:46 이라 미국 시간대에선
   2월 3일 저녁이다. vtz 가 없으면 페이지가 기기 tz 를 붙여 다시 연다(need-tz).
   로그인한 사람이 같은 출생 입력의 2027 리포트를 이미 샀으면 값 버튼 대신 "내 리포트 열기"를
   보여 준다(owned) — 산 리포트로 돌아오는 길.
   이 파일은 모델 호출·크레딧 함수를 import 하지 않는다(테스트가 지킨다).
   ============================================================ */

import { headers } from 'next/headers'
import { detectServerLocale } from '@/i18n/server'
import { getClientIp } from '@/lib/request-ip'
import { rateLimit } from '@/lib/cache/redis-rate-limit'
import { isValidTimezone } from '@/lib/datetime/timezone'
import { logger } from '@/lib/logger'
import { getServerSession } from '@/lib/auth/session'
import { listForOwner } from '@/lib/destiny/yearReport/store'
import { loadSessionBirth, parseBirthOverride, type BirthInput } from '../calendar/loadTierData'
import { isYearReportEnabled, YEAR_REPORT_TARGET_YEAR } from '@/lib/destiny/yearReport/config'
import { buildYearReportFacts } from '@/lib/destiny/yearReport/facts'
import { normalizeYearReportInput, type YearReportBirthBody } from '@/lib/destiny/yearReport/input'
import { buildYearTeaser, type YearTeaser } from '@/lib/destiny/yearReport/teaser'

type SP = Record<string, string | string[] | undefined>
type Lang = 'ko' | 'en'

export type YearTeaserLoad =
  /** 플래그 꺼짐 — 페이지는 404. */
  | { kind: 'off' }
  /** 출생 입력 없음 — BirthGate(저장본 자동 이동 또는 입력 폼). */
  | { kind: 'gate'; lang: Lang; signedIn: boolean }
  /** 출생 입력은 있는데 보는 사람 tz 를 아직 모른다 — 기기 tz 를 붙여 다시 연다. */
  | { kind: 'need-tz'; lang: Lang }
  | { kind: 'rate-limited'; lang: Lang }
  /** 엔진 계산 실패 — 지어낸 미리보기 대신 정직한 안내. */
  | { kind: 'error'; lang: Lang }
  | {
      kind: 'ok'
      lang: Lang
      teaser: YearTeaser
      /** 구매 요청 본문에 그대로 싣는 출생 입력(계산 필드만 — 이름·도시 이름 없음). */
      birth: YearReportBirthBody
      /** 기기 tz(유효할 때만) — 구매 요청의 userTimezone. */
      viewerTz: string | null
      /** 로그인 사용자의 완성된 2027 리포트 — 같은 입력이면 그 id(값 버튼 대신 열기). */
      owned: { reportId: string | null; hasAny: boolean }
    }

const one = (v: string | string[] | undefined): string | undefined => (Array.isArray(v) ? v[0] : v)

/** 캘린더 BirthInput → 구매 API 의 출생 본문(정오 앵커·기준점 좌표는 싣지 않는다). */
export function birthInputToBody(b: BirthInput): YearReportBirthBody {
  const timeUnknown = b.birthTimeUnknown === true
  const cityUnknown = b.birthCityUnknown === true
  return {
    birthDate: b.birthDate,
    ...(timeUnknown ? {} : { birthTime: b.birthTime }),
    birthTimeUnknown: timeUnknown,
    gender: b.gender,
    ...(cityUnknown ? {} : { latitude: b.latitude, longitude: b.longitude }),
    timezone: b.timeZone,
    birthCityUnknown: cityUnknown,
  }
}

/**
 * /2027 서버 로더. `now` 는 주입 가능(결정론 규약) — 미리보기는 대상 연도(2027)만 보므로 결과는
 * now 와 무관하지만 사실 빌더 계약을 따른다.
 */
export async function loadYearTeaser(sp: SP, now: Date = new Date()): Promise<YearTeaserLoad> {
  if (!isYearReportEnabled()) return { kind: 'off' }
  const lang = await detectServerLocale()

  let birth: BirthInput | null = null
  const override = parseBirthOverride(sp)
  if (override) {
    const ip = getClientIp(await headers())
    const rl = await rateLimit(`year-teaser:${ip}`, { limit: 20, windowSeconds: 60 })
    if (!rl.allowed) return { kind: 'rate-limited', lang }
    birth = {
      birthDate: override.birthDate,
      birthTime: override.birthTime,
      gender: override.gender,
      latitude: override.latitude,
      longitude: override.longitude,
      timeZone: override.timeZone,
      birthTimeUnknown: override.timeUnknown,
      birthCityUnknown: override.cityUnknown,
    }
  } else {
    const session = await loadSessionBirth()
    if (session.kind === 'anonymous') return { kind: 'gate', lang, signedIn: false }
    if (session.kind === 'no-birth') return { kind: 'gate', lang, signedIn: true }
    birth = session.birth
  }

  // ?vtz 가 아예 없으면 기기 tz 를 받아 온다. 값이 있는데 모르는 tz 면 출생 tz 로(다시 묻지 않는다).
  const rawVtz = one(sp.vtz)
  if (rawVtz === undefined) return { kind: 'need-tz', lang }
  const viewerTz = isValidTimezone(rawVtz) ? rawVtz : null

  const body = birthInputToBody(birth)
  try {
    const n = normalizeYearReportInput(body, viewerTz ?? undefined, YEAR_REPORT_TARGET_YEAR)
    // 점성 없이 사주만 — 미리보기에 쓰는 건 입춘 시각·세운·월 경계·관계뿐이다(빠르고 결정론).
    const facts = await buildYearReportFacts(n.factsInput, {
      now,
      targetYear: YEAR_REPORT_TARGET_YEAR,
      astro: false,
    })
    const owned = await ownedReports(n.inputHash)
    return {
      kind: 'ok',
      lang,
      teaser: buildYearTeaser(facts, lang),
      birth: body,
      viewerTz,
      owned,
    }
  } catch (err) {
    // 출생 값은 남기지 않는다 — 오류 메시지만.
    logger.warn('[year-teaser] engine failed', {
      err: err instanceof Error ? err.message : String(err),
    })
    return { kind: 'error', lang }
  }
}

/** 로그인 사용자가 이미 산 2027 리포트(완성본). 조회가 실패하면 "없음"으로(구매는 서버가 다시 막는다). */
async function ownedReports(
  inputHash: string
): Promise<{ reportId: string | null; hasAny: boolean }> {
  try {
    const session = await getServerSession()
    const userId = session?.user?.id
    if (!userId) return { reportId: null, hasAny: false }
    const done = (await listForOwner(userId, YEAR_REPORT_TARGET_YEAR)).filter(
      (r) => r.status === 'completed'
    )
    return {
      reportId: done.find((r) => r.inputHash === inputHash)?.id ?? null,
      hasAny: done.length > 0,
    }
  } catch (err) {
    logger.warn('[year-teaser] owned report lookup failed', {
      err: err instanceof Error ? err.message : String(err),
    })
    return { reportId: null, hasAny: false }
  }
}

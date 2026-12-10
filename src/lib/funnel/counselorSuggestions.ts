// src/lib/funnel/counselorSuggestions.ts
//
// 무료 결과(/destiny 인생 흐름, /calendar 월 운흐름) 아래 상담사 CTA 에 붙는 '추천 첫 질문'.
// 화면이 이미 그린 엔진 결과에서만 뽑는다 — 새 계산 없음, 결과에 없는 값은 지어내지 않는다.
// 질문은 상담사 입력창에 미리 채워질 뿐(자동 전송 없음, ?draft=), 사용자가 직접 보낸다.
//
// 문구 원칙: 질문형으로만. 단정 예언·겁주는 말 금지('주의일'도 '무엇을 염두에 두면 좋을까'로).
// 클라이언트 번들 안전(순수 함수 + 타입 import 만).

import type { DestinyLifetime } from '@/types/calendar/lifetime'
import type { DestinyMonth } from '@/types/calendar/month'
import { CREDIT_COSTS } from '@/lib/config/creditCosts'
import { SIGNUP_BONUS_CREDITS } from '@/lib/config/signupBonus'

export interface CounselorSuggestion {
  /** 안정 키(렌더 key·테스트용) — 'this-year' / 'best-day' 등. */
  id: string
  text: { ko: string; en: string }
}

/** 한 화면에 보여줄 최대 개수. */
export const MAX_COUNSELOR_SUGGESTIONS = 3

const EN_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const

/** 'MM-DD' → { month, day } (범위 밖·다른 형식이면 null). */
export function parseMonthDay(value: string | undefined | null): { m: number; d: number } | null {
  const match = /^(\d{2})-(\d{2})$/.exec((value ?? '').trim())
  if (!match) return null
  const m = Number(match[1])
  const d = Number(match[2])
  if (m < 1 || m > 12 || d < 1 || d > 31) return null
  return { m, d }
}

function dayLabel(md: { m: number; d: number }): { ko: string; en: string } {
  return { ko: `${md.m}월 ${md.d}일`, en: `${EN_MONTHS[md.m - 1]} ${md.d}` }
}

function capitalize(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s
}

/**
 * /destiny — 올해 세운, 지금 대운, 인생 곡선의 다음 마루(없으면 다음 골).
 */
export function lifetimeCounselorSuggestions(lifetime: DestinyLifetime): CounselorSuggestion[] {
  const out: CounselorSuggestion[] = []

  const ty = lifetime.thisYear
  if (ty && ty.gzKr && ty.gzEn) {
    const year = lifetime.currentYear
    const area = ty.area?.trim()
    const areaEn = ty.areaEn?.trim()
    out.push({
      id: 'this-year',
      text: {
        ko: `${year}년 ${ty.gzKr}년 기운이 ${area ? `제 ${area} 쪽에 ` : '제게 '}어떻게 작용하나요? 무엇에 집중하면 좋을까요?`,
        en: `How does ${year}, a ${capitalize(ty.gzEn)} year${areaEn ? ` (${areaEn})` : ''}, play out for me, and what should I focus on?`,
      },
    })
  }

  const decade = lifetime.daewoon.find((d) => d.now && d.known !== false)
  if (decade && Number.isFinite(decade.start)) {
    const kr = decade.gz?.kr
    out.push({
      id: 'this-decade',
      text: {
        ko: `${decade.start}년에 시작된 지금 대운${kr ? `(${kr})` : ''}에서 제가 가장 신경 써야 할 건 뭔가요?`,
        en: `What is the 10-year luck cycle I entered in ${decade.start} asking of me?`,
      },
    })
  }

  const now = lifetime.lifeCurve?.now
  const mark = now?.nextPeak ?? now?.nextTrough
  if (mark && Number.isFinite(mark.year) && Number.isFinite(mark.age)) {
    const isPeak = mark.kind === 'peak'
    out.push({
      id: isPeak ? 'next-peak' : 'next-trough',
      text: isPeak
        ? {
            ko: `제 인생 곡선이 ${mark.year}년(${mark.age}세) 무렵 높아지던데, 지금부터 어떻게 준비하면 좋을까요?`,
            en: `My life curve rises toward ${mark.year} (age ${mark.age}). How can I prepare for it from now?`,
          }
        : {
            ko: `제 인생 곡선이 ${mark.year}년(${mark.age}세) 무렵 낮아지던데, 그 시기를 어떻게 지나면 좋을까요?`,
            en: `My life curve dips around ${mark.year} (age ${mark.age}). How can I move through that stretch well?`,
          },
    })
  }

  return out.slice(0, MAX_COUNSELOR_SUGGESTIONS)
}

/**
 * /calendar — 이달 최고의 날, 사주·점성이 함께 가리킨 큰 날, 주의일.
 */
export function monthCounselorSuggestions(month: DestinyMonth): CounselorSuggestion[] {
  const out: CounselorSuggestion[] = []
  const used = new Set<string>()

  const best = parseMonthDay(month.bestDay?.date)
  if (best && (month.bestDay?.score ?? 0) > 0) {
    const label = dayLabel(best)
    used.add(month.bestDay.date)
    out.push({
      id: 'best-day',
      text: {
        ko: `${label.ko}이 이번 달 가장 좋은 날로 나왔는데, 그날 무엇을 하면 좋을까요?`,
        en: `My calendar marks ${label.en} as my best day this month. What is it good for?`,
      },
    })
  }

  const both = (month.keyDays ?? []).find(
    (k) => k.bothSystems && parseMonthDay(k.date) && !used.has(k.date)
  )
  const bothMd = both ? parseMonthDay(both.date) : null
  if (both && bothMd) {
    const label = dayLabel(bothMd)
    used.add(both.date)
    out.push({
      id: 'key-day',
      text: {
        ko: `${label.ko}엔 사주와 점성이 함께 움직인다고 나와요. 저에게 어떤 의미인가요?`,
        en: `Saju and astrology both point to ${label.en}. What does that day mean for me?`,
      },
    })
  }

  const caution = (month.cautionDays ?? []).find((d) => parseMonthDay(d) && !used.has(d))
  const cautionMd = caution ? parseMonthDay(caution) : null
  if (cautionMd) {
    const label = dayLabel(cautionMd)
    out.push({
      id: 'caution-day',
      text: {
        ko: `${label.ko} 무렵엔 무엇을 염두에 두면 좋을까요?`,
        en: `What should I keep in mind around ${label.en}?`,
      },
    })
  }

  return out.slice(0, MAX_COUNSELOR_SUGGESTIONS)
}

/**
 * '첫 질문은 무료' 한 줄 — 가입 보너스(SIGNUP_BONUS_CREDITS)로 상담 질문을 실제로 그만큼 할 수
 * 있을 때만(상담 1턴 = 1 크레딧). 보너스는 새 계정에만 주므로 게스트에게만 보여준다.
 */
export function firstQuestionsFreeLine(lang: 'ko' | 'en'): string | null {
  if (CREDIT_COSTS.counselorTurn !== 1 || SIGNUP_BONUS_CREDITS <= 0) return null
  const n = SIGNUP_BONUS_CREDITS
  return lang === 'ko'
    ? `가입하면 첫 질문 ${n}개는 무료예요.`
    : `Your first ${n} questions are free when you sign up.`
}

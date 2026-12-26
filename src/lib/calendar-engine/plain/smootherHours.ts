/**
 * 'Smoother hours' — 그날 시진(2시간 창) 가운데 엔진이 + 로 본 칸만, 깨어 있는 시간
 * (07:00–22:00 에 시작)에서, 이어지는 칸은 합쳐 최대 두 구간. 두 칸이 안 되면 보여 주지 않는다
 * (한 칸짜리 줄은 흔해서 정보가 없다).
 *
 * 출생시각을 몰라도 시진 칸의 부호는 본명 용신에서 나온다(시주가 아니라). 그래서 도움 되는
 * 오행(주용신)이 모든 출생 시각에서 같을 때(natalBalanceStability)는 그대로 보이고(mode 'show'),
 * 시각에 따라 바뀌면 보이지 않는다(mode 'dependsOnHour' → null, 화면이 'Depends on your birth
 * hour' 를 쓴다). 시각을 알면 늘 'show'.
 *
 * 규칙은 하루 화면의 시간대 줄(buildHourCrossings: tone good = polarity > 0)과 같다 — 같은 월
 * 셀의 같은 시진 신호(엔진이 evidence 를 비운 월 셀에도 창 필드를 남긴다, v21)에서 읽는다.
 * 시각은 30분 단위로 반올림해 'around' 와 함께 보인다(시진 경계는 진태양시라 분이 어중간하다).
 *
 * 순수 함수.
 */
import type { AppLocale } from '@/i18n/localeSwitch'
import type { FiveElement } from '@/lib/saju/types'
import type { ActiveSignal } from '../types'
import { STEM_ELEMENT } from './dayCrossWords'

interface HourDetail {
  hourStem?: string
  hourBranch?: string
  clockStart?: string
  clockEnd?: string
  pieceStart?: string
  pieceEnd?: string
  segment?: string
}

const mins = (hhmm: string): number => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5))

/** 'HH:MM' → 30분 반올림 시계('7:30 am' · '오전 7:30'). */
export function roundedClock(hhmm: string, locale: AppLocale): string {
  const tot = Math.round(mins(hhmm) / 30) * 30
  const h = Math.floor(tot / 60) % 24
  const m = String(tot % 60).padStart(2, '0')
  const h12 = h % 12 || 12
  return locale === 'ko'
    ? `${h < 12 ? '오전' : '오후'} ${h12}:${m}`
    : `${h12}:${m} ${h < 12 ? 'am' : 'pm'}`
}

interface HourStretch {
  span: [string, string]
  /** Elements of its two-hour parts. A part counts because its element helps the birth chart. */
  elements: FiveElement[]
}

function hourStretches(signals: readonly ActiveSignal[]): HourStretch[] {
  const seen = new Set<string>()
  const blocks: HourStretch[] = []
  const hourly = signals
    .filter((s) => s.kind === 'pillar-sibsin' && s.layer === 'hourly')
    .slice()
    .sort((a, b) => Date.parse(a.active.start) - Date.parse(b.active.start))
  for (const s of hourly) {
    const det = (s.evidence?.detail ?? {}) as HourDetail
    if (det.hourStem && det.hourBranch) {
      const key = `${det.hourStem}${det.hourBranch}`
      if (seen.has(key)) continue
      seen.add(key)
    }
    if (!(s.polarity > 0)) continue
    const a = det.segment && det.pieceStart ? det.pieceStart : det.clockStart
    const b = det.segment && det.pieceEnd ? det.pieceEnd : det.clockEnd
    if (!a || !b) continue
    if (mins(a) < 7 * 60 || mins(a) >= 22 * 60) continue
    const e = det.hourStem ? STEM_ELEMENT[det.hourStem] : undefined
    blocks.push({ span: [a, b], elements: e ? [e] : [] })
  }
  if (blocks.length < 2) return []
  blocks.sort((x, y) => mins(x.span[0]) - mins(y.span[0]))
  const merged: HourStretch[] = []
  for (const x of blocks) {
    const last = merged[merged.length - 1]
    if (last && last.span[1] === x.span[0]) {
      last.span[1] = x.span[1]
      last.elements.push(...x.elements.filter((e) => !last.elements.includes(e)))
    } else merged.push(x)
  }
  return merged.slice(0, 2)
}

/** 그날 + 시진 구간(합친 뒤) — [시작, 끝] 'HH:MM'. 2칸 미만이면 []. */
export const smootherHourBlocks = (signals: readonly ActiveSignal[]): Array<[string, string]> =>
  hourStretches(signals).map((x) => x.span)

/**
 * Why these hours: like the days, every two hours of saju have an element, and these have one that helps the
 * birth chart. One list for each stretch of smootherHours, in the same order.
 */
export const smootherHourElements = (
  signals: readonly ActiveSignal[],
  mode: SmootherHoursMode
): FiveElement[][] =>
  mode === 'dependsOnHour' ? [] : hourStretches(signals).map((x) => x.elements)

/** 'show' — 보인다 · 'dependsOnHour' — 출생시각 미상이고 도움 되는 오행이 시각에 기댄다. */
export type SmootherHoursMode = 'show' | 'dependsOnHour'

/** 화면 문자열 — '7:30 am – 11:30 am and 3:30 pm – 5:30 pm'. 없으면 null. */
export function smootherHours(
  signals: readonly ActiveSignal[],
  mode: SmootherHoursMode,
  locale: AppLocale
): string | null {
  if (mode === 'dependsOnHour') return null
  const blocks = smootherHourBlocks(signals)
  if (!blocks.length) return null
  const and = locale === 'ko' ? ', ' : ' and '
  return blocks.map(([a, b]) => `${roundedClock(a, locale)} – ${roundedClock(b, locale)}`).join(and)
}

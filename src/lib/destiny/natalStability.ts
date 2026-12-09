/**
 * 출생시각 미상일 때 본명 기둥이 출생일 24시간 안에서 바뀌는가(A5, critic gap 1).
 *
 * 시간 미상 차트는 정오 앵커로 년·월·일주와 대운 시작 나이를 정한다. 그런데 일주는 평균태양시
 * 23:00(子初換日)에, 월주·년주는 절입 순간에 바뀌므로 출생일 하루 안에서 다른 값이 될 수 있다
 * (서울 1988-08-08 KDT: 00:32 전 출생이면 일주 甲午, 그 뒤면 乙未). 그런 경우만 다른 값과
 * 바뀌는 벽시계 시각(분)을 돌려준다 — 판정 없이 사실만. 계산은 엔진 그대로(calculateSajuData,
 * 00:00 · 12:00 · 23:59 + 분 단위 이분). 본명-순수: 시계를 읽지 않는다.
 */
import { calculateSajuData } from '@/lib/saju/saju'

type Locale = 'ko' | 'en'
export type StablePillar = 'year' | 'month' | 'day'

export interface PillarAlt {
  pillar: StablePillar
  /** 정오 앵커 값(컨텍스트의 모든 줄이 쓰는 값). */
  noon: string
  /** 출생일의 다른 쪽 끝 값. */
  alt: string
  /** 바뀌는 벽시계 시각 'HH:MM'. altBefore 면 이 시각 *전* 출생이 alt, 아니면 이 시각 *부터* alt. */
  switchHm: string
  altBefore: boolean
}

export interface DaeunStartAlt {
  noon: number
  alt: number
  switchHm: string
  altBefore: boolean
}

export interface NatalStability {
  pillars: PillarAlt[]
  daeunStartAge: DaeunStartAlt | null
}

export interface NatalStabilityInput {
  birthDate: string
  gender: 'male' | 'female'
  timeZone: string
  /** 기둥 계산 경도(평균태양시) — 상담사 본명과 같은 값. */
  longitude?: number
}

const pad2 = (n: number) => String(n).padStart(2, '0')
const hm = (min: number) => `${pad2(Math.floor(min / 60))}:${pad2(min % 60)}`

// 본명-순수 결과라 입력별로 기억한다 — 같은 빌드에서 기둥 줄과 [Meta] 가 함께 부른다.
const STABILITY_MEMO = new Map<string, NatalStability>()
const STABILITY_MEMO_MAX = 64

/** 출생일 하루 안의 기둥 변화. 시간을 아는 출생엔 쓰지 않는다(호출자 판단). */
export function natalPillarStability(input: NatalStabilityInput): NatalStability {
  const key = `${input.birthDate}|${input.gender}|${input.timeZone}|${input.longitude ?? ''}`
  const hit = STABILITY_MEMO.get(key)
  if (hit) return hit
  const out = computeStability(input)
  if (STABILITY_MEMO.size >= STABILITY_MEMO_MAX) {
    const first = STABILITY_MEMO.keys().next().value
    if (first !== undefined) STABILITY_MEMO.delete(first)
  }
  STABILITY_MEMO.set(key, out)
  return out
}

function computeStability(input: NatalStabilityInput): NatalStability {
  // 대운 시작 나이·기둥은 '지금'과 무관하다 — 고정 기준일(출생 30년 뒤 1월 1일)을 넘겨 시계를
  // 읽지 않게 한다.
  const by = Number(input.birthDate.slice(0, 4))
  const fixedNow = new Date(Date.UTC(by + 30, 0, 1))
  const memo = new Map<number, { year: string; month: string; day: string; startAge: number }>()
  const at = (min: number) => {
    const hit = memo.get(min)
    if (hit) return hit
    const r = calculateSajuData(
      input.birthDate,
      hm(min),
      input.gender,
      'solar',
      input.timeZone,
      undefined,
      input.longitude,
      fixedNow,
      { timeUnknown: false }
    )
    const gz = (p: { heavenlyStem: { name: string }; earthlyBranch: { name: string } }) =>
      `${p.heavenlyStem.name}${p.earthlyBranch.name}`
    const v = {
      year: gz(r.yearPillar),
      month: gz(r.monthPillar),
      day: gz(r.dayPillar),
      startAge: r.daeWoon.startAge,
    }
    memo.set(min, v)
    return v
  }
  const NOON = 720
  const LAST = 23 * 60 + 59
  const noon = at(NOON)
  /** lo·hi 에서 값이 다를 때 hi 쪽 값이 처음 나오는 분. */
  const firstOf = (lo: number, hi: number, val: (m: number) => string | number) => {
    const hiVal = val(hi)
    while (hi - lo > 1) {
      const mid = Math.floor((lo + hi) / 2)
      if (val(mid) === hiVal) hi = mid
      else lo = mid
    }
    return hi
  }
  const pillars: PillarAlt[] = []
  for (const k of ['year', 'month', 'day'] as const) {
    const early = at(0)[k]
    const late = at(LAST)[k]
    if (early !== noon[k])
      pillars.push({
        pillar: k,
        noon: noon[k],
        alt: early,
        switchHm: hm(firstOf(0, NOON, (m) => at(m)[k])),
        altBefore: true,
      })
    if (late !== noon[k])
      pillars.push({
        pillar: k,
        noon: noon[k],
        alt: late,
        switchHm: hm(firstOf(NOON, LAST, (m) => at(m)[k])),
        altBefore: false,
      })
  }
  let daeunStartAge: DaeunStartAlt | null = null
  const e = at(0).startAge
  const l = at(LAST).startAge
  if (e !== noon.startAge)
    daeunStartAge = {
      noon: noon.startAge,
      alt: e,
      switchHm: hm(firstOf(0, NOON, (m) => at(m).startAge)),
      altBefore: true,
    }
  else if (l !== noon.startAge)
    daeunStartAge = {
      noon: noon.startAge,
      alt: l,
      switchHm: hm(firstOf(NOON, LAST, (m) => at(m).startAge)),
      altBefore: false,
    }
  return { pillars, daeunStartAge }
}

/** '甲午 if born before 00:32' / '00:32 이전 출생이면 甲午'. */
export function formatPillarAlt(
  a: { alt: string; switchHm: string; altBefore: boolean },
  locale: Locale
): string {
  if (locale === 'ko')
    return a.altBefore
      ? `${a.switchHm} 이전 출생이면 ${a.alt}`
      : `${a.switchHm} 이후 출생이면 ${a.alt}`
  return a.altBefore
    ? `${a.alt} if born before ${a.switchHm}`
    : `${a.alt} if born ${a.switchHm} or later`
}

/** 'starts age 9 if born before 03:10' / '03:10 이전 출생이면 9세 시작'. */
export function formatDaeunStartAlt(a: DaeunStartAlt, locale: Locale): string {
  if (locale === 'ko')
    return a.altBefore
      ? `${a.switchHm} 이전 출생이면 ${a.alt}세 시작`
      : `${a.switchHm} 이후 출생이면 ${a.alt}세 시작`
  return a.altBefore
    ? `starts age ${a.alt} if born before ${a.switchHm}`
    : `starts age ${a.alt} if born ${a.switchHm} or later`
}

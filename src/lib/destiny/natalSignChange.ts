/**
 * 출생시각 미상일 때, 출생일 하루 안에 사인을 넘는 본명 행성.
 *
 * 시간 미상 차트는 정오 앵커로 계산한다. 태양·수성·금성·화성은 하루 0.5–1.4°(달은 ~13°) 움직이므로
 * 사인 경계에 걸린 날엔 정오 사인 하나를 "태양은 황소자리"로 말하면 새벽·밤에 태어난 사람에게 틀린
 * 말이 된다. 그래서 현지 00:00 과 23:59 의 사인을 비교해, 다르면 두 사인과 넘는 시각을 함께 준다.
 * 계산 경로는 본명 차트와 같다(natalToJD → swe_calc_ut). 시계를 읽지 않는 본명-순수 함수.
 */
import { getSwisseph } from '@/lib/astrology/foundation/ephe'
import { extractSwissLongitude, getPlanetList, natalToJD } from '@/lib/astrology/foundation/shared'
import { formatLongitude, ZODIAC_SIGNS } from '@/lib/astrology/foundation/utils'
import type { MoonRangeInput } from './natalMoonRange'

export interface NatalSignChange {
  /** 출생일 현지 00:00 의 사인(영문 정본 이름). */
  from: string
  /** 출생일 현지 23:59 의 사인. */
  to: string
  /** `to` 사인에 들어간 출생지 현지 시각 'HH:MM'(분 단위로 올림). */
  at: string
}

/** 행성 이름 → 그날의 사인 변화. 바뀌지 않은 행성은 없다. */
export type NatalSignChanges = Readonly<Record<string, NatalSignChange>>

/** 남교점 = 북교점 + 180° — 같은 순간에 맞은편 사인으로 넘는다. */
export function oppositeSignChange(c: NatalSignChange): NatalSignChange {
  const opposite = (sign: string) =>
    ZODIAC_SIGNS[(ZODIAC_SIGNS.findIndex((s) => s === sign) + 6) % ZODIAC_SIGNS.length]
  return { from: opposite(c.from), to: opposite(c.to), at: c.at }
}

const LAST_MINUTE = 23 * 60 + 59

/**
 * 출생일(현지) 하루 동안 사인을 넘는 행성(과 카이런·릴리스 — extraPoints 와 같은 천체 id).
 * 없으면 null — 호출자는 필드를 아예 만들지 않는다.
 * 천체력을 못 읽은 천체는 정오 사인 표시로 돌아간다.
 */
export function natalSignChangesOverBirthDay(
  input: MoonRangeInput,
  planets: readonly string[]
): NatalSignChanges | null {
  const out: Record<string, NatalSignChange> = {}
  try {
    const sw = getSwisseph()
    const ids: Record<string, number> = {
      ...getPlanetList(),
      Chiron: sw.SE_CHIRON,
      Lilith: sw.SE_MEAN_APOG,
    }
    for (const name of planets) {
      const id = ids[name]
      if (typeof id !== 'number') continue
      const signAt = (minuteOfDay: number): string => {
        const jd = natalToJD({
          ...input,
          hour: Math.floor(minuteOfDay / 60),
          minute: minuteOfDay % 60,
        })
        const res = sw.swe_calc_ut(jd, id, sw.SEFLG_SPEED)
        if ('error' in res) throw new Error('swe_calc_ut failed')
        return formatLongitude(extractSwissLongitude(res)).sign
      }
      const from = signAt(0)
      const to = signAt(LAST_MINUTE)
      if (from === to) continue
      let lo = 0
      let hi = LAST_MINUTE
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1
        if (signAt(mid) === from) lo = mid
        else hi = mid
      }
      out[name] = {
        from,
        to,
        at: `${String(Math.floor(hi / 60)).padStart(2, '0')}:${String(hi % 60).padStart(2, '0')}`,
      }
    }
  } catch {
    // 앞서 찾은 변화까지만 쓴다 — 행성이 먼저라 카이런 천체력이 없어도 태양 등은 남는다.
  }
  return Object.keys(out).length ? out : null
}

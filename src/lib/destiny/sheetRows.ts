/**
 * 상담 자료의 재료 — 한 사람의 계산을 한 번 모은다(loadSheetView). 표는 여기서 읽어 적는다(rawTables).
 *
 * 계산은 모두 이미 있는 엔진이 한다(기둥, 관계, 10년, 해와 달의 창, 별자리). 순수 — '지금'은 now 로만 들어오고, 그
 * 뒤로는 view.today 날짜 하나만 쓴다(분까지 달라지는 값이 저장된 글에 들어가지 않게 그날 정오로 잰다).
 */
import type { AstroFacts } from '@/lib/destiny/astroFacts'
import { collectAstroFacts } from '@/lib/destiny/astroFacts'
import { ymdInTz } from '@/lib/destiny/fullDate'
import { buildLifeMap, type LifeMap } from '@/lib/destiny/lifeMap'
import { periodNatalOf, type PeriodNatal } from '@/lib/destiny/periodFacts'
import { natalBalanceStability } from '@/lib/destiny/natalStability'
import { collectSajuFacts, type SajuFacts } from '@/lib/destiny/sajuFacts'
import {
  SHEET_ELEMENTS,
  SheetWordError,
  type SheetSex,
  type SheetWho,
} from '@/lib/destiny/sheetWords'
import { isUnder18 } from '@/lib/compatibility/minors'
import { resolveBirthInstant } from '@/lib/datetime/resolveBirthInstant'
import { logger } from '@/lib/logger'

/** 정규화된 출생 입력 — 상담사 캐시 레이어가 만든 값 그대로(시간 미상이면 정오). */
export interface SheetPerson {
  birthDate: string
  birthTime: string
  birthTimeUnknown: boolean
  birthCityUnknown: boolean
  sex: SheetSex
  timeZone: string
  latitude: number
  longitude: number
}
export type SheetSource = 'saju' | 'astro'

export interface SheetView {
  person: SheetPerson
  who: SheetWho
  /** 묻는 사람의 오늘 'YYYY-MM-DD'. */
  today: string
  saju: { facts: SajuFacts; natal: PeriodNatal } | null
  sky: AstroFacts | null
  map: LifeMap | null
}

export interface SheetOptions {
  now: Date
  /** 보는 사람의 시간대 — 오늘이 며칠인지. 없으면 태어난 곳. */
  viewerTimeZone?: string
  sources: { saju: boolean; astro: boolean }
  /** 짝으로 읽지 않는 사이(친구, 가족, 동업)면 false. */
  love?: boolean
  /** 해마다 표의 범위 — 올해에서 몇 해 앞뒤인가. 없으면 lifeMap 의 기본(10년 전 ~ 30년 뒤). */
  years?: { back: number; ahead: number }
}

/** 오늘 만 18세 미만인가 — 태어난 곳의 날짜와 보는 사람의 날짜 어느 쪽으로든. */
export function sheetYoung(
  person: Pick<SheetPerson, 'birthDate' | 'timeZone'>,
  opts: Pick<SheetOptions, 'now' | 'viewerTimeZone'>
): boolean {
  return [person.timeZone, opts.viewerTimeZone ?? person.timeZone].some((timeZone) =>
    isUnder18(person.birthDate, { now: opts.now, timeZone })
  )
}

/** 시간을 몰라 하루의 시각에 따라 다섯 오행이 모두 '가장 도움'이 될 수 있는가 — 그러면 아무것도 말할 수 없다. */
const helpsUnknown = (person: SheetPerson): boolean =>
  person.birthTimeUnknown &&
  natalBalanceStability({
    birthDate: person.birthDate,
    timeZone: person.timeZone,
    longitude: person.longitude,
    gender: person.sex ?? 'male',
  }).elements.length === SHEET_ELEMENTS.length

/** 한 사람의 재료를 한 번 모은다. 한쪽 계산이 실패하면 그쪽만 null 이다 — 무엇이 없는지는 글에서 센다(manifest). */
export async function loadSheetView(person: SheetPerson, opts: SheetOptions): Promise<SheetView> {
  const today = ymdInTz(opts.now, opts.viewerTimeZone ?? person.timeZone)
  const [year, month, day] = today.split('-').map(Number)
  const noon = resolveBirthInstant({ year, month, day, hour: 12, minute: 0 }, person.timeZone).utc
  const young = sheetYoung(person, opts)
  const who: SheetWho = { young, love: !young && opts.love !== false }
  // 성별을 모르면 남자로 계산하고, 성별로 갈리는 것(10년, 짝의 글자)은 적지 않는다.
  const gender = person.sex ?? 'male'
  const failed = (source: SheetSource, err?: unknown) =>
    logger.warn('[sheet] calculation unavailable', {
      source,
      err: err instanceof Error ? err.message : String(err ?? 'no facts'),
    })

  let saju: SheetView['saju'] = null
  if (opts.sources.saju) {
    try {
      const facts = collectSajuFacts({
        birthDate: person.birthDate,
        birthTime: person.birthTime,
        birthTimeUnknown: person.birthTimeUnknown,
        gender,
        timezone: person.timeZone,
        longitude: person.longitude,
        now: noon,
      })
      const natal = periodNatalOf(facts, person.sex ?? '')
      saju = { facts, natal: helpsUnknown(person) ? { ...natal, roles: null } : natal }
    } catch (err) {
      failed('saju', err)
    }
  }
  let sky: AstroFacts | null = null
  if (opts.sources.astro) {
    try {
      sky = await collectAstroFacts(
        {
          birthDate: person.birthDate,
          birthTime: person.birthTime,
          latitude: person.latitude,
          longitude: person.longitude,
          timezone: person.timeZone,
          birthTimeUnknown: person.birthTimeUnknown,
          birthCityUnknown: person.birthCityUnknown,
        },
        noon
      )
      if (!sky) failed('astro')
    } catch (err) {
      failed('astro', err)
    }
  }
  let map: LifeMap | null = null
  if (saju || sky) {
    try {
      map = await buildLifeMap(
        { ...person, gender },
        {
          now: noon,
          sources: { saju: !!saju, astro: !!sky },
          chart: sky?._chart,
          yearsBack: opts.years?.back,
          yearsAhead: opts.years?.ahead,
        }
      )
      if (map.period && saju && !saju.natal.roles)
        map = { ...map, period: { ...map.period, roles: null } }
    } catch (err) {
      logger.warn('[sheet] life map unavailable', {
        err: err instanceof Error ? err.message : String(err),
      })
    }
  }
  return { person, who, today, saju, sky, map }
}

/** 줄 하나를 만든다 — 낱말표에 없는 말이 나오면 그 줄만 빼고 기록한다. */
export function sheetLine(name: string, make: () => string | string[]): string[] {
  try {
    const got = make()
    return (typeof got === 'string' ? [got] : got).filter(Boolean)
  } catch (err) {
    if (!(err instanceof SheetWordError)) throw err
    logger.error('[sheet] line left out', { line: name, err: err.message })
    return []
  }
}

/**
 * 답을 맞춰 볼 사실 — 표를 만든 재료(RawPerson · CoupleRaw)에서 바로 꺼낸다. 표의 글을 다시 읽지 않는다.
 *
 * 순수: 시계도 네트워크도 없다. 모르는 것(시간이나 곳을 모름, 성별을 모름, 계산 실패)은 null 이나 빈 목록이다 —
 * 견줄 것이 없으면 잡지도 않는다.
 */
import { findHouseForLongitude } from '@/lib/astrology/foundation/shared'
import type { CoupleRaw } from '@/lib/compatibility/coupleRawTables'
import type { LifeMilestoneKind } from '@/lib/calendar-engine/lifecycle/outerMilestones'
import { natalPillarStability } from '@/lib/destiny/natalStability'
import type { RawPerson } from '@/lib/destiny/rawTables/load'
import { hasHouses } from '@/lib/destiny/rawTables/load'
import { decadeAges, ziweiDecades, ziweiYearsFrom } from '@/lib/destiny/rawTables/ziwei'
import type { SheetElement, SheetPillar } from '@/lib/destiny/sheetWords'

/** '丁未'. */
export type Pair = string

export interface CycleFact {
  fromAge: number
  toAge: number
  from: string
  through: string
  pair: Pair
}
export interface SkyFacts {
  /** 태어난 자리의 별자리 — 시간을 몰라 하루 안에 바뀌면 둘. */
  signs: Readonly<Record<string, readonly string[]>>
  /** 태어난 자리의 하우스 — 시간이나 곳을 모르면 null. */
  houses: Readonly<Record<string, number>> | null
  /** 1~12 하우스가 시작하는 별자리. */
  cusps: readonly string[] | null
  milestones: ReadonlyArray<{ kind: LifeMilestoneKind; exact: string; lastExact: string }>
}
export interface ZiweiFacts {
  /** 궁 id → 그 궁의 별 id. */
  stars: Readonly<Record<string, readonly string[]>>
  opposite: Readonly<Record<string, string>>
  /** 궁 id → 그 궁의 간지. */
  pairs: Readonly<Record<string, Pair>>
  decades: ReadonlyArray<{
    fromAge: number
    toAge: number
    fromYear: number
    toYear: number
    palace: string
  }>
  years: ReadonlyArray<{ year: number; from: string; palace: string }>
}
export interface PersonFacts {
  /** 두 사람일 때만. */
  name: string | null
  sex: 'female' | 'male' | null
  birth: string
  /** 오늘의 만 나이. */
  age: number
  /** 하루 안에 바뀌지 않는 기둥만. */
  pillars: Partial<Readonly<Record<SheetPillar, Pair>>>
  elements: Readonly<Record<SheetElement, number>> | null
  cycles: readonly CycleFact[]
  sky: SkyFacts | null
  ziwei: ZiweiFacts | null
}
export interface AnswerFacts {
  today: string
  people: readonly PersonFacts[]
  /** 두 사람의 하우스에 서로의 행성이 들어가는 자리 — '달이 5하우스에 들어온다'를 틀렸다 하지 않으려고. */
  overlays: Readonly<Record<string, readonly number[]>>
  /** 두 사람 가운데 묻는 이('you')의 자리 — 모르면 null. 한 사람이면 0. */
  asker: 0 | 1 | null
}

const pairOf = (x: { stem: string; branch: string }): Pair => `${x.stem}${x.branch}`

function pillarsOf({ view }: RawPerson): PersonFacts['pillars'] {
  if (!view.saju) return {}
  const { pillars } = view.saju.facts
  const { birthDate, timeZone, longitude, sex, birthTimeUnknown } = view.person
  const moving = birthTimeUnknown
    ? natalPillarStability({ birthDate, timeZone, longitude, gender: sex ?? 'male' }).pillars.map(
        (x) => x.pillar as SheetPillar
      )
    : []
  const out: Partial<Record<SheetPillar, Pair>> = {}
  for (const k of ['year', 'month', 'day', 'time'] as const) {
    const x = pillars[k]
    if (x && !moving.includes(k)) out[k] = pairOf(x)
  }
  return out
}

function skyOf(raw: RawPerson): SkyFacts | null {
  const { sky, map } = raw.view
  if (!sky) return null
  const placed = hasHouses(raw.view)
  const { planets, signChanges } = sky.natal
  const signs: Record<string, string[]> = {}
  const houses: Record<string, number> = {}
  for (const p of planets) {
    const moved = signChanges?.[p.name]
    signs[p.name] = moved ? [moved.from, moved.to] : [p.sign]
    if (placed && p.house !== null) houses[p.name] = p.house
  }
  if (placed) {
    signs.Ascendant = [sky._chart.ascendant.sign]
    signs.MC = [sky._chart.mc.sign]
  }
  return {
    signs,
    houses: placed ? houses : null,
    cusps: placed ? sky._chart.houses.map((h) => h.sign) : null,
    milestones: (map?.milestones ?? []).map(({ kind, exact, lastExact }) => ({
      kind,
      exact,
      lastExact,
    })),
  }
}

function ziweiOf(raw: RawPerson, today: string): ZiweiFacts | null {
  const c = raw.ziwei
  if (!c) return null
  const { person } = raw.view
  return {
    stars: Object.fromEntries(c.palaces.map((p) => [p.id, p.stars.map((s) => s.id)])),
    opposite: Object.fromEntries(c.palaces.map((p) => [p.id, p.opposite])),
    pairs: Object.fromEntries(c.palaces.map((p) => [p.id, `${p.stem.hanja}${p.branch.hanja}`])),
    decades: ziweiDecades(c, person).map((l) => {
      const ages = decadeAges(l, person)
      return {
        fromAge: ages.from,
        toAge: ages.through,
        fromYear: l.decade.lunarYears.from,
        toYear: l.decade.lunarYears.to,
        palace: l.natalPalace.id,
      }
    }),
    years: ziweiYearsFrom(c, today).flatMap((l) =>
      l.dates.from ? [{ year: l.lunarYear, from: l.dates.from, palace: l.natalPalace.id }] : []
    ),
  }
}

function personFacts(raw: RawPerson, name: string | null): PersonFacts {
  const { person, saju, map, today } = raw.view
  return {
    name,
    sex: person.sex,
    birth: person.birthDate,
    age: raw.age,
    pillars: pillarsOf(raw),
    elements: saju && !person.birthTimeUnknown ? saju.facts.fiveElements : null,
    // 성별을 모르면 10년의 방향을 모른다(표에도 없다).
    cycles:
      saju && person.sex
        ? (map?.cycles ?? []).map((c) => ({
            fromAge: c.startAge,
            toAge: c.endAge,
            from: c.from,
            through: c.through,
            pair: pairOf(c),
          }))
        : [],
    sky: skyOf(raw),
    ziwei: ziweiOf(raw, today),
  }
}
/** 한 사람 상담의 사실. */
export const oneFacts = (raw: RawPerson): AnswerFacts => ({
  today: raw.view.today,
  people: [personFacts(raw, null)],
  overlays: {},
  asker: 0,
})

/** 두 사람 상담의 사실 — 이름은 화면에 쓰는 그대로(없으면 null), asker 는 묻는 이의 자리(모르면 null). */
export function coupleFacts(
  raw: CoupleRaw,
  names: readonly [string | null | undefined, string | null | undefined],
  asker: 0 | 1 | null = null
): AnswerFacts {
  const overlays: Record<string, number[]> = {}
  for (const [guest, host] of [
    [raw.a, raw.b],
    [raw.b, raw.a],
  ]) {
    if (!guest.view.sky || !hasHouses(host.view)) continue
    const { houses } = host.view.sky!._chart
    for (const p of guest.view.sky.natal.planets)
      (overlays[p.name] ??= []).push(findHouseForLongitude(p.longitude, houses))
  }
  return {
    today: raw.today,
    people: [
      personFacts(raw.a, names[0]?.trim() || null),
      personFacts(raw.b, names[1]?.trim() || null),
    ],
    overlays,
    asker,
  }
}

/**
 * 그 사람의 달력(/calendar)이 하루하루를 뭐라고 부르나 — 화면과 같은 엔진, 같은 셈. 긴 메모가 고르라고 하는 날(singleDays.ts)이
 * 달력에서 힘든 날이면 두 화면이 서로 다른 말을 한다.
 *
 * 하루의 점수는 그 달의 다른 날들과 견준 것이라 한 달을 통째로 세어야 한다(한 사람 한 달에 0.15초쯤). 그래서 메모를 한 번 적어 보아
 * 어느 달을 볼지 알고, 먼저 볼 것부터 몇 달만 센다. 세지 않은 달에서는 고를 날을 말하지 않는다. 여기에는 저장하지 않고,
 * 긴 답의 재료(menu.ts)는 센 글째로 하루 저장된다(sheetStore.ts).
 */
import { reconcileCellOneLine } from '@/components/calendar/adapters/toDay'
import { buildCalendar } from '@/lib/calendar-engine'
import { cellLocationFor } from '@/lib/calendar-engine/cellLocation'
import { buildNatalContext } from '@/lib/calendar-engine/context/build'
import { deriveLayeredScores } from '@/lib/calendar-engine/derivers/layeredScore'
import type { SheetPerson } from '@/lib/destiny/sheetRows'
import { logger } from '@/lib/logger'

/** 달력이 그날을 부르는 말 — caution 이 '힘든 날'이다. */
export type LiveTone = ReturnType<typeof reconcileCellOneLine>['dayTone']['tone']
type MonthTones = ReadonlyMap<string, LiveTone>

/** 한 사람의 달력 — 달마다 한 번만 센다. */
export class LiveDays {
  /** 메모가 물었지만 아직 세지 않은 달과, 그 차례(작을수록 먼저). */
  readonly asked = new Map<string, number>()
  private readonly months = new Map<string, MonthTones>()
  private natal: ReturnType<typeof buildNatalContext> | null = null

  /** dayZone = 보는 사람의 하루를 세는 시간대 — 달력 화면도 여기서 센다. */
  constructor(
    private readonly person: SheetPerson,
    private readonly at: { now: Date; dayZone: string }
  ) {}

  /** 그 달의 날들. 아직 세지 않았으면 null 이고, 셀 달로 적어 둔다. */
  month(ym: string, turn: number): MonthTones | null {
    const tones = this.months.get(ym)
    if (!tones) this.asked.set(ym, Math.min(turn, this.asked.get(ym) ?? turn))
    return tones ?? null
  }

  async count(ym: string): Promise<void> {
    const { birthDate, birthTime, birthTimeUnknown, birthCityUnknown } = this.person
    const { latitude, longitude, timeZone, sex } = this.person
    this.natal ??= buildNatalContext({
      ...{ birthDate, birthTime, birthTimeUnknown, latitude, longitude, timeZone },
      ...(birthCityUnknown ? { birthCityUnknown } : {}),
      gender: sex ?? 'male',
      now: this.at.now,
    })
    const [year, month] = ym.split('-').map(Number)
    const last = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10)
    const cellLocation = cellLocationFor(timeZone, this.at.dayZone)
    const cells = await buildCalendar(
      await this.natal,
      { start: `${ym}-01T00:00:00.000Z`, end: `${last}T23:59:59.999Z`, granularity: 'day' },
      // 이름 붙은 무늬는 하루의 점수에도 말에도 들지 않는다.
      { includeEvidence: false, enablePatterns: false, ...(cellLocation ? { cellLocation } : {}) }
    )
    const { daily } = deriveLayeredScores(cells)
    this.months.set(
      ym,
      new Map(
        cells.map((cell) => {
          const ymd = cell.datetime.slice(0, 10)
          return [ymd, reconcileCellOneLine(cell, daily.get(ymd)?.score).dayTone.tone]
        })
      )
    )
  }
}

/** 한 메모에 이만큼만 — 한 사람 한 달이 하나다. */
const MOST_MONTHS = 6

/**
 * 메모가 물은 달을 먼저 볼 것부터 센다. again = 메모를 다시 적으면 달라지나. whole = 세려던 달을 다 셌나 — 아니면 그 글을
 * 하루 동안 두지 않는다.
 */
export async function countLiveDays(
  people: ReadonlyArray<{ live: LiveDays | null }>
): Promise<{ again: boolean; whole: boolean }> {
  const live = people.flatMap((p) => p.live ?? [])
  const turns = live.flatMap((x) => [...x.asked]).sort((a, b) => a[1] - b[1])
  const months = [...new Set(turns.map(([ym]) => ym))]
  try {
    for (const ym of months.slice(0, Math.floor(MOST_MONTHS / live.length)))
      for (const x of live) await x.count(ym)
    return { again: months.length > 0, whole: true }
  } catch (err) {
    // 고를 날만 없을 뿐이다 — 메모를 통째로 잃지 않는다. 오류의 글에는 생일이 들 수 있다.
    logger.warn('[mustTell] live days failed', {
      kind: err instanceof Error ? err.name : 'unknown',
    })
  }
  return { again: true, whole: false }
}

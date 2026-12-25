/**
 * 표를 만들고, 있어야 하는 목록(manifest)과 맞춰 본 뒤에 내보낸다 — 두 상담의 늘 가는 표와 질문에 덧붙는 표.
 *
 * 빠진 것이 있으면 한 번만 더 만든다. 그래도 없으면: 바탕 표(원국 · 대운 · 출생 차트)가 없는 쪽은 통째로 끄고 남은
 * 쪽으로 만들며, 남은 쪽이 없으면 던진다 — 자료 없는 답은 팔지 않는다. 그 밖의 표는 이름을 missing 에 적어 보내
 * 상담이 알게 한다(missingNote). 다른 사람의 표는 글에서도 뺀다. 어느 쪽이든 알람 한 줄이 간다: 표 이름과 상황만,
 * 태어난 값은 없이.
 */
import { cacheSetNx } from '@/lib/cache/redis-cache'
import type { CounselorSheet, MissingTable } from '@/lib/destiny/counselorSheet'
import {
  gapsIn,
  missingOf,
  withoutStrange,
  type Gap,
  type SheetText,
} from '@/lib/destiny/rawTables/check'
import type { TableNeed } from '@/lib/destiny/rawTables/manifest'
import type { SheetOptions, SheetPerson } from '@/lib/destiny/sheetRows'
import type { SheetLang } from '@/lib/destiny/sheetWords'
import { logger } from '@/lib/logger'

type Sources = SheetOptions['sources']

/** 누구의, 어떤 표인가 — 알람에 적는 상황이 여기서 나온다. */
interface Asked {
  people: readonly SheetPerson[]
  lang: SheetLang
  sources: Sources
}
export interface SheetPlan extends Asked {
  make: (on: Sources) => Promise<SheetText>
  needs: (on: Sources) => TableNeed[]
}
export interface ExtrasPlan extends Asked {
  /** 덧붙는 표마다의 글. */
  make: () => Promise<string[]>
  needs: TableNeed[]
}

const SYSTEMS = ['saju', 'astro'] as const
export const without = (sources: Sources, off: readonly string[]): Sources => ({
  saju: sources.saju && !off.includes('saju'),
  astro: sources.astro && !off.includes('astro'),
})
export const tableNames = (gaps: readonly Gap[]): string =>
  gaps.map(({ who, table }) => (who ? `${who} ${table}` : table)).join(', ')

const situationOf = ({ people, lang, sources }: Asked): string =>
  [
    people.length > 1 ? 'two people' : 'one person',
    lang,
    SYSTEMS.filter((s) => sources[s]).join('+'),
    ...(people.some((p) => p.birthTimeUnknown) ? ['birth time unknown'] : []),
    ...(people.some((p) => p.birthCityUnknown) ? ['birth place unknown'] : []),
    ...(people.some((p) => !p.sex) ? ['sex unknown'] : []),
  ].join(', ')

/** 같은 표의 알람은 한 시간에 한 번 — 그 사이의 것은 경고로 남는다. 저장소가 답하지 않으면 그냥 알린다. */
const ALARM_EVERY_SEC = 3600
async function report(what: string, gaps: readonly Gap[], asked: Asked): Promise<void> {
  if (!gaps.length) return
  const tables = tableNames(gaps)
  const rows = gaps.reduce((n, g) => n + (g.rows?.length ?? 0), 0)
  const kind = `${what}:${tables}`.replace(/[^\w:]+/g, '-').slice(0, 200)
  const loud = (await cacheSetNx(`alarm:sheet:${kind}`, '1', ALARM_EVERY_SEC)) !== false
  logger[loud ? 'error' : 'warn'](`[counselor data] ${what} missing after a second calculation`, {
    tables,
    situation: situationOf(asked),
    ...(rows ? { rows } : {}),
  })
}

const badness = (gaps: readonly Gap[]) => gaps.reduce((n, g) => n + (g.base ? 100 : 1), 0)
/** 빠진 것이 있으면 한 번 더 만들어, 덜 빠진 쪽을 쓴다. */
async function bestOfTwo(
  make: () => Promise<SheetText>,
  needs: readonly TableNeed[],
  asked: Asked
) {
  const first = await make()
  const gaps = gapsIn(needs, first)
  if (!gaps.length) return { text: first, gaps }
  const again = await make()
  const left = gapsIn(needs, again)
  if (!left.length)
    logger.warn('[counselor data] whole after a second calculation', {
      tables: tableNames(gaps),
      situation: situationOf(asked),
    })
  return badness(left) <= badness(gaps) ? { text: again, gaps: left } : { text: first, gaps }
}

/** 늘 가는 표. 고른 쪽을 하나도 계산하지 못했으면 던진다 — 저장되지 않아 다음 질문은 새로 센다. */
export async function wholeSheet(plan: SheetPlan): Promise<CounselorSheet> {
  const off: Array<(typeof SYSTEMS)[number]> = []
  for (;;) {
    const on = without(plan.sources, off)
    const { text, gaps } = await bestOfTwo(() => plan.make(on), plan.needs(on), plan)
    const lost = SYSTEMS.filter((s) => on[s] && gaps.some((g) => g.base && (g.system ?? s) === s))
    await report(lost.length ? 'base tables' : 'tables', gaps, plan)
    if (!lost.length) {
      const { birth, today } = withoutStrange(text, gaps)
      const missing = missingOf(gaps)
      return { birth, today, unavailable: off, ...(missing.length ? { missing } : {}) }
    }
    off.push(...lost)
    if (SYSTEMS.every((s) => !plan.sources[s] || off.includes(s)))
      throw new Error('sheet: none of the chosen systems could be calculated')
  }
}

/** 질문이 부른 때의 표 — 만들지 못한 것은 이름을 적는다. 답은 늘 간다. */
export async function wholeExtras(
  plan: ExtrasPlan
): Promise<{ tables: string; missing: MissingTable[] }> {
  const make = async (): Promise<SheetText> => {
    const tables = await plan.make().catch((err: unknown) => {
      logger.warn('[counselor data] added tables failed', {
        err: err instanceof Error ? err.message : String(err),
      })
      return []
    })
    return { birth: '', today: tables.join('\n\n') }
  }
  const { text, gaps } = await bestOfTwo(make, plan.needs, plan)
  await report('added tables', gaps, plan)
  return { tables: withoutStrange(text, gaps).today, missing: missingOf(gaps, true) }
}

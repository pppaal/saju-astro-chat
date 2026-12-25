/**
 * 사실지(COUNSELOR_FORM=sheet)의 저장 — 한 사람(sheetContext)과 두 사람(coupleSheetStore)이 함께 쓴다.
 *
 * 태어난 부분은 30일, 오늘 부분은 하루. 한쪽이나 표 하나라도 계산하지 못한 사실지는 60초만 두고 곧 다시 만든다. 한 부분만
 * 없어도 둘을 함께 다시 쓴다 — 같은 입력은 같은 글이라 남아 있던 부분은 그대로다. 저장소가 읽히지 않아도 만든 글을
 * 돌려준다.
 */
import type { CounselorSheet } from '@/lib/destiny/counselorSheet'
import type { SheetOptions, SheetPerson } from '@/lib/destiny/sheetRows'
import { ENGINE_VERSION_TAG } from '@/lib/cache/engineVersions'
import { cacheGet, cacheSet, CACHE_TTL } from '@/lib/cache/redis-cache'
import { logger } from '@/lib/logger'

/** 사실지의 글이 바뀌면(sheetRows · sheetWords · counselorSheet · coupleSheet) 올린다 — CACHE_VERSIONING.md. */
export const SHEET_STORE_VERSION = 'v1'
const FAILED_TTL_SEC = 60

export interface SheetKeys {
  birth: string
  today: string
}

/** 두 부분의 키 — 앞의 넷은 늘 같고, rest 는 그 부분의 글을 가르는 것 전부. */
export function sheetKeys(
  kind: 'one' | 'two',
  lang: 'ko' | 'en',
  sources: { saju: boolean; astro: boolean },
  rest: { birth: readonly string[]; today: readonly string[] }
): SheetKeys {
  const key = (part: keyof SheetKeys) =>
    [
      `counselor:sheet:${kind}:${part}`,
      SHEET_STORE_VERSION,
      ENGINE_VERSION_TAG,
      lang,
      `s${sources.saju ? 1 : 0}${sources.astro ? 1 : 0}`,
      ...rest[part],
    ].join(':')
  return { birth: key('birth'), today: key('today') }
}

/** 한 사람의 출생 입력 — 계산에 들어가는 값 전부. */
export const sheetFingerprint = (p: SheetPerson): string =>
  [
    p.birthDate,
    p.birthTime,
    p.sex ?? '?',
    p.timeZone,
    p.latitude,
    p.longitude,
    p.birthTimeUnknown ? 'tU' : 'tK',
    p.birthCityUnknown ? 'cU' : 'cK',
  ].join('|')

type StoredToday = Pick<CounselorSheet, 'today' | 'unavailable'>

/** 저장소가 잘못돼도 답은 간다. */
async function quiet<T>(what: 'read' | 'write', work: () => Promise<T>): Promise<T | null> {
  try {
    return await work()
  } catch (err) {
    logger.warn(`[sheetStore] ${what} failed`, {
      err: err instanceof Error ? err.message : String(err),
    })
    return null
  }
}

// 같은 키를 동시에 만드는 요청(들어올 때의 워밍과 첫 질문)은 하나로 — 이 서버 안에서만.
const running = new Map<string, Promise<CounselorSheet>>()

/**
 * 고른 쪽을 하나도 계산하지 못했으면 던진다: 자료 없는 답은 팔지 않는다. 저장되지 않아 다음 질문은 새로 센다.
 */
export function withSomeData(sheet: CounselorSheet, sources: SheetOptions['sources']) {
  const chosen = (['saju', 'astro'] as const).filter((s) => sources[s])
  if (chosen.length && chosen.every((s) => sheet.unavailable.includes(s)))
    throw new Error('sheet: none of the chosen systems could be calculated')
  return sheet
}

export async function storedSheet(
  keys: SheetKeys,
  build: () => Promise<CounselorSheet>
): Promise<CounselorSheet> {
  const [birth, day] = await Promise.all([
    quiet('read', () => cacheGet<string>(keys.birth)),
    quiet('read', () => cacheGet<StoredToday>(keys.today)),
  ])
  if (birth && day?.today) return { birth, today: day.today, unavailable: day.unavailable ?? [] }

  const same = running.get(keys.today)
  if (same) return same
  const work = (async () => {
    const sheet = await build()
    const { today, unavailable, partial } = sheet
    const ttl = (whole: number) => (unavailable.length || partial ? FAILED_TTL_SEC : whole)
    await Promise.all([
      quiet('write', () => cacheSet(keys.birth, sheet.birth, ttl(CACHE_TTL.NATAL_CHART))),
      quiet('write', () => {
        const day: StoredToday = { today, unavailable }
        return cacheSet(keys.today, day, ttl(CACHE_TTL.CALENDAR_DATA))
      }),
    ])
    return sheet
  })()
  running.set(keys.today, work)
  try {
    return await work
  } finally {
    running.delete(keys.today)
  }
}

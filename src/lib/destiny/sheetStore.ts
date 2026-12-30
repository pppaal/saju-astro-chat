/**
 * 계산 원본 표(COUNSELOR_FORM=long · sheet)의 저장 — 한 사람(sheetContext)과 두 사람(coupleSheetStore)이 함께 쓴다.
 *
 * 태어난 부분은 30일, 오늘 부분은 하루. 한쪽이나 표 하나라도 계산하지 못한 글은 60초만 두고 곧 다시 만든다. 한 부분만
 * 없어도 둘을 함께 다시 쓴다 — 같은 입력은 같은 글이라 남아 있던 부분은 그대로다. 꺼낸 글도 있어야 하는 목록과 맞춰
 * 보고, 상했으면 버리고 새로 만든다. 저장소가 읽히지 않아도 만든 글을 돌려준다.
 */
import type { CounselorSheet } from '@/lib/destiny/counselorSheet'
import { failedAt } from '@/lib/destiny/mustTell/failed'
import type { Menu } from '@/lib/destiny/mustTell/menu'
import { gapsIn, newGaps, readableFor } from '@/lib/destiny/rawTables/check'
import { tableNames, wholeSheet, without, type SheetPlan } from '@/lib/destiny/rawTables/whole'
import type { SheetPerson } from '@/lib/destiny/sheetRows'
import { ENGINE_VERSION_TAG } from '@/lib/cache/engineVersions'
import { cacheGet, cacheSet, CACHE_TTL } from '@/lib/cache/redis-cache'
import { logger } from '@/lib/logger'
import { ZIWEI_ENGINE_VERSION } from '@/lib/ziwei'

/**
 * 표의 글이 바뀌면(rawTables · coupleRawTables · sheetRows · sheetWords) 올린다 — CACHE_VERSIONING.md.
 * v2: 뜻을 풀어 쓴 짧은 사실지에서 계산 원본 표로. v3: 한국어 표의 이름 '연주(프로펙션)'를 '프로펙션'으로(사주의
 * 연주와 헷갈렸다), 자미두수 표, 0개로 센 오행이 지지 안에 숨어 있으면 그 말. v4: 유월 표가 월운 표와 같은 날까지. v5:
 * 긴 답의 오늘 부분에 생활의 부분마다 골라 둔 사실과 때(mustTell/menu)가 함께 있다.
 */
export const SHEET_STORE_VERSION = 'v5'
const FAILED_TTL_SEC = 60

export interface SheetKeys {
  birth: string
  today: string
}

/** 자미두수의 표가 든 글인가 — 사주와 점성을 함께 볼 때만이다. */
const withZiwei = ({ saju, astro, ziwei }: { saju: boolean; astro: boolean; ziwei?: boolean }) =>
  !!ziwei && saju && astro
/** 두 부분의 키 — 앞의 넷은 늘 같고, rest 는 그 부분의 글을 가르는 것 전부. */
export function sheetKeys(
  kind: 'one' | 'two',
  lang: 'ko' | 'en',
  sources: { saju: boolean; astro: boolean; ziwei?: boolean; menu?: boolean },
  rest: { birth: readonly string[]; today: readonly string[] }
): SheetKeys {
  const key = (part: keyof SheetKeys) =>
    [
      `counselor:sheet:${kind}:${part}`,
      SHEET_STORE_VERSION,
      ENGINE_VERSION_TAG,
      lang,
      `s${sources.saju ? 1 : 0}${sources.astro ? 1 : 0}${withZiwei(sources) ? `z${ZIWEI_ENGINE_VERSION}` : ''}${sources.menu ? 'm' : ''}`,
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

type StoredToday = Omit<CounselorSheet, 'birth'>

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

/** 저장된 두 부분 — 만들 때 이미 알던 것 말고 더 빠진 것이 있으면 상한 글이라 쓰지 않는다. */
async function stored(keys: SheetKeys, plan: SheetPlan): Promise<CounselorSheet | null> {
  const [birth, day] = await Promise.all([
    cacheGet<string>(keys.birth),
    cacheGet<StoredToday>(keys.today),
  ])
  if (!birth || !day) return null
  const sheet = { birth: String(birth), ...day, today: String(day.today) }
  const { unavailable = [], missing } = sheet
  const on = without(plan.sources, unavailable)
  // 고른 쪽이 모두 꺼진 글은 저장한 적이 없다(그때는 던진다) — 자료 없는 답이 된다.
  if (!on.saju && !on.astro) return null
  const damage = newGaps(gapsIn(plan.needs(on), sheet), missing)
  if (!damage.length) return { ...sheet, unavailable }
  logger.warn('[sheetStore] a damaged copy is made anew', { tables: tableNames(damage) })
  return null
}

/**
 * 고른 사실과 때 — 만들지 못해도 답은 간다. 빠진 표가 있으면 적지 않는다: 없는 표의 자리를 말하게 된다. 고를 날을 다 세지
 * 못한 글은 쓰되 오래 두지 않는다.
 */
async function menuOf(sheet: CounselorSheet, make: MenuMaker | undefined): Promise<Menu> {
  const readable = readableFor(sheet.missing ?? [])
  if (!make || !readable.tell) return { text: '', whole: true }
  try {
    return await make(sheet, readable.ziwei)
  } catch (err) {
    logger.warn('[sheetStore] the facts and times failed', { err: failedAt(err) })
    return { text: '', whole: false }
  }
}
type MenuMaker = (sheet: CounselorSheet, ziwei: boolean) => Promise<Menu>

export async function storedSheet(
  keys: SheetKeys,
  plan: SheetPlan & { menu?: MenuMaker }
): Promise<CounselorSheet> {
  const copy = await quiet('read', () => stored(keys, plan))
  if (copy) return copy

  const same = running.get(keys.today)
  if (same) return same
  const work = (async () => {
    const tables = await wholeSheet(plan)
    const menu = await menuOf(tables, plan.menu)
    const sheet: CounselorSheet = menu.text ? { ...tables, menu: menu.text } : tables
    const { birth, ...day } = sheet
    const ttl = (whole: number) =>
      day.unavailable.length || day.missing || !menu.whole ? FAILED_TTL_SEC : whole
    await Promise.all([
      quiet('write', () => cacheSet(keys.birth, birth, ttl(CACHE_TTL.NATAL_CHART))),
      quiet('write', () => cacheSet(keys.today, day, ttl(CACHE_TTL.CALENDAR_DATA))),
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

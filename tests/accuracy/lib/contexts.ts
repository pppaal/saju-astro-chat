/**
 * Builds the counselor contexts of the reference cases at the pinned instant, through the
 * public entry points the routes call:
 *  - destiny: `ensureCounselorContext(body, userId, lang, sources, now)` (realtime route);
 *  - compat:  `buildCompatCounselorContext({ ..., now, withAstro: true })` (compat route).
 *
 * The clock is injected (`now`), never faked: the builders read the clock only at the route
 * boundary. X8 (determinism) additionally fakes the *system* clock to two different
 * instants (`systemTime`) and requires byte-identical output, which proves no calculation
 * reads the wall clock behind the injected `now`.
 *
 * The caller's test file must run under `@vitest-environment node` with swisseph unmocked.
 * The destiny cache layer runs on its in-memory fallback (no Redis in tests); each build
 * uses its own user id when `fresh` is set so a cache hit cannot mask a rebuild.
 *
 * This is the text of the old form (COUNSELOR_FORM=rules). The raw tables of today's form have their own
 * tests: rawTables and coupleRawTables in tests/accuracy.
 */
import '../../helpers/rulesForm'
import { vi } from 'vitest'
import { CASES, PINNED_NOW, type CompatPerson } from './cases'
import { importSrcIfPresent } from './gates'

export interface CaseContext {
  /** `<birth_data>…</birth_data>` (the cached first user content block). */
  stableContext: string
  /**
   * Everything the cache layer returns for the day (tags added when absent): the part every turn
   * carries, with the day tables and planet lines a question can call for put back in place.
   */
  dailyContext: string
  /** The part of it every turn carries (no tags). */
  everyTurn: string
}

export interface PairContext {
  /** Birth-only blocks (participants, natal core, synastry, composite). */
  stable: string
  /** The `== Timing (one clock: …) ==` block. */
  timing: string
  /** The cached first user content block, with the planet lines a question can call for put back. */
  cachedUserContext: string
  /** The block as the route sends it. */
  everyTurn: string
  /** The viewer clock the Timing block uses. */
  viewerTz: string
}

export interface BuildOpts {
  lang?: 'en' | 'ko'
  sources?: { saju: boolean; astro: boolean }
  now?: Date
  /** Fake the system clock (Date only) to this instant while building (X8). */
  systemTime?: Date
  /** Distinct cache identity, so the build cannot be served from an earlier one. */
  fresh?: string
}

const memo = new Map<string, Promise<unknown>>()

export function wrapDaily(daily: string): string {
  return daily.includes('<daily_context>')
    ? daily
    : `<daily_context>\n${daily.trim()}\n</daily_context>`
}

async function withSystemTime<T>(at: Date | undefined, fn: () => Promise<T>): Promise<T> {
  if (!at) return fn()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(at)
  try {
    return await fn()
  } finally {
    vi.useRealTimers()
  }
}

const keyOf = (kind: string, id: string, o: BuildOpts, now: Date) =>
  [
    kind,
    id,
    o.lang ?? 'en',
    o.sources?.saju ?? true,
    o.sources?.astro ?? true,
    now.toISOString(),
    o.systemTime?.toISOString() ?? '-',
    o.fresh ?? '-',
  ].join('|')

export function buildCaseContext(id: string, opts: BuildOpts = {}): Promise<CaseContext> {
  const now = opts.now ?? PINNED_NOW
  const key = keyOf('destiny', id, opts, now)
  const hit = memo.get(key) as Promise<CaseContext> | undefined
  if (hit) return hit
  const p = (async () => {
    const c = CASES.destiny[id]
    if (!c) throw new Error(`unknown destiny case ${id}`)
    const { ensureCounselorContext } = await import('@/lib/destiny/counselorContextCache')
    const ensure = ensureCounselorContext as unknown as (...a: unknown[]) => Promise<CaseContext>
    const userId = `acc-${id}${opts.fresh ? `-${opts.fresh}` : ''}`
    const r = await withSystemTime(opts.systemTime, () =>
      ensure(
        { ...c.body },
        userId,
        opts.lang ?? 'en',
        opts.sources ?? { saju: true, astro: true },
        now
      )
    )
    const { wholeDaily } = await import('../../helpers/wholeContext')
    const { dayTables, skyDetail } = r as { dayTables?: string; skyDetail?: string }
    const daily = wholeDaily({ daily: r.dailyContext, dayTables, skyDetail })
    return {
      stableContext: r.stableContext,
      dailyContext: wrapDaily(daily),
      everyTurn: r.dailyContext.trim(),
    }
  })()
  memo.set(key, p)
  return p
}

/** Viewer clock of a pair: the route's resolveViewerTimezone(viewer tz, A's birth tz). */
export async function pairViewerTz(id: string): Promise<string> {
  const pair = CASES.compat[id]
  const { resolveViewerTimezone } = await import('@/lib/datetime/resolveTimezone')
  return resolveViewerTimezone(
    { viewerTimezone: pair.userTimezone, birth: { timezone: pair.persons[0].timeZone } },
    { context: 'compatibility-counselor' }
  )
}

/** The person record the compat route receives (zod-validated body.persons[i]). */
const routePerson = (p: CompatPerson) => ({
  name: '',
  date: p.date,
  time: p.time,
  timeUnknown: p.timeUnknown,
  gender: p.gender,
  city: p.city,
  ...(p.latitude !== undefined ? { latitude: p.latitude } : {}),
  ...(p.longitude !== undefined ? { longitude: p.longitude } : {}),
  timeZone: p.timeZone,
  ...(p.relation ? { relation: p.relation } : {}),
})

export function buildPairContext(id: string, opts: BuildOpts = {}): Promise<PairContext> {
  const now = opts.now ?? PINNED_NOW
  const key = keyOf('compat', id, opts, now)
  const hit = memo.get(key) as Promise<PairContext> | undefined
  if (hit) return hit
  const p = (async () => {
    const pair = CASES.compat[id]
    if (!pair) throw new Error(`unknown compat case ${id}`)
    const mod = await importSrcIfPresent('lib/compatibility/compatCounselorContext.ts')
    if (!mod?.buildCompatCounselorContext) {
      throw new Error(
        'src/lib/compatibility/compatCounselorContext.ts has no buildCompatCounselorContext'
      )
    }
    const { buildPersonSeed } = await import('@/app/api/compatibility/counselor/routeSupport')
    const persons = pair.persons.map(routePerson)
    const seeds = persons.map((x) => buildPersonSeed(x as unknown as Record<string, unknown>))
    const viewerTz = await pairViewerTz(id)
    const r = (await withSystemTime(opts.systemTime, () =>
      mod.buildCompatCounselorContext({
        persons,
        seeds,
        viewerTz,
        now,
        lang: opts.lang ?? 'en',
        sources: opts.sources ?? { saju: true, astro: true },
        withAstro: true,
      })
    )) as { stable: string; timing: string; cachedUserContext: string; skyDetail?: string }
    const { wholeCoupleContext } = await import('../../helpers/wholeContext')
    return {
      ...r,
      cachedUserContext: wholeCoupleContext(r),
      everyTurn: r.cachedUserContext,
      viewerTz,
    }
  })()
  memo.set(key, p)
  return p
}

// ─── the request the model receives (X5 shape, X6 tokens) ───

export interface DestinyRequestParts {
  system: string
  /** messages[0] content block 1 (cached): the birth data, then `<daily_context>`. */
  stable: string
  /** messages[0] content block 2: [Age today] + scope line + question. */
  user: string
}

/** The realtime route's first-turn prompt parts for a case (question = placeholder). */
export async function buildDestinyRequest(
  id: string,
  question = 'What does this month look like for me?',
  opts: BuildOpts = {}
): Promise<DestinyRequestParts> {
  const c = CASES.destiny[id]
  const now = opts.now ?? PINNED_NOW
  const sources = opts.sources ?? { saju: true, astro: true }
  const lang = opts.lang ?? 'en'
  const ctx = await buildCaseContext(id, opts)
  const { buildDestinyCounselorPrompt } = await import('@/lib/prompts/destinyCounselorPrompt')
  const { buildAgeLine, buildScopeLine, resolveUserTz } =
    await import('@/lib/destiny/counselorRequest')
  const { resolveBirthTimezone } = await import('@/lib/datetime/resolveTimezone')
  const { getNowInTimezone } = await import('@/lib/datetime/timezone')
  const { currentManAge } = await import('@/lib/datetime/currentAge')
  const { counselorDayAnchor } = await import('@/lib/destiny/counselorContext')
  const b = c.body
  const birthTz = resolveBirthTimezone(
    {
      timezone: b.timezone,
      latitude: b.birthCityUnknown ? undefined : b.latitude,
      longitude: b.birthCityUnknown ? undefined : b.longitude,
    },
    { context: 'counselor/realtime' }
  )
  const day = getNowInTimezone(resolveUserTz({ ...b, timezone: birthTz }), now)
  const [y, m, d] = b.birthDate.split('-').map(Number)
  const age = currentManAge({
    birthYear: y,
    birthMonth: m,
    birthDate: d,
    birthTimeZone: birthTz,
    now: counselorDayAnchor(day, birthTz),
  })
  const ageLine = buildAgeLine(age, sources, lang)
  return {
    system: buildDestinyCounselorPrompt(lang, sources),
    stable: `${ctx.stableContext}\n\n<daily_context>\n${ctx.everyTurn}\n</daily_context>`,
    user: `${ageLine}\n\n${buildScopeLine(sources, lang)}${question}`,
  }
}

export interface CompatRequestParts {
  system: string
  cachedUserContext: string
  user: string
}

/** The compat route's first-turn prompt parts for a pair (question = placeholder). */
export async function buildCompatRequest(
  id: string,
  question = 'When could we move in together?',
  opts: BuildOpts = {}
): Promise<CompatRequestParts> {
  const pair = CASES.compat[id]
  const lang = opts.lang ?? 'en'
  const sources = opts.sources ?? { saju: true, astro: true }
  const ctx = await buildPairContext(id, opts)
  const { buildCompatibilityCounselorPrompt } =
    await import('@/lib/prompts/compatibilityCounselorPrompt')
  const { buildRelationToneBlock } = await import('@/lib/compatibility/counselor/relationConfig')
  const rel = pair.persons[1]?.relation
  return {
    system:
      buildCompatibilityCounselorPrompt(lang, sources) +
      buildRelationToneBlock(rel as never, lang, undefined),
    cachedUserContext: ctx.everyTurn,
    user: question,
  }
}

/**
 * Cross checks X1-X8 (lean-plus PLAN section 7) over the LEAN+ counselor contexts at the
 * pinned instant:
 *
 *  X1  one clock: the same instant prints the same date string in saju and astro rows
 *      (立春 2027 in the Annual line, in the 寅-month MONTHS AHEAD row, the 2027-02-06
 *      annular eclipse row): Seoul cases print 2027-02-04 / 2027-02-07, Los Angeles prints
 *      2027-02-03 / 2027-02-06.
 *  X2  no year-less dates, no inclusive ends (`a~b`, `a..b`, "in orb to", "in force since").
 *  X3  no duplicates: exact keys within and across the in-orb / fast / slow lists, eclipse
 *      rows, MONTHS AHEAD vs the current month, repeated data lines.
 *  X4  no verdict words in data rows (R7 list; compat adds the critic gap-16 words) and no engine
 *      verdict tail on a destiny row: the counselor gets computed facts and weighs them itself.
 *      Every period row carries the elements it brings with their role in this chart (the same
 *      element always in the same role, one balancing element). `## AT A GLANCE` is the year and
 *      month rows indexed by part of life, so each item is checked against its row; `## LOVE YEARS`
 *      lists the engine's ranked years with signs the year table shows.
 *      The compat timing tables carry the same facts per person. The one compat verdict is the
 *      pair's reading (`== Reading (decided in code) ==`: the score line the compatibility page
 *      shows, with the ranked bonds and frictions), so X4 skips that block alone
 *      (`P.withoutCodeDecided`).
 *  X5  the counselor request the routes send: model, no sampling params, effort inside
 *      output_config, `thinking: {type: 'between_tools'}`, last message from the user, the
 *      cached stable block byte-identical across turns and across two days; thinking deltas
 *      never reach the user text.
 *  X6  token budget (ctx-raw/tok.py formula) of system + stable + daily (destiny <= 11600 per
 *      case) and system + cached pair block + first turn (compat <= 15450 per pair).
 *  X7  masking: C (time unknown) prints no ASC/MC/house/hour tokens and no Moon degree
 *      without `~`; B3 (city unknown) prints no houses, angles, Profection or ZR.
 *  X8  determinism: two different system clocks with the same injected `now` produce
 *      byte-identical contexts.
 *
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../helpers/realEphemeris')
const gates = await import('./lib/gates')
const sky = await import('./lib/sky')
const { ELEMENT_OF_STEM, ELEMENT_OF_BRANCH } = await import('./lib/sajuRef')
const { CASES, DESTINY_IDS, COMPAT_IDS, PINNED_NOW } = await import('./lib/cases')
const ctxLib = await import('./lib/contexts')
const P = await import('./lib/parseLeanPlus')

const run = gates.LEAN_PLUS_DESTINY ? describeRealEphemeris : describe.skip
const runCompat = gates.LEAN_PLUS_COMPAT ? describeRealEphemeris : describe.skip

const DAY_MS = 86_400_000
const STEMS = P.STEMS
const LICHUN_2027_NEAR = Date.parse('2027-02-04T00:00:00Z')
const ANNULAR_2027 = Date.parse('2027-02-06T15:59:35Z')

/** R7 verdict words (data rows only). */
const VERDICT_R7 =
  /\b(good|bad|lucky|unlucky|auspicious|inauspicious|favou?rable|unfavou?rable|strong match|magnetic(?: pull)?|harmonious|blessing|blessed|danger(?:ous)?|opportunit(?:y|ies)|pressure|fortunate|unfortunate|challenging|supportive|beneficial|harmful|positive|negative|ideal|worst|best)\b/i
/** critic gap 16: compat verdict fields that must not come back in the new rows. */
const VERDICT_GAP16 = /\b(bond|friction|balanced|strongest|weakest)\b|\(this year:/i
/**
 * Technical saju classifications that share a word with the lists above: the day-master
 * strength band (`weak, own element in the branches · 5-band: balanced`) is a computed label, not a verdict.
 */
const stripTechnical = (s: string) =>
  s
    .replace(/\b(?:weak|strong|balanced), own element (?:not )?in the branches/g, '')
    .replace(/5-band:\s*[\w-]+/g, '')

const dataLines = (block: string) =>
  block
    .split('\n')
    .filter((l) => l.trim() && !/^<\/?\w+>$/.test(l.trim()))
    // the LEGEND explains notation; it is prompt-like text, not a data row
    .filter((l, i, all) => {
      const legendAt = all.findIndex((x) => x.trim() === '## LEGEND')
      const legendEnd =
        legendAt < 0 ? -1 : all.findIndex((x, j) => j > legendAt && /^(##|<\/)/.test(x.trim()))
      return legendAt < 0 || i < legendAt || (legendEnd >= 0 && i >= legendEnd)
    })

async function destiny(id: string) {
  const ctx = await ctxLib.buildCaseContext(id)
  return {
    ctx,
    d: P.parseDestiny(ctx.stableContext, ctx.dailyContext),
    body: CASES.destiny[id].body,
  }
}

// ─── X1 ───
run('X1 one clock: the same instant prints the same date string in saju and astro rows', () => {
  for (const id of DESTINY_IDS) {
    it(id, async () => {
      const { d, body } = await destiny(id)
      const tz = d.clockTz!
      expect(tz, 'clock tz in the header').toBe(body.timezone)
      const lichun = sky.crossingMs('Sun', 315, LICHUN_2027_NEAR, 3)
      const lichunYmd = sky.ymdIn(lichun, tz)
      const annularYmd = sky.ymdIn(ANNULAR_2027, tz)
      // saju rows
      expect(d.annual!.next!.from).toBe(lichunYmd)
      const yinRow = d.monthsAhead.find((r) => r.pillar[1] === '寅')
      expect(yinRow, '寅 month row').toBeTruthy()
      expect(yinRow!.ymd).toBe(lichunYmd)
      // astro rows
      const ecl = d.eclipses.find((e) => e.kind === 'annular solar')
      expect(ecl, 'annular eclipse row').toBeTruthy()
      expect(ecl!.ymd).toBe(annularYmd)
      // the literal values (a wrong zone on either side shows up here)
      const seoul = tz === 'Asia/Seoul'
      expect(lichunYmd).toBe(seoul ? '2027-02-04' : '2027-02-03')
      expect(annularYmd).toBe(seoul ? '2027-02-07' : '2027-02-06')
      // header today and the first DAILY row read the same clock
      expect(d.today).toBe(sky.ymdIn(PINNED_NOW.getTime(), tz))
      expect(d.daily[0].ymd).toBe(d.today)
    })
  }
})

// ─── X2 / X3 / X4 ───
run('X2-X4 destiny: full dates, no duplicates, no verdict words', () => {
  for (const id of DESTINY_IDS) {
    describe(id, () => {
      it('X2: every date has a year; periods end with the next start, not an inclusive end', async () => {
        const { ctx } = await destiny(id)
        const all = `${ctx.stableContext}\n${ctx.dailyContext}`
        expect(P.bareShortDates(all)).toEqual([])
        // R2 everywhere but the blocks whose header defines the range (`A~B = from A through B`, LIFE
        // MAP `from~through`): those carry full dates on both ends and say what the range means; the
        // rest keep 'from' · 'next … from'.
        const rest = P.withoutRangeBlocks(all)
        expect(P.inclusiveEnds(rest)).toEqual([])
        expect(rest.match(/~\s?\d{4}-\d{2}-\d{2}/g) ?? [], 'approximate (~) dates').toEqual([])
        const spans = P.rangeBlockSpans(P.withoutPicked(all))
        // (LIFE MAP rows open with the cycle's ages, `33~42`)
        const spanRe =
          /^(?:(?:now|지금|\d{4}-\d{2}-\d{2})~(?:past )?\d{4}-\d{2}-\d{2}|\d{1,3}~\d{1,3})$/
        expect(
          spans.filter((x) => !spanRe.test(x)),
          'ranges in the A~B blocks are full dates'
        ).toEqual([])
        // the picked times: the same full dates, plus the years that were looked at (`2027~2036`)
        const pickedRe = /^(?:\d{4}-\d{2}-\d{2}~\d{4}-\d{2}-\d{2}|\d{4}~\d{4}):?$/
        expect(
          P.rangeBlockSpans(all).filter((x) => !spanRe.test(x) && !pickedRe.test(x)),
          'ranges in the picked times are full dates or years'
        ).toEqual([])
        expect(P.fullDates(ctx.dailyContext).length).toBeGreaterThan(40)
      })

      it('X3: no duplicated exact, eclipse, month or data row', async () => {
        const { ctx, d } = await destiny(id)
        expect(P.duplicates(P.exactKeys(d.fastExacts)), 'fast exacts').toEqual([])
        expect(P.duplicates(P.exactKeys(d.slowExacts)), 'slow exacts').toEqual([])
        // an exact printed on an in-orb row is not repeated in the fast/slow lists
        const inOrb = new Set(P.exactKeys(d.transits))
        const repeated = [...P.exactKeys(d.fastExacts), ...P.exactKeys(d.slowExacts)].filter((k) =>
          inOrb.has(k)
        )
        expect(repeated, 'exacts repeated from in-orb rows').toEqual([])
        expect(P.duplicates(d.eclipses.map((e) => `${e.ymd}|${e.kind}`)), 'eclipses').toEqual([])
        expect(P.duplicates(d.monthsAhead.map((r) => r.ymd)), 'month rows').toEqual([])
        expect(
          d.monthsAhead.some((r) => r.ymd === d.monthly!.from),
          'current month repeated'
        ).toBe(false)
        expect(d.stationLines, 'stations line').toBeLessThanOrEqual(1)
        expect(
          P.duplicates(d.stations.map((s) => `${s.body}|${s.kind}|${s.ymd}`)),
          'stations'
        ).toEqual([])
        expect(P.duplicates(d.daily.map((r) => r.ymd)), 'DAILY rows').toEqual([])
        const lines = dataLines(`${ctx.stableContext}\n${ctx.dailyContext}`).map((l) => l.trim())
        expect(P.duplicates(lines.filter((l) => l.length > 12)), 'repeated data lines').toEqual([])
      })

      it('X4: no verdict words and no engine verdict tail in the data rows', async () => {
        const { ctx } = await destiny(id)
        const lines = dataLines(P.withoutPicked(`${ctx.stableContext}\n${ctx.dailyContext}`))
        const hits = lines
          .map((l) => [l, VERDICT_R7.exec(stripTechnical(l))?.[0]] as const)
          .filter(([, w]) => w)
          .map(([l, w]) => `${w}: ${l.trim()}`)
        expect(hits).toEqual([])
        expect(lines.map(P.verdictOf).filter(Boolean)).toEqual([])
      })

      it('X4: every month and day row carries its elements, each in one role for this chart', async () => {
        const { d } = await destiny(id)
        expect(d.monthsAhead.length).toBeGreaterThan(0)
        expect(d.daily.length).toBeGreaterThan(0)
        const roles = new Map<string, Set<string>>()
        for (const r of [...d.monthsAhead, ...d.daily]) {
          expect(r.elements, r.raw).not.toBeNull()
          const pair = P.elementPair(r.elements!)
          expect(
            pair.map((x) => x.element),
            r.raw
          ).toEqual([ELEMENT_OF_STEM[r.pillar[0]], ELEMENT_OF_BRANCH[r.pillar[1]]])
          for (const { element, role } of pair)
            roles.set(element, (roles.get(element) ?? new Set()).add(role))
        }
        for (const [el, seen] of roles) expect([...seen], el).toHaveLength(1)
        const balancing = [...roles].filter(([, seen]) => seen.has('balancing')).map(([el]) => el)
        expect(balancing).toHaveLength(1)
        // the 寅 row (the saju year turn) is tagged as Ipchun, never as Lunar New Year
        const yin = d.monthsAhead.filter((r) => r.pillar[1] === '寅')
        expect(yin.map((r) => r.ipchun)).toEqual(yin.map(() => true))
        expect(d.monthsAhead.filter((r) => r.ipchun).length).toBe(yin.length)
      })

      it('X4: AT A GLANCE indexes the year and month rows by part of life, item by item', async () => {
        const { ctx, d, body } = await destiny(id)
        const g = P.areaIndex(ctx.dailyContext)
        expect(g, 'AT A GLANCE block').not.toBeNull()
        expect([...g!.areas.keys()]).toEqual([
          'love and people (day branch)',
          'work (month pillar)',
          'home and family (year pillar)',
        ])
        const nowRow = ctx.dailyContext.split('\n').find((l) => /^\s+month \S{2}: /.test(l))!
        const months = [
          {
            ymd: d.monthly!.from,
            tenGods: /\(([^)]*)\)/.exec(d.monthly!.raw)?.[1] ?? '',
            relations: P.periodFacts(nowRow.slice(nowRow.indexOf(': ') + 2)).relations,
          },
          ...d.monthsAhead.map((r) => ({
            ymd: r.ymd,
            tenGods: r.tenGods ?? '',
            relations: r.sameAsAnnual ? d.annual!.next!.relations! : r.relations,
          })),
        ]
        const star =
          body.gender === 'female'
            ? /\b(Direct Officer|Seven Killings)\b/
            : /\b(Direct|Indirect) Wealth\b/
        // the relation tokens of a row that touch one natal pillar, without the pillar word and
        // the missing-third note; void sits on no pillar, a day-stem tie is the self's, not love's
        const touching = (relations: string, pillar: 'day' | 'month' | 'year') =>
          relations
            .split(' · ')
            .map((t) => t.replace(/ \(\S+ (?:absent|not in [^)]*)\)$/, ''))
            .flatMap((t) => {
              const m = /^(\S+ [a-z,-]+) ([a-z,]+)( \(.*\))?$/.exec(t)
              if (!m || t.startsWith('void ') || !m[2].split(',').includes(pillar)) return []
              if (pillar === 'day' && [...STEMS].includes(t[0])) return []
              return [/ trine$/.test(m[1]) ? t : m[1]]
            })
        const areas = [
          ['love and people (day branch)', 'day'],
          ['work (month pillar)', 'month'],
          ['home and family (year pillar)', 'year'],
        ] as const
        for (const [head, pillar] of areas) {
          const { items } = g!.areas.get(head)!
          const monthItems = items.filter((x) => x.start)
          const want = months
            .map((m, i) => ({
              start: m.ymd,
              end: months[i + 1] ? sky.addDaysYmd(months[i + 1].ymd, -1) : null,
              now: i === 0,
              facts: [
                ...touching(m.relations, pillar),
                ...(pillar === 'day' && star.test(m.tenGods) ? ['partner star'] : []),
              ].sort(),
            }))
            .filter((m) => m.facts.length)
          expect(
            monthItems.map((x) => ({
              start: x.start,
              end: x.start === months.at(-1)!.ymd ? null : x.end,
              now: x.now,
              facts: [...x.facts].sort(),
            })),
            head
          ).toEqual(want)
          // the coming saju year, when it touches this part of life, from its own row
          const year = items.filter((x) => !x.start)
          const nextYear = touching(d.annual!.next!.relations!, pillar)
          if (nextYear.length) {
            expect(
              year.map((x) => x.key),
              head
            ).toEqual([`year ${d.annual!.next!.year}`])
            for (const f of nextYear) expect(year[0].facts, head).toContain(f)
          } else for (const x of year) expect(x.facts, head).toEqual(['partner star'])
        }
      })

      it('X4: LOVE YEARS lists future adult years whose signs the year table shows', async () => {
        const { ctx, d } = await destiny(id)
        const ranks = P.loveYears(ctx.dailyContext)
        expect(ranks.length).toBeGreaterThan(0)
        expect(ranks.map((r) => r.rank)).toEqual(ranks.map((_, i) => i + 1))
        const table = P.section(ctx.stableContext, 'YEAR TABLE')
        for (const r of ranks) {
          expect(r.tie, `rank ${r.rank}`).toBe(r.years.length > 1)
          for (const y of r.years) {
            expect(y.year >= d.annual!.year && y.age >= 18, `${y.year}`).toBe(true)
            const row = table.find((l) => l.startsWith(`${y.year} `))
            expect(row, `${y.year}`).toBeTruthy()
            const { loveSigns } = P.periodFacts(
              row!.slice(row!.indexOf(': ') + 2).replace(/ · J\d.*$/, '')
            )
            const houseSigns = y.signs.filter((s) => /^(Jupiter|Saturn) in the \dth/.test(s))
            expect(y.signs.filter((s) => !houseSigns.includes(s)).sort(), row).toEqual(
              [...loveSigns].sort()
            )
          }
        }
      })
    })
  }
})

// ─── X5 ───
interface CapturedBody {
  model: string
  temperature?: number
  top_p?: number
  top_k?: number
  output_config?: { effort?: string }
  thinking?: { type: string }
  system: Array<{ type: string; text: string; cache_control?: unknown }>
  messages: Array<{
    role: string
    content: string | Array<{ type: string; text: string; cache_control?: unknown }>
  }>
}

const SSE = [
  {
    type: 'message_start',
    message: {
      usage: { input_tokens: 10, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
    },
  },
  { type: 'content_block_start', index: 0, content_block: { type: 'thinking', thinking: '' } },
  {
    type: 'content_block_delta',
    index: 0,
    delta: { type: 'thinking_delta', thinking: 'PRIVATE-THINKING-TEXT' },
  },
  { type: 'content_block_delta', index: 0, delta: { type: 'signature_delta', signature: 'sig' } },
  { type: 'content_block_stop', index: 0 },
  { type: 'content_block_start', index: 1, content_block: { type: 'text', text: '' } },
  { type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text: 'Visible answer.' } },
  { type: 'content_block_stop', index: 1 },
  { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 5 } },
  { type: 'message_stop' },
]
  .map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`)
  .join('')

function sseResponse(): Response {
  const bytes = new TextEncoder().encode(SSE)
  return new Response(
    new ReadableStream({
      start(c) {
        c.enqueue(bytes)
        c.close()
      },
    }),
    { status: 200, headers: { 'content-type': 'text/event-stream' } }
  )
}

async function drain(s: ReadableStream<string>): Promise<string> {
  const r = s.getReader()
  let out = ''
  for (;;) {
    const { done, value } = await r.read()
    if (done) return out
    out += value
  }
}

function useCapturedFetch() {
  const bodies: CapturedBody[] = []
  const saved = process.env.ANTHROPIC_API_KEY
  beforeAll(() => {
    process.env.ANTHROPIC_API_KEY = 'test-placeholder-key'
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: unknown, init?: { body?: string }) => {
        bodies.push(JSON.parse(String(init?.body)))
        return sseResponse()
      })
    )
  })
  afterAll(() => {
    vi.unstubAllGlobals()
    if (saved === undefined) delete process.env.ANTHROPIC_API_KEY
    else process.env.ANTHROPIC_API_KEY = saved
  })
  return bodies
}

function expectCounselorShape(b: CapturedBody) {
  expect(b.model).toBe('claude-opus-5-6')
  expect(b).not.toHaveProperty('temperature')
  expect(b).not.toHaveProperty('top_p')
  expect(b).not.toHaveProperty('top_k')
  expect(b.output_config?.effort, 'effort inside output_config').toMatch(/^(low|medium|high)$/)
  expect(b).not.toHaveProperty('effort')
  expect(b).not.toHaveProperty('thinking')
  expect(b.messages[b.messages.length - 1].role, 'last message (no assistant prefill)').toBe('user')
  expect(b.system[0].cache_control, 'system block cached').toBeTruthy()
}

const firstBlock = (b: CapturedBody) => {
  const c = b.messages[0].content
  if (typeof c === 'string') throw new Error('first user message has no cached block')
  return c[0]
}

run('X5 destiny: the Sonnet 5.5 request and the cached stable block', () => {
  const bodies = useCapturedFetch()
  const ID = 'D_seoul_late_zi'

  it('turn 1 and turn 2 send the same stable bytes; day 2 rebuilds the same stable bytes', async () => {
    const { callClaudeStream } = await import('@/lib/llm/claude')
    const t1 = await ctxLib.buildDestinyRequest(ID)
    const text1 = await drain(
      await callClaudeStream({
        systemPrompt: t1.system,
        userPrompt: t1.user,
        cachedUserContext: t1.stable,
        feature: 'counselor.realtime',
        maxTokens: 3500,
        temperature: 0.7,
        label: 'accuracy-x5',
      })
    )
    // thinking deltas never reach the user
    expect(text1).toBe('Visible answer.')
    expect(text1).not.toContain('PRIVATE')

    const t2 = await ctxLib.buildDestinyRequest(ID, 'And next month?')
    await drain(
      await callClaudeStream({
        systemPrompt: t2.system,
        userPrompt: t2.user,
        cachedUserContext: t2.stable,
        priorTurns: [
          { role: 'user', content: 'What does this month look like for me?' },
          { role: 'assistant', content: text1 },
        ],
        feature: 'counselor.realtime',
        maxTokens: 3500,
        temperature: 0.7,
        label: 'accuracy-x5',
      })
    )
    expect(bodies.length).toBe(2)
    for (const b of bodies) expectCounselorShape(b)
    const [b1, b2] = bodies
    expect(firstBlock(b1).text).toBe(t1.stable)
    expect(firstBlock(b1).cache_control, 'stable block cached').toBeTruthy()
    expect(firstBlock(b2).text, 'stable bytes, turn 2').toBe(firstBlock(b1).text)
    expect(b2.system[0].text, 'system bytes, turn 2').toBe(b1.system[0].text)
    // the per-day block follows the birth data in the same cached block; the tables a question
    // calls for are not in it
    expect(firstBlock(b1).text).toMatch(/<\/birth_data>\n\n<daily_context>\n/)
    expect(firstBlock(b1).text).not.toMatch(/^## DAILY/m)

    // two days: a rebuild (fresh cache identity) at now + 1 day keeps the stable bytes
    const day2 = await ctxLib.buildCaseContext(ID, {
      now: new Date(PINNED_NOW.getTime() + DAY_MS),
      fresh: 'day2',
    })
    expect(t1.stable.startsWith(`${day2.stableContext}\n\n`), 'stable bytes, day 2').toBe(true)
    const today2 = P.parseDestiny(day2.stableContext, day2.dailyContext).today
    expect(today2).toBe(
      sky.addDaysYmd(
        P.parseDestiny(day2.stableContext, (await ctxLib.buildCaseContext(ID)).dailyContext).today!,
        1
      )
    )
  })
})

runCompat('X5 compat: the Sonnet 5.5 request and the cached pair block', () => {
  const bodies = useCapturedFetch()
  const ID = COMPAT_IDS[0]

  it('turn 1 / turn 2 / day 2 keep the cached pair block bytes', async () => {
    const { callClaudeStream } = await import('@/lib/llm/claude')
    const t1 = await ctxLib.buildCompatRequest(ID)
    const text = await drain(
      await callClaudeStream({
        systemPrompt: t1.system,
        userPrompt: t1.user,
        cachedUserContext: t1.cachedUserContext,
        feature: 'compatibility.counselor',
        maxTokens: 6500,
        label: 'accuracy-x5-compat',
      })
    )
    expect(text).toBe('Visible answer.')
    await drain(
      await callClaudeStream({
        systemPrompt: t1.system,
        userPrompt: 'And after that?',
        cachedUserContext: t1.cachedUserContext,
        priorTurns: [
          { role: 'user', content: t1.user },
          { role: 'assistant', content: text },
        ],
        feature: 'compatibility.counselor',
        maxTokens: 6500,
        label: 'accuracy-x5-compat',
      })
    )
    for (const b of bodies) expectCounselorShape(b)
    expect(firstBlock(bodies[1]).text).toBe(firstBlock(bodies[0]).text)
    const day2 = await ctxLib.buildPairContext(ID, {
      now: new Date(PINNED_NOW.getTime() + DAY_MS),
      fresh: 'day2',
    })
    expect(day2.stable, 'birth-only blocks, day 2').toBe((await ctxLib.buildPairContext(ID)).stable)
  })
})

// ─── X6 ───
/**
 * The budget covers what the context builders control, as ctx-raw/tok.py measured it:
 * system + stable + `<daily_context>` as every turn carries it. The route adds a fixed ~80-token tail on the first
 * turn ([Age today] + scope line + the question); that full figure is reported alongside.
 * 5600 → 5900: DAILY grew from 8 to 14 day rows to match the 14-day fast-exact horizon
 * (grade fix F1, +6 rows ≈ +215 tokens, accepted by the blind-grade review), plus a few short
 * prompt rules. No row was dropped to fit.
 * 5900 → 6100: the system prompt gained the plain-words answer rules (open in everyday words,
 * one term per paragraph, spoken dates) and the source-aware rules (both-mode day rule pairs an
 * astrology day signal, stem/code-name rules agree with the never-output list). After trimming
 * duplicate wording the both-sources EN prompt is ≈ +170 tokens over 5900-era (D_seoul_late_zi
 * 6057). Context rows are unchanged, and the system block is prompt-cached.
 * 6100 → 6250: the F+ voice (eight principles with reasons, three made-up worked examples per
 * source mode, five reading-check lines) replaced the fixed answer template, the word caps and
 * the citation-per-sentence rule. The both-sources EN system prompt went from ≈2410 to ≈2580
 * tokens (+170; D_seoul_late_zi 6057 → 6227, A 6029, B3 5908, C 5830). Context rows are
 * unchanged, and the system block is prompt-cached, so per-answer cost barely moves.
 * 6250 → 7450: the F+ round-1 fixes (all three source modes failed "easy" and had two small
 * wrong facts each). Plain-words lines (no aspect names or house numbers, pillars named by what
 * they mean, at most four dates a year, the answer first even with feeling), no copied example
 * lead-ins, and eight more reading checks (transit hits a planet not a house, the 14-day
 * fast-exact window, read a day's whole row, no invented month shape or next-cycle label, the
 * hardest contact inside a "best" stretch, ~ points as likely). The both-sources EN system
 * prompt went from ≈2580 to ≈3750 tokens (D_seoul_late_zi 6227 → 7393, A 7195, B3 7075,
 * C 6996). Context rows are unchanged and the system block is prompt-cached.
 * 7450 → 7950: the F+ round-2 fixes (saju-only had six small wrong facts and one breakup-sounding
 * line, astro-only two small wrong facts). Reading checks only where the data needs them: a
 * relation is a size of friction, not an event; a stretch is calm only when every daily row is
 * clean, nothing past the last row; "the only day" needs a reason no other row shares; the
 * sharpest days include every day-master clash; void months never "open widest"; partner
 * months first; no "hottest time of year"; "your" on the natal planet only; two rows on one
 * natal planet both named. Plus a signing/job-move timing line in the care block. The
 * both-sources EN system prompt went from ≈3750 to ≈4250 tokens (D_seoul_late_zi 7393 → 7899,
 * A 7701, B3 7581, C 7502). Context rows are unchanged and the system block is prompt-cached.
 * 7950 → 8200: the F+ round-3 fixes (saju-only had five small wrong facts; both and astro-only
 * passed with one each, and all three showed round-2 rules recited inside replies). Most lines
 * replace the wording replies recited ("I can't promise", "the decision stays yours", "I'd guess",
 * the bracketed hidden-stem hedge, the echo disclaimer, "the core element would change"). The rest
 * are reading checks for the facts that slipped: a midnight day-pillar change flips yin/yang and
 * changes the element only when the stems differ; a timing picture follows the period's element;
 * every hardest day is named in any answer; "the only day" is checked against every row and
 * pillar; the opening picture keeps its season; no comparison with unprinted periods; the decade's
 * hardest natal tie; a stretch label must fit every daily row; an eclipse is "on" a point only for
 * a conjunction; signing windows stay clear of every Mercury retrograde; "the quiet part of the
 * year" is checked like "the best"; the examples' own pictures and phrases are marked as taken.
 * The both-sources EN system prompt went from ≈4250 to ≈4520 tokens (D_seoul_late_zi 7899 → 8169,
 * A 7971, B3 7851, C 7772). Context rows are unchanged and the system block is prompt-cached.
 * 8200 → 8500: the second blind round on the V2 prompt (chat10). The V2 prompt had brought the
 * cases down to A 7770, B3 7649, C 7487, D 7944; the judges then found the model merging months
 * with different verdicts, easing a hard stretch where one signal let up, picking void months to
 * start something and a harm day as "the best day". The engine now does that grouping itself:
 * `## AT A GLANCE` (runs of months by verdict, each part of life, partner signs, void tails,
 * ≈250–370 tokens) and a verdict on every DAILY row (reasons on today/tomorrow only, ≈80), plus
 * ≈110 tokens of prompt lines that point at them (A 8253, B3 8180, C 7943, D_seoul_late_zi 8441).
 * 8500 → 8800: the third blind round on the V2 prompt (chat10 r3). The judges found a slow planet's
 * weight "lifting" on the day one of its contacts left orb (Saturn on the day it reached Venus;
 * Pluto "until early February" with two more exact hits), hard months eased where one month let
 * up, and ten-god labels read as a verdict. The engine now carries the data instead of more prompt
 * rules: a heavy-runs block (each slow body's whole run of hard contacts, ≈60–110 tokens), every
 * exact date and the leave-orb day on today's strongest contact, full-date A~B ranges plus a
 * year-by-year line and hard stretches at a glance (≈60–90), the ten-year cycle's own verdict, the
 * birth season on the day-master line, and three LEGEND lines; the EN prompt stayed inside its char
 * ceilings (A 8590, B3 8540, C 8256, D_seoul_late_zi 8741).
 * 8800 → 9150: the fourth blind round on the V2 prompt (chat10 r5). The judges found "your saju
 * agrees" where the saju month split by part of life, a light-warm month inside a pressing stretch
 * called "warm and easy", a job move recommended for months with no work help in a steady year,
 * one contact's peak date given for another, and a list of the prickliest days that skipped a
 * day-pillar clash. Again the engine carries it rather than more prompt rules: the year's reasons
 * (or "nothing helps or pushes against it"), pressing-month tails and no-help spans on each part of
 * life, the slow planets' heavy runs on love, work and home beside the saju months (both sources
 * only, ≈40–110 tokens), a next-14-days line (≈40–80), each point's first exact date in the heavy
 * runs, plain names for a planet opposite the ASC or MC, and two LEGEND lines (≈70). The EN prompt
 * got shorter (the day-turn rule now points at the data's plain line) and stays inside its char
 * ceilings (A 8844, B3 8732, C 8520, D_seoul_late_zi 9102).
 * 9150 → 10400: answer style C ("chat with reasons"), which the owner picked from three styles on
 * phone screenshots. Every chart claim now carries a short source tag in parentheses, so the
 * prompt gained the tag rules per source mode (what a tag may hold, the sentence stands without
 * it, no data-pointing words, degrees or ISO dates in it), the bold one-line answer, key phrases
 * and tiny headings with their blank lines, the full-reading flow, and the four date checks from
 * the style-C fact check (a range is one row's range, a part of life keeps its own sky start and
 * end and a peak is not a start, a no-help span beside a recommended window, a relation tag copies
 * its own row). The examples were rewritten with tags and a heading. The both-sources EN system
 * prompt went from ≈4030 to ≈5240 tokens (+1209); the engine side adds only each point's peak
 * date to the per-area sky items (≈+25). A 10083, B3 9959, C 9747, D_seoul_late_zi 10335. The
 * system block is prompt-cached, so per-answer cost moves far less than the total.
 * 10400 → 10800: the second style-C fact check. Most of its date errors were to-dos placed in a month
 * the answer never flagged (a love talk inside love friction, "this week" inside a pressing month, a
 * first date in a pressing partner-sign month) and hard stretches rebuilt from the month runs, plus
 * two KO geometry slips on unlabelled sky contacts. The engine now writes the lines to copy: an act
 * part per love/work/home (warm, not pressing, no friction from the year, with the slow planets over
 * it, ≈+25–60), now on the item that holds the current month (≈+10), the whole stretch on each month
 * run inside one (≈+0–70), the month the next 14 days fall in (≈+9), the aspect on every heavy-run
 * and sky contact (≈+90–130) and the legend for them (≈+85). The prompt gained the matching rules (a
 * stretch from first to last date, a to-do's date from act or a good day, this week's month said in
 * the same sentence, a relation tag on the month whose row has it: ≈+155 tokens on both-sources EN).
 * A 10501, B3 10419, D_seoul_late_zi 10746.
 * 10800 → 10900: "walk me through my whole life" had no answer shape of its own, so it took the full
 * reading's shape, closed on the coming year and left whole decades out. The prompt now has that
 * shape (LIFE MAP cycle by cycle, with ages, years, what each gives and asks). A 10824,
 * D_seoul_late_zi 10776.
 * 10900 → 11200: one paragraph for people under 18 (≈+265 tokens, the same in every source mode). It
 * stays in for adults too, because an age can also come up in the chat. Context rows are unchanged and
 * the system block is prompt-cached. A 11136, D_seoul_late_zi 11088.
 * 11200 → 11300: a year asked about is split with no month left out, each part with its reason and
 * hard side, and the void is weighed with the rest. A 11220.
 * 11300 → 11600: the rules say the chart's reason beside each main point again, in plain words (they
 * had hidden it), with the date, length and whole-year rules, and the worked example shows them
 * (≈+580 tokens of system prompt; before it A 10845, D_seoul_late_zi 10883). Each contact of a slow
 * run prints its own span (≈+30–100). A 11485, D_seoul_late_zi 11561.
 * 11600 → 9650: a turn carries the day tables and the planet lines only when its question calls for
 * them, and the year table is printed fifteen years ahead. A 9444, D_seoul_late_zi 9548.
 */
const DESTINY_BUDGET = 9650
run(`X6 destiny token budget (system + stable + daily) <= ${DESTINY_BUDGET}`, () => {
  for (const id of DESTINY_IDS) {
    it(id, async () => {
      const r = await ctxLib.buildDestinyRequest(id)
      const tokens = P.estimateTokens(r.system + r.stable)
      const firstTurn = P.estimateTokens(r.system + r.stable + r.user)
      expect(
        tokens,
        `${id}: ${tokens} tokens (first turn incl. route tail ${firstTurn})`
      ).toBeLessThanOrEqual(DESTINY_BUDGET)
      expect(firstTurn - tokens, 'route tail').toBeLessThan(150)
    })
  }
})

/**
 * 7000 → 9000: the rich couple counselor. The pair block now opens with the code-decided reading
 * (verdict, top bonds and frictions, the both-systems line: ≈320–400 tokens) and carries the
 * COUPLE YEARS table (one row per saju year, ten back to thirty ahead, plus its summary lines:
 * ≈1,190–1,250), and the raw months-ahead rows became COUPLE MONTHS with the couple tags (≈480,
 * about what they replaced). The both-sources EN system prompt is the rich prompt (≈3,180 tokens,
 * close to the old rule sheet). P1 8817, P2 8558. The pair block is prompt-cached.
 * 9000 → 15000: the couple tables carry facts instead of tags. A row used to say `both-` or `clear`;
 * now each person has a half with ten gods, the elements it brings and their role in that chart, the
 * natal relations, love signs and slow planets, the row form of the destiny side, plus the legend for
 * it, both people's ten-year cycles over the table and the ranked love years. COUPLE YEARS went from
 * ≈1,200 to ≈5,000–5,500 tokens (41 rows, two halves each) and COUPLE MONTHS from ≈480 to ≈1,600.
 * The system prompt gained the weighing order and the years-ahead shape (≈+420). P1 14845, P2 14108.
 * COUPLE YEARS sits in the part that changes only with the saju year, all of it prompt-cached.
 * 15000 → 15300: the same paragraph for couples, friends and family only (≈+250 tokens). The rows of
 * two adults are unchanged. P1 15160, P2 14423.
 * 15300 → 15450: the ten-gods cross line says who does what to whom (an answer had it the wrong way
 * round), and a month that is hard for one of the two is named by itself. P1 15377.
 * (No change since: a shorter prompt had brought P1 to 13726; the reasons and the couple's own worked
 * example bring it to 14657, P2 13716.)
 * 15450 → 11850: the planet lines go only with a question about planets, and COUPLE YEARS is printed
 * fifteen years ahead (26 rows). P1 11734, P2 11279.
 */
const COMPAT_BUDGET = 11850
runCompat(
  `X6 compat token budget (system + cached pair block + first turn) <= ${COMPAT_BUDGET}`,
  () => {
    for (const id of COMPAT_IDS) {
      it(id, async () => {
        const r = await ctxLib.buildCompatRequest(id)
        const tokens = P.estimateTokens(r.system + r.cachedUserContext + r.user)
        expect(tokens, `${id}: ${tokens} tokens`).toBeLessThanOrEqual(COMPAT_BUDGET)
      })
    }
  }
)

// ─── X7 ───
run('X7 masking', () => {
  it('C (time unknown): no hour pillar, ASC/MC, houses, hour relations; the Moon only as a ~ range', async () => {
    const { ctx, d } = await destiny('C_seoul_time_unknown')
    const lines = dataLines(`${ctx.stableContext}\n${ctx.dailyContext}`).filter(
      (l) => !l.startsWith('# ')
    )
    const all = lines.join('\n')
    expect(d.natalPillars.hour ?? null).toBeNull()
    expect(all).not.toMatch(/\b(ASC|MC|Vertex|Fortune)\b/)
    expect(all).not.toMatch(/\bH\d{1,2}\b|eclipse@H/)
    expect(
      all.match(/\b\w+ \w+ (?:year|month|day)?,?hour\b/g) ?? [],
      'hour relation tokens'
    ).toEqual([])
    expect(d.profection, 'Profection needs the ASC').toBeNull()
    expect(d.zr, 'ZR needs the ASC').toBeNull()
    // natal Moon: only the Moon~ range (with its noon value) and ~Moon targets
    // (the today's-planets line names the sky's own Moon sign and phase — not the natal Moon)
    const skyMoon = /^today's planets \(\d{4}-\d{2}-\d{2}\): Moon in \w+/
    for (const l of lines.filter(
      (x) =>
        /\bMoon\b/.test(x.replace(skyMoon, '')) &&
        !/Moon\(t\)/.test(x.replace(/~Moon|Moon~|P-Moon~?/g, ''))
    )) {
      const rest = l.replace(skyMoon, '').replace(/~Moon|Moon~|P-Moon~?|Moon\(t\)/g, '')
      expect(rest, l).not.toMatch(/\bMoon\b/)
    }
    for (const t of [...d.transits, ...d.fastExacts, ...d.slowExacts].filter(
      (x) => x.target === 'Moon'
    ))
      expect(t.targetVaries, t.raw).toBe(true)
    for (const e of d.eclipses)
      for (const c of e.contacts)
        if (c.target.replace('~', '') === 'Moon') expect(c.target, e.raw).toBe('~Moon')
    expect(d.progression ?? '').toMatch(/P-Moon~/)
  })

  it('B3 (city unknown): no houses, angles, Profection, ZR', async () => {
    const { ctx, d } = await destiny('B3_la_city_unknown')
    const all = dataLines(`${ctx.stableContext}\n${ctx.dailyContext}`)
      .filter((l) => !l.startsWith('# '))
      .join('\n')
    expect(all).not.toMatch(/\b(ASC|MC|Vertex|Fortune)\b/)
    expect(all).not.toMatch(/\bH\d{1,2}\b|eclipse@H/)
    expect(d.profection).toBeNull()
    expect(d.zr).toBeNull()
  })

  it('A and D (time and place known) keep houses, Profection and ZR (the masks are not global)', async () => {
    for (const id of ['A_seoul_known', 'D_seoul_late_zi']) {
      const { d } = await destiny(id)
      expect(d.profection, id).not.toBeNull()
      expect(d.zr, id).not.toBeNull()
      expect(d.natalPillars.hour, id).toMatch(/^[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]$/)
    }
  })
})

// ─── X8 ───
run('X8 determinism: two system clocks, same injected now, byte-identical contexts', () => {
  for (const id of DESTINY_IDS) {
    it(id, async () => {
      const a = await ctxLib.buildCaseContext(id, {
        systemTime: new Date('2031-03-03T12:00:00Z'),
        fresh: 'x8a',
      })
      const b = await ctxLib.buildCaseContext(id, {
        systemTime: new Date('2019-07-01T00:00:00Z'),
        fresh: 'x8b',
      })
      expect(a.stableContext).toBe(b.stableContext)
      expect(a.dailyContext).toBe(b.dailyContext)
      const base = await ctxLib.buildCaseContext(id)
      expect(a.dailyContext).toBe(base.dailyContext)
    })
  }
})

runCompat('X1-X4, X7, X8 compat', () => {
  for (const id of COMPAT_IDS) {
    describe(id, () => {
      it('X1: one viewer clock for saju and astro rows', async () => {
        const ctx = await ctxLib.buildPairContext(id)
        const c = P.parseCompat(ctx.cachedUserContext)
        expect(c.clockTz).toBe(ctx.viewerTz)
        expect(c.today).toBe(sky.ymdIn(PINNED_NOW.getTime(), ctx.viewerTz))
        const lichunYmd = sky.ymdIn(sky.crossingMs('Sun', 315, LICHUN_2027_NEAR, 3), ctx.viewerTz)
        const yin = c.coupleMonths.rows.find((r) => r.pillar[1] === '寅')
        expect(yin, 'COUPLE MONTHS 寅 row').toBeTruthy()
        expect(yin!.key).toBe(lichunYmd)
        if (c.annual?.next) expect(c.annual.next.from).toBe(lichunYmd)
        const ecl = c.eclipses.find((e) => e.kind === 'annular solar')
        expect(ecl, 'annular eclipse row').toBeTruthy()
        expect(ecl!.ymd).toBe(sky.ymdIn(ANNULAR_2027, ctx.viewerTz))
      })

      it('X2/X3: full dates, no duplicates', async () => {
        const ctx = await ctxLib.buildPairContext(id)
        const c = P.parseCompat(ctx.cachedUserContext)
        expect(P.bareShortDates(ctx.cachedUserContext)).toEqual([])
        expect(P.inclusiveEnds(P.withoutRangeBlocks(ctx.cachedUserContext))).toEqual([])
        // in the couple tables: full dates (cycles, month spans), saju years (year spans) or ages
        expect(
          P.rangeBlockSpans(ctx.cachedUserContext).filter(
            (x) => !/^(?:\d{4}-\d{2}-\d{2}~\d{4}-\d{2}-\d{2}|\d{4}~\d{4}|\d{1,2}~\d{1,3})$/.test(x)
          ),
          'ranges in the couple tables'
        ).toEqual([])
        expect(P.duplicates(P.exactKeys(c.slow.A)), 'A slow').toEqual([])
        expect(P.duplicates(P.exactKeys(c.slow.B)), 'B slow').toEqual([])
        expect(P.duplicates(c.coupleMonths.rows.map((r) => r.key))).toEqual([])
        expect(P.duplicates(c.coupleYears.rows.map((r) => r.key))).toEqual([])
        expect(P.duplicates(c.eclipses.map((e) => `${e.ymd}|${e.kind}`))).toEqual([])
        expect(c.stationLines).toBeLessThanOrEqual(1)
      })

      it('X4: no verdict words (R7 + gap 16) and no engine verdict tail in the pair data', async () => {
        const ctx = await ctxLib.buildPairContext(id)
        const lines = dataLines(P.withoutPicked(P.withoutCodeDecided(ctx.cachedUserContext)))
        // the couple tables are part of what is scanned
        expect(lines.some((l) => l.startsWith('== COUPLE YEARS'))).toBe(true)
        expect(lines.some((l) => l.startsWith('== COUPLE MONTHS'))).toBe(true)
        const hits = lines
          // the couple tables open with their own legend (destiny keeps it under ## LEGEND): it says
          // what a role is ("helper = … does it good"), which grades no period
          .filter((l) => !/^- (?:ten gods|elements|relations|love signs): /.test(l))
          .map((l) => stripTechnical(l))
          .filter((l) => VERDICT_R7.test(l) || VERDICT_GAP16.test(l))
        expect(hits).toEqual([])
        expect(lines.map((l) => P.verdictOf(l)).filter(Boolean)).toEqual([])
      })

      it('X8: two system clocks, same now, byte-identical pair context', async () => {
        const a = await ctxLib.buildPairContext(id, {
          systemTime: new Date('2031-03-03T12:00:00Z'),
          fresh: 'x8a',
        })
        const b = await ctxLib.buildPairContext(id, {
          systemTime: new Date('2019-07-01T00:00:00Z'),
          fresh: 'x8b',
        })
        expect(a.cachedUserContext).toBe(b.cachedUserContext)
      })
    })
  }

  it('X7: P2 person A (time and city unknown) has no ASC sign, houses or hour pillar; Moon as ~ range', async () => {
    const ctx = await ctxLib.buildPairContext('P2')
    const c = P.parseCompat(ctx.cachedUserContext)
    const a = c.natalCore.A!
    expect(a, 'natal core A').toBeTruthy()
    expect(a.asc === null || a.asc === 'unknown', a.raw).toBe(true)
    expect(a.hourUnknown, a.raw).toBe(true)
    expect(a.moon.varies, a.raw).toBe(true)
    expect(a.moon.range, a.raw).not.toBeNull()
    for (const t of c.slow.A.filter((x) => x.target === 'Moon'))
      expect(t.targetVaries, t.raw).toBe(true)
    for (const e of c.eclipses)
      expect(e.sides?.Araw ?? '', e.raw).not.toMatch(/eclipse@H|\bH\d{1,2}\b/)
  })
})

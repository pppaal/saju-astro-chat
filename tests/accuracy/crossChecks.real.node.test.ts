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
 *  X4  no verdict words in data rows (R7 list; compat adds the critic gap-16 words), outside
 *      the engine's own year/month judgment tails `[pressing: a jolt in …]` (V2: the engine
 *      grades the relations in code so the model does not have to). Those tails are checked
 *      instead: every MONTHS AHEAD row carries one, and a clash or break on the day pillar
 *      always reads `pressing`. `## AT A GLANCE` (chat10) is the same verdicts regrouped by the
 *      engine, so it is checked against the month rows instead: each month falls in a run of its
 *      own tone, `weak for new starts` sits on exactly the void months, and partner signs are the
 *      months whose ten gods hold the partner star. DAILY rows carry a day verdict too. The rich
 *      counselor's code-decided blocks (destiny LIFE MAP / YEAR TABLE, the compat
 *      `== … (decided in code) ==` blocks) are verdicts graded in code with `from~through`
 *      ranges their headers define, so X2's R2 and X4 skip them (`P.withoutCodeDecided`); X2
 *      still requires full dates there.
 *  X5  the counselor request the routes send: model, no sampling params, effort inside
 *      output_config, `thinking: {type: 'between_tools'}`, last message from the user, the
 *      cached stable block byte-identical across turns and across two days; thinking deltas
 *      never reach the user text.
 *  X6  token budget (ctx-raw/tok.py formula) of system + stable + daily (destiny <= 10800 per
 *      case) and system + cached pair block + first turn (compat <= 9000 per pair).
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
const { CASES, DESTINY_IDS, COMPAT_IDS, PINNED_NOW } = await import('./lib/cases')
const ctxLib = await import('./lib/contexts')
const P = await import('./lib/parseLeanPlus')

const run = gates.LEAN_PLUS_DESTINY ? describeRealEphemeris : describe.skip
const runCompat = gates.LEAN_PLUS_COMPAT ? describeRealEphemeris : describe.skip

const DAY_MS = 86_400_000
const LICHUN_2027_NEAR = Date.parse('2027-02-04T00:00:00Z')
const ANNULAR_2027 = Date.parse('2027-02-06T15:59:35Z')

/** R7 verdict words (data rows only). */
const VERDICT_R7 =
  /\b(good|bad|lucky|unlucky|auspicious|inauspicious|favou?rable|unfavou?rable|strong match|magnetic(?: pull)?|harmonious|blessing|blessed|danger(?:ous)?|opportunit(?:y|ies)|pressure|fortunate|unfortunate|challenging|supportive|beneficial|harmful|positive|negative|ideal|worst|best)\b/i
/** critic gap 16: compat verdict fields that must not come back in the new rows. */
const VERDICT_GAP16 = /\b(bond|friction|balanced|strongest|weakest)\b|\(this year:/i
/**
 * Technical saju classifications that share a word with the lists above: the day-master
 * strength band (`weak rooted · 5-band: balanced`) is a computed label, not a verdict.
 */
const stripTechnical = (s: string) =>
  s
    .replace(/\b(?:weak|strong|balanced)\s+(?:rooted|rootless)\b/g, '')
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
        // R2 everywhere but the two blocks whose header defines `A~B = from A through B` (chat10 r3:
        // the judges' misreads came from year-less and open-ended dates, so those blocks carry full
        // dates on both ends and say what the range means; the rest keep 'from' · 'next … from').
        const rest = P.withoutRangeBlocks(P.withoutCodeDecided(all))
        expect(P.inclusiveEnds(rest)).toEqual([])
        expect(
          P.inclusiveEnds(P.codeDecidedBlocks(all)).filter(
            (x) => !/^\d{4}-\d{2}-\d{2}~\d{4}-\d{2}-\d{2}$/.test(x)
          ),
          'code-decided ranges are full dates'
        ).toEqual([])
        expect(rest.match(/~\s?\d{4}-\d{2}-\d{2}/g) ?? [], 'approximate (~) dates').toEqual([])
        const spans = P.rangeBlockSpans(all)
        const spanRe = /^(?:now|지금|\d{4}-\d{2}-\d{2})~(?:past )?\d{4}-\d{2}-\d{2}$/
        expect(
          spans.filter((x) => !spanRe.test(x)),
          'ranges in the A~B blocks are full dates'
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

      it('X4: no verdict words in the data rows (the engine verdict tails aside)', async () => {
        const { ctx } = await destiny(id)
        // AT A GLANCE is the engine's own regrouped verdicts (checked by the next test)
        const glance = new Set(P.glance(ctx.dailyContext)?.lines.map((l) => l.trim()) ?? [])
        const hits = dataLines(P.withoutCodeDecided(`${ctx.stableContext}\n${ctx.dailyContext}`))
          .filter((l) => !glance.has(l.trim()))
          .map((l) => [l, VERDICT_R7.exec(stripTechnical(P.stripVerdict(l)))?.[0]] as const)
          .filter(([, w]) => w)
          .map(([l, w]) => `${w}: ${l.trim()}`)
        expect(hits).toEqual([])
      })

      it('X4: every MONTHS AHEAD row carries the engine verdict; a day-pillar clash/break is pressing', async () => {
        const { d } = await destiny(id)
        expect(d.monthsAhead.length).toBeGreaterThan(0)
        for (const r of d.monthsAhead) {
          expect(r.verdict, r.raw).not.toBeNull()
          if (r.sameAsAnnual) continue
          const dayHit = [...r.relations.matchAll(/(\S+) ([a-z,-]+) ([a-z,]+)/g)].some(
            ([, , kinds, pillars]) =>
              /\b(clash|break)\b/.test(kinds) && pillars.split(',').includes('day')
          )
          if (dayHit) expect(r.verdict!.tone, r.raw).toBe('pressing')
          // steady = no relation to weigh; only the void note may follow
          if (r.verdict!.tone === 'steady')
            expect(r.verdict!.reasons ?? 'weak for new starts', r.raw).toBe('weak for new starts')
        }
        // the 寅 row (the saju year turn) is tagged as Ipchun, never as Lunar New Year
        const yin = d.monthsAhead.filter((r) => r.pillar[1] === '寅')
        expect(yin.map((r) => r.ipchun)).toEqual(yin.map(() => true))
        expect(d.monthsAhead.filter((r) => r.ipchun).length).toBe(yin.length)
        // every DAILY row carries the day verdict; reasons only on the today/tomorrow rows
        expect(d.daily.length).toBeGreaterThan(0)
        for (const r of d.daily) {
          expect(r.verdict, r.raw).not.toBeNull()
          if (!r.today && !r.tomorrow)
            expect(r.verdict!.reasons ?? 'weak for new starts', r.raw).toBe('weak for new starts')
        }
      })

      it('X4: AT A GLANCE regroups the month verdicts (years, runs, hard stretches, void tails, partner signs)', async () => {
        const { ctx, d, body } = await destiny(id)
        const g = P.glance(ctx.dailyContext)
        expect(g, 'AT A GLANCE block').not.toBeNull()
        const months = [
          {
            ymd: d.monthly!.from,
            tenGods: /\(([^)]*)\)/.exec(d.monthly!.raw)?.[1] ?? '',
            v: P.verdictOf(d.monthly!.raw),
          },
          ...d.monthsAhead.map((r) => ({ ymd: r.ymd, tenGods: r.tenGods ?? '', v: r.verdict })),
        ]
        const starts = months.map((m) => m.ymd)
        // runs: in order, alternating tones, back to back (A~B, then the day after B), each from a
        // printed month to the day before the next one, the first one now
        const runs = g!.runs
        const runLine = g!.lines.find((l) => /^(month by month|달마다):/.test(l.trim()))!
        expect(runs[0], runLine).toMatchObject({ start: d.monthly!.from, now: true })
        runs.slice(1).forEach((r, i) => {
          expect(r.tone, runLine).not.toBe(runs[i].tone)
          expect(r.start, runLine).toBe(sky.addDaysYmd(runs[i].end, 1))
        })
        for (const r of runs) expect(starts, r.start).toContain(r.start)
        const lastEnd = runs.at(-1)!.end
        // a range covers whole printed months: from a month start through the day before another
        const inRange = (it: { start?: string; end?: string }) => {
          expect(starts, `${it.start}~${it.end}`).toContain(it.start)
          if (it.end !== lastEnd)
            expect(starts, `${it.start}~${it.end}`).toContain(sky.addDaysYmd(it.end!, 1))
          return months.filter((m) => m.ymd >= it.start! && m.ymd <= it.end!)
        }
        for (const r of runs)
          for (const m of inRange(r)) expect(m.v!.tone, `${m.ymd} in ${runLine}`).toBe(r.tone)
        // years: the coming saju year from its Ipchun, with the verdict printed on the annual line
        for (const y of g!.years) {
          expect(y.start, `${y.year}`).toBe(d.monthsAhead.find((r) => r.ipchun)?.ymd ?? y.start)
          expect(y.end > y.start, `${y.year}`).toBe(true)
        }
        // hard stretches: pressing months, an easier month joined only between two pressing ones,
        // at least two pressing months; every pressing pair of neighbours sits inside one
        const pressing = (ymd: string) => months.find((m) => m.ymd === ymd)!.v!.tone === 'pressing'
        for (const st of g!.stretches) {
          const ms = inRange(st)
          expect(pressing(ms[0].ymd) && pressing(ms.at(-1)!.ymd), `${st.start}~${st.end}`).toBe(
            true
          )
          expect(ms.filter((m) => pressing(m.ymd)).length).toBeGreaterThanOrEqual(2)
          expect(
            ms.filter((m) => !pressing(m.ymd)).map((m) => m.ymd),
            `${st.start}~${st.end}`
          ).toEqual(st.between)
          ms.forEach((m, i) => {
            if (i && !pressing(m.ymd)) expect(pressing(ms[i - 1].ymd), m.ymd).toBe(true)
          })
        }
        months.forEach((m, i) => {
          if (i && pressing(m.ymd) && pressing(months[i - 1].ymd))
            expect(
              g!.stretches.some((st) => st.start <= months[i - 1].ymd && m.ymd <= st.end),
              m.ymd
            ).toBe(true)
        })
        // weak for new starts: exactly the void months, on the warmth/mixed columns and partner signs
        const weak = new Set(
          months.filter((m) => /weak for new starts/.test(m.v!.reasons ?? '')).map((m) => m.ymd)
        )
        const monthItems = (xs: P.GlanceItem[] = []) =>
          xs.filter((x) => x.start).flatMap((x) => inRange(x).map((m) => ({ ...x, key: m.ymd })))
        for (const [area, byMark] of g!.areas) {
          for (const it of monthItems(byMark.friction))
            expect(it.weak, `${area} ${it.key}`).toBe(false)
          for (const mark of ['mixed', 'warmth'])
            for (const it of monthItems(byMark[mark]))
              expect(it.weak, `${area} ${mark} ${it.key}`).toBe(weak.has(it.key))
        }
        for (const it of monthItems(g!.partner)) expect(it.weak, it.key).toBe(weak.has(it.key))
        // pressing month: exactly the pressing months, on the warmth/mixed columns and partner signs
        // (4th blind round: light warmth in a pressing month was read as a warm, easy window)
        for (const [area, byMark] of g!.areas) {
          for (const it of monthItems(byMark.friction))
            expect(it.pressing, `${area} ${it.key}`).toBe(false)
          for (const mark of ['mixed', 'warmth'])
            for (const it of monthItems(byMark[mark]))
              expect(it.pressing, `${area} ${mark} ${it.key}`).toBe(pressing(it.key))
          // no help: three or more months in a row with no warmth or mixed item for that part of
          // life (a year item counts for the months it covers), never overlapping one
          const helpItems = [...(byMark.mixed ?? []), ...(byMark.warmth ?? [])]
          const helped = (ymd: string) =>
            helpItems.some((h) =>
              h.start
                ? h.start <= ymd && ymd <= h.end!
                : g!.years.some((y) => `year ${y.year}` === h.key && y.start <= ymd && ymd <= y.end)
            )
          for (const gap of byMark.none ?? []) {
            const ms = inRange(gap)
            expect(ms.length, `${area} no help ${gap.key}`).toBeGreaterThanOrEqual(3)
            for (const m of ms) expect(helped(m.ymd), `${area} no help ${m.ymd}`).toBe(false)
          }
        }
        for (const it of monthItems(g!.partner))
          expect(it.pressing, `partner ${it.key}`).toBe(pressing(it.key))
        // act (style C fact check: to-dos were dated in a month with friction for that part of life
        // or in a pressing month): love, work and home each list exactly their warm months that are
        // not pressing and get no friction from a year, weak on the void months, or say none
        const cur = d.monthly!.from
        const inYear = (key: string, ymd: string) =>
          g!.years.some((y) => `year ${y.year}` === key && y.start <= ymd && ymd <= y.end)
        for (const area of ['love and people', 'work', 'home and family']) {
          const byMark = g!.areas.get(area)
          expect(byMark, area).toBeDefined()
          const warm = new Set(monthItems(byMark!.warmth).map((x) => x.key))
          const yearFriction = (byMark!.friction ?? []).filter((x) => !x.start)
          const want = months
            .filter((m) => warm.has(m.ymd) && !pressing(m.ymd))
            .filter((m) => !yearFriction.some((f) => inYear(f.key, m.ymd)))
            .map((m) => m.ymd)
          const acts = monthItems(byMark!.act)
          expect(
            acts.map((x) => x.key),
            `${area} act`
          ).toEqual(want)
          expect(!!byMark!.actNone, `${area} act none`).toBe(want.length === 0)
          for (const it of acts) expect(it.weak, `${area} act ${it.key}`).toBe(weak.has(it.key))
        }
        // now: an item is tagged now exactly when its range holds the current month
        for (const [area, byMark] of g!.areas)
          for (const mark of ['friction', 'mixed', 'warmth', 'act'])
            for (const it of (byMark[mark] ?? []).filter((x) => x.start))
              expect(it.now, `${area} ${mark} ${it.key}`).toBe(it.start! <= cur && cur <= it.end!)
        // the next days' head names the month they start in
        expect(g!.daysMonth ?? '', 'next days month').toMatch(
          new RegExp(`^${months[0].v!.tone} month through ${sky.addDaysYmd(months[1].ymd, -1)}`)
        )
        // year by year carries the year's reasons (or says nothing helps or pushes)
        for (const y of g!.years) expect(y.reasons.length, `${y.year}`).toBeGreaterThan(0)
        // next 14 days: exactly the supportive and pressing DAILY rows from the viewer's today
        const fromToday = d.daily.slice(
          Math.max(
            0,
            d.daily.findIndex((r) => r.today)
          )
        )
        const dayTone = (t: string) =>
          fromToday.filter((r) => r.verdict!.tone === t).map((r) => r.ymd)
        const toneWord = (t: string) => g!.days.filter((x) => x.tone === t).map((x) => x.ymd)
        expect(toneWord('supportive'), 'supportive days').toEqual(dayTone('supportive'))
        expect(toneWord('pressing'), 'pressing days').toEqual(dayTone('pressing'))
        // partner signs: the months whose stem or branch ten god is the partner star, and the
        // current ten-year cycle when its pillar carries it
        const star =
          body.gender === 'female'
            ? /\b(Direct Officer|Seven Killings)\b/
            : /\b(Direct|Indirect) Wealth\b/
        expect(monthItems(g!.partner).map((x) => x.key)).toEqual(
          months.filter((m) => star.test(m.tenGods)).map((m) => m.ymd)
        )
        const daeunNow = /\(now ([^)]*)\)/.exec(
          ctx.dailyContext.split('\n').find((l) => l.startsWith('daeun: ')) ?? ''
        )?.[1]
        if (daeunNow !== undefined) expect(!!g!.decadePartner, daeunNow).toBe(star.test(daeunNow))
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

function expectSonnet55Shape(b: CapturedBody) {
  expect(b.model).toBe('claude-sonnet-5-5')
  expect(b).not.toHaveProperty('temperature')
  expect(b).not.toHaveProperty('top_p')
  expect(b).not.toHaveProperty('top_k')
  expect(b.output_config?.effort, 'effort inside output_config').toMatch(/^(low|medium|high)$/)
  expect(b).not.toHaveProperty('effort')
  expect(b.thinking).toEqual({ type: 'between_tools' })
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
    for (const b of bodies) expectSonnet55Shape(b)
    const [b1, b2] = bodies
    expect(firstBlock(b1).text).toBe(t1.stable)
    expect(firstBlock(b1).cache_control, 'stable block cached').toBeTruthy()
    expect(firstBlock(b2).text, 'stable bytes, turn 2').toBe(firstBlock(b1).text)
    expect(b2.system[0].text, 'system bytes, turn 2').toBe(b1.system[0].text)
    // the per-day block rides in the last user message, outside the cached prefix
    expect(JSON.stringify(b1.messages[0].content)).toContain('<daily_context>')
    expect(firstBlock(b1).text).not.toContain('<daily_context>')

    // two days: a rebuild (fresh cache identity) at now + 1 day keeps the stable bytes
    const day2 = await ctxLib.buildCaseContext(ID, {
      now: new Date(PINNED_NOW.getTime() + DAY_MS),
      fresh: 'day2',
    })
    expect(day2.stableContext, 'stable bytes, day 2').toBe(t1.stable)
    const today2 = P.parseDestiny(day2.stableContext, day2.dailyContext).today
    expect(today2).toBe(
      sky.addDaysYmd(
        P.parseDestiny(t1.stable, (await ctxLib.buildCaseContext(ID)).dailyContext).today!,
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
    for (const b of bodies) expectSonnet55Shape(b)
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
 * system + stable + `<daily_context>`. The route adds a fixed ~80-token tail on the first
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
 */
const DESTINY_BUDGET = 10800
run(`X6 destiny token budget (system + stable + daily) <= ${DESTINY_BUDGET}`, () => {
  for (const id of DESTINY_IDS) {
    it(id, async () => {
      const r = await ctxLib.buildDestinyRequest(id)
      const daily = (await ctxLib.buildCaseContext(id)).dailyContext
      const tokens = P.estimateTokens(r.system + r.stable + daily)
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
 */
const COMPAT_BUDGET = 9000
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
    // (the today's-sky line names the sky's own Moon sign and phase — not the natal Moon)
    const skyMoon = /^today's sky \(\d{4}-\d{2}-\d{2}\): Moon in \w+/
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
        const yin = c.coupleMonths.find((r) => r.pillar[1] === '寅')
        expect(yin, 'COUPLE MONTHS 寅 row').toBeTruthy()
        expect(yin!.ymd).toBe(lichunYmd)
        if (c.annual?.next) expect(c.annual.next.from).toBe(lichunYmd)
        const ecl = c.eclipses.find((e) => e.kind === 'annular solar')
        expect(ecl, 'annular eclipse row').toBeTruthy()
        expect(ecl!.ymd).toBe(sky.ymdIn(ANNULAR_2027, ctx.viewerTz))
      })

      it('X2/X3: full dates, no duplicates', async () => {
        const ctx = await ctxLib.buildPairContext(id)
        const c = P.parseCompat(ctx.cachedUserContext)
        expect(P.bareShortDates(ctx.cachedUserContext)).toEqual([])
        expect(P.inclusiveEnds(P.withoutCodeDecided(ctx.cachedUserContext))).toEqual([])
        expect(
          P.inclusiveEnds(P.codeDecidedBlocks(ctx.cachedUserContext)).filter(
            (x) => !/^\d{4}-\d{2}-\d{2}~\d{4}-\d{2}-\d{2}$/.test(x)
          ),
          'code-decided ranges are full dates'
        ).toEqual([])
        expect(P.duplicates(P.exactKeys(c.slow.A)), 'A slow').toEqual([])
        expect(P.duplicates(P.exactKeys(c.slow.B)), 'B slow').toEqual([])
        expect(P.duplicates(c.coupleMonths.map((r) => r.ymd))).toEqual([])
        expect(P.duplicates(c.eclipses.map((e) => `${e.ymd}|${e.kind}`))).toEqual([])
        expect(c.stationLines).toBeLessThanOrEqual(1)
      })

      it('X4: no verdict words (R7 + gap 16) in the pair data', async () => {
        const ctx = await ctxLib.buildPairContext(id)
        const hits = dataLines(P.withoutCodeDecided(ctx.cachedUserContext))
          .map((l) => stripTechnical(l))
          .filter((l) => VERDICT_R7.test(l) || VERDICT_GAP16.test(l))
        expect(hits).toEqual([])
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

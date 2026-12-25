/**
 * '계산이 고른 때'(pickedTimes) 는 표가 말하는 것만 말한다 — 무작위 200명(씨앗 고정)의 상담 데이터에서
 *  - 고른 줄의 나이 · 날짜 · 해 · 간지가 저마다 자기 표(평생 표 · 해마다 · 앞으로 몇 달 · 연애의 해)에 있고,
 *  - 표의 글만 읽어 다시 센 점수(tests/helpers/pickedBlock.ts — 엔진 코드를 쓰지 않는다)로 고르면 같은 때가 나온다,
 *  - 동점 · 공망 · 문턱을 못 넘은 때의 말이 점수와 맞는다,
 *  - 영어와 한국어가 같은 때를 말하고, 영어에 한글이 없고, 시 같은 말과 옛 라벨이 없다,
 *  - 좋다 · 힘들다는 말은 이 블록에만 있다.
 */
import { describe, expect, it } from 'vitest'
import { buildDestinyContext } from '@/lib/destiny/counselorContext'
import { ENGINE_LABELS, labelHit } from '../../helpers/engineLabels'
import {
  JUDGED_WORDS,
  PICKED_HEAD,
  cutPicked,
  pickedParts,
  recount,
  tableRows,
  type Counted,
} from '../../helpers/pickedBlock'
import { poeticHit } from '../../helpers/poeticWords'

const PEOPLE = 200
/** 달의 연애 신호 무게 — 연애의 해와 같은 규칙(배우자 십성 · 일지 합 3, 도화 1). */
const LOVE_WEIGHT: Record<string, number> = {
  'partner star': 3,
  'seat union': 3,
  'peach blossom': 1,
  'seat clash': 0,
}
const SAJU = { saju: true, astro: false }
const CITIES = [
  ['Asia/Seoul', 37.5665, 126.978],
  ['America/New_York', 40.7128, -74.006],
  ['America/Los_Angeles', 34.0522, -118.2437],
  ['Europe/London', 51.5074, -0.1278],
  ['Australia/Sydney', -33.8688, 151.2093],
] as const

/** 씨앗 하나로 늘 같은 200명(mulberry32). */
function randomPeople(count: number, seed: number) {
  let s = seed
  const rnd = () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const int = (lo: number, hi: number) => lo + Math.floor(rnd() * (hi - lo + 1))
  const two = (n: number) => String(n).padStart(2, '0')
  return Array.from({ length: count }, () => {
    const [timezone, latitude, longitude] = CITIES[int(0, CITIES.length - 1)]
    const birthTimeUnknown = rnd() < 0.2
    return {
      birth: {
        birthDate: `${int(1945, 2016)}-${two(int(1, 12))}-${two(int(1, 28))}`,
        birthTime: birthTimeUnknown ? '12:00' : `${two(int(0, 23))}:${two(int(0, 59))}`,
        birthTimeUnknown,
        gender: rnd() < 0.5 ? ('male' as const) : ('female' as const),
        timezone,
        latitude,
        longitude,
      },
      // 새해 첫날과 입춘 사이도 들게 아무 날이나.
      now: new Date(Date.UTC(int(2026, 2030), int(0, 11), int(1, 28), 12)),
    }
  })
}

const addDay = (ymd: string, n: number) =>
  new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)
const DAY = /\d{4}-\d{2}-\d{2}/g
const daysLeft = (today: string, through: string) =>
  (Date.parse(through) - Date.parse(today)) / 86_400_000

interface Month extends Counted {
  from: string
  through: string
  now: boolean
}

/** 표 셋을 글에서 읽는다. */
function readTables(stable: string, daily: string) {
  const cycles = tableRows(stable, '## LIFE MAP')
    .filter((r) => /^\d+~\d+ /.test(r))
    .map((r) => {
      const [, age, from] = /^(\d+)~\d+ (\S+)~/.exec(r)!
      return { age: Number(age), from, ...recount(r) }
    })
  const years = tableRows(stable, '## YEAR TABLE')
    .filter((r) => /^\d{4} /.test(r))
    .map((r) => {
      const [, year, age] = /^(\d{4}) \S+ (\d+)/.exec(r)!
      return { year: Number(year), age: Number(age), ...recount(r) }
    })
  const months: Month[] = tableRows(daily, '## MONTHS AHEAD')
    .filter((r) => /^\d{4}-/.test(r))
    .map((r) => {
      const [, from, through] = /^(\S{10})~(\S{10}) /.exec(r)!
      return { from, through, now: false, ...recount(r) }
    })
  // 이번 달은 TIMING 에 있다 — 십성은 'Monthly' 줄, 오행과 관계는 'month' 줄.
  const head = /^Monthly (\S+ \([^)]+\)) from (\S{10}).*? · next \S+.*? from (\S{10})/m.exec(daily)!
  const facts = /^ {2}month \S+: (.*)$/m.exec(daily)![1]
  months.unshift({
    from: head[2],
    through: addDay(head[3], -1),
    now: true,
    ...recount(`${head[1]}: ${facts}`),
  })
  // '같은 관계는 위의 그 해와 같음'으로 줄인 달은 공망도 그 줄에 있다 — 공망은 지지로 정해진다.
  const voids = new Set([...(stable + daily).matchAll(/· void (.) /g)].map((m) => m[1]))
  for (const m of months) m.isVoid ||= voids.has(m.pillar[1])
  const love = tableRows(daily, '## LOVE YEARS').filter((r) => r.startsWith('rank '))
  const annual =
    /^Annual (\d{4}) \S+ \([^)]+\) from (\S{10}).*? · next (\d{4}) \S+ \([^)]+\) from (\S{10})/m
  const [, , thisFrom, , nextFrom] = annual.exec(daily)!
  const thisYear = Number(annual.exec(daily)![1])
  return { cycles, years, months, love, thisYear, thisFrom, nextFrom }
}

/** 규칙대로 고르기 — 문턱(±2)을 넘은 것 가운데 n 개, 없으면 가운데 것들 중 하나. 점수, 그다음 가까운 순. */
function choose<T>(
  items: T[],
  score: (t: T) => number,
  near: (t: T) => number | string,
  n: number
) {
  const over = items.filter((x) => score(x) >= 2)
  const pool = over.length ? over : items.filter((x) => score(x) > -2)
  const sorted = [...pool].sort((a, b) => score(b) - score(a) || (near(a) < near(b) ? -1 : 1))
  const want = over.length ? n : 1
  const top = sorted.filter((x) => score(x) === score(sorted[0])).length
  const picks = sorted.slice(0, want === 1 && top === 2 ? 2 : want)
  const last = picks.at(-1)
  return {
    clear: over.length > 0,
    picks,
    tied: last ? sorted.filter((x) => score(x) === score(last)).length > picks.length : false,
  }
}

/** 동점을 싣지 못했다고 밝히는 말. */
const NAMED_TIE = /scores? the same|equal (?:years|times)|tied with the one above/
const worse = (role: number, money: number) => role < 0 || (role === 0 && money <= -2)
/** '돈 걱정'이라고 적어도 되는 때 — 그 돈(재성)이 짐이 되는 오행이거나, 한신인데 돈의 셈이 힘든 쪽. */
const moneyWorry = (c: Counted) =>
  c.gods.some((g) => /Wealth$/.test(g.god) && g.god !== 'Rob Wealth' && worse(g.role, c.money))

describe('the picked times say what the tables say', () => {
  it(`${PEOPLE} random people: every pick stands in its table and is the one the scores give`, async () => {
    const seen = {
      void: 0,
      tied: 0,
      notClear: 0,
      minors: 0,
      now: 0,
      past: 0,
      worry: 0,
      sooner: 0,
      turning: 0,
      touchy: 0,
    }
    for (const { birth, now } of randomPeople(PEOPLE, 20261224)) {
      const who = `${JSON.stringify(birth)} ${now.toISOString()}`
      const { stable, daily } = await buildDestinyContext(birth, now, 'en', undefined, SAJU)
      const ko = await buildDestinyContext(birth, now, 'ko', undefined, SAJU)
      const { block, rest } = cutPicked(daily, 'en')
      const koBlock = cutPicked(ko.daily, 'ko').block
      const t = readTables(stable, rest)
      const today = /^# Today: (\S{10})/m.exec(daily)![1]
      const parts = pickedParts(block)

      // 날짜는 모두 표에 있는 날이다(끝날은 다음 시작의 전날).
      const known = new Set([
        ...(stable + rest).match(DAY)!,
        ...t.months.flatMap((m) => [m.from, m.through]),
        addDay(t.nextFrom, -1),
      ])
      const yearEnd = /\((?:\S{10})~(\S{10}), turns \d+\), the coming year/.exec(block)?.[1]
      for (const d of block.match(DAY) ?? [])
        expect(known.has(d) || d === yearEnd, `${d} · ${who}`).toBe(true)

      // ── 10년씩: 표의 칸 그대로, 순서대로. 이름은 18~80세 칸의 점수에서.
      const cycles = parts.get('Ten years at a time')!
      expect(cycles, who).toHaveLength(t.cycles.length)
      const named = t.cycles.filter((c) => c.age >= 18 && c.age <= 80)
      const most = Math.max(...named.map((c) => c.all))
      const least = Math.min(...named.map((c) => c.all))
      cycles.forEach((row, i) => {
        const c = t.cycles[i]
        expect(row, who).toContain(`from age ${c.age} (about ${c.from}), `)
        expect(row, who).toContain(`[${c.pillar}${c.isVoid ? ', void' : ''}]`)
        expect(row.includes('For preparing and finishing, not for starting'), who).toBe(c.isVoid)
        const label = row.slice(row.indexOf('), ') + 3, row.indexOf(': '))
        const best =
          /ten years when more goes their way|(?<!ahead, )a little easier than the others|easier than the others already past/.test(
            label
          )
        const worst =
          /ten years to take with care|(?<!ahead, )a little more care needed than in the others/.test(
            label
          )
        expect(best, `${row} · ${who}`).toBe(named.includes(c) && c.all === most)
        expect(worst, `${row} · ${who}`).toBe(named.includes(c) && c.all === least && least < 2)
        // 이름이 순해도 어느 쪽인지는 늘 남는다 — 견주기만 한 칸은 어느 쪽도 아니라고 함께 적는다.
        if (c.age >= 18)
          expect(label, who).toMatch(
            /good side|harder side|neither way|goes their way|with care|easier than the others/
          )
        // 좋은 편인 칸에 '조금 더 챙길'이라고 적지 않는다(남은 칸이 좋은 것뿐일 때 그랬다).
        if (/more care/.test(label)) expect(label, who).toContain('leaning neither way')
        const group = named.filter((x) => x.all === c.all).length
        if (best || worst) expect(label.includes('(tied)'), `${row} · ${who}`).toBe(group > 1)
        if (/to take with care|on the harder side/.test(label))
          expect(c.all).toBeLessThanOrEqual(-2)
        if (
          /more goes their way|(?<!little )easier than the others already past|on the good side/.test(
            label
          )
        )
          expect(c.all).toBeGreaterThanOrEqual(2)
        // 돕지도 짐이 되지도 않는 돈을 그 칸의 쪽으로 읽지 않는다.
        if (/money worries are more likely/.test(row)) {
          expect(moneyWorry(c), `${row} · ${who}`).toBe(true)
          seen.worry++
        }
        // 바뀌는 날이 한 해 안이면 '지금'만 적지 않는다 — 시기 줄은 다른 10년을 말하고 있을 수 있다.
        const next = t.cycles[i + 1]?.from
        const turns = c.from <= today ? next && daysLeft(today, next) <= 366 : false
        const isNow = c.from <= today && (!next || next > today)
        if (isNow && c.age >= 18) {
          const fresh = daysLeft(c.from, today) <= 366
          expect(label, `${row} · ${who}`).toMatch(
            fresh ? /now, just beginning/ : turns ? /now, about to end/ : /now(?!, (?:just|about))/
          )
          if (fresh || turns) seen.turning++
        }
      })

      // ── 한 해씩: 아직 시작하지 않은 열 해.
      const pool = t.years.filter((y) => y.year > t.thisYear).slice(0, 10)
      const good = choose(
        pool,
        (y) => y.all,
        (y) => y.year,
        2
      )
      const hard = choose(
        pool,
        (y) => -y.all,
        (y) => y.year,
        1
      )
      const years = (parts.get('Year by year') ?? []).map((row) => {
        const year = Number(/^- (\d{4})/.exec(row)![1])
        const entry = t.years.find((y) => y.year === year)!
        expect(row, who).toMatch(new RegExp(`turn(?:s|ed) ${entry.age}\\)`))
        expect(row, who).toContain(`[${entry.pillar} `)
        expect(row.includes('for starting'), `${row} · ${who}`).toBe(entry.isVoid)
        if (entry.isVoid) seen.void++
        return { year, row, label: /^- \d{4} \([^)]*\), ((?:[^:(]|\([^)]*\))+):/.exec(row)![1] }
      })
      const byLabel = (re: RegExp) =>
        years.filter((y) => re.test(y.label) && !/to compare/.test(y.label)).map((y) => y.year)
      const inOrder = (xs: { year: number }[]) => xs.map((x) => x.year).sort((a, b) => a - b)
      expect(byLabel(/the best year|a good year|a little easier than the others/), who).toEqual(
        inOrder(good.picks)
      )
      expect(byLabel(/a year to take with care|a little more care needed/), who).toEqual(
        inOrder(hard.picks)
      )
      for (const y of years)
        if (/a little (?:easier|more care)/.test(y.label))
          expect(y.label, who).toContain('leaning neither way')
      const past = years.filter((y) => /a past year to compare/.test(y.label))
      for (const y of past) {
        const entry = t.years.find((x) => x.year === y.year)!
        expect(y.year, who).toBeLessThan(t.thisYear)
        expect(entry.age, who).toBeGreaterThanOrEqual(18)
        expect(entry.big.length, who).toBeGreaterThan(0)
        seen.past++
      }
      expect(past.length, who).toBe(
        t.years.some((y) => y.year < t.thisYear && y.age >= 18 && y.big.length) ? 1 : 0
      )
      // 가까운 해부터(견주어 볼 지난 해는 맨 끝).
      const order = years.filter((y) => !past.includes(y)).map((y) => y.year)
      expect(order, who).toEqual([...order].sort((a, b) => a - b))
      for (const side of [good, hard]) {
        if (!side.clear) seen.notClear++
        if (!side.tied) continue
        seen.tied++
        const last = years.find((y) => y.year === side.picks.at(-1)!.year)!
        expect(last.label, who).toMatch(NAMED_TIE)
      }

      // ── 사랑 · 일과 돈: 앞으로 열두 달. 이번 달은 두 주 넘게 남았을 때만. 만 18세 미만은 없다.
      const minor = !rest.includes('## LOVE YEARS')
      const love = [...parts].find(([k]) => k === 'Love')?.[1] ?? []
      const money = [...parts].find(([k]) => k === 'Work and money')?.[1] ?? []
      if (minor) {
        seen.minors++
        expect(love, who).toEqual([])
        expect(money, who).toEqual([])
      } else {
        const months = t.months.filter((m) => !m.now || daysLeft(today, m.through) >= 14)
        const span = (m: Month) => (m.now ? `now until ${m.through}` : `${m.from}~${m.through}`)
        const spanOf = (row: string) => /(now until \S{10}|\S{10}~\S{10})/.exec(row)![1]
        const at = (row: string) => months.find((m) => span(m) === spanOf(row))
        const goodM = choose(
          months,
          (m) => m.money,
          (m) => m.from,
          2
        )
        const hardM = choose(
          months,
          (m) => -m.money,
          (m) => m.from,
          1
        )
        const said = (re: RegExp) => money.filter((r) => re.test(r)).map(spanOf)
        const spans = (xs: Month[]) => xs.map(span).sort()
        expect(
          said(
            /^- (?:best time|good time|leaning neither way, a little easier than the others:) /
          ).sort(),
          who
        ).toEqual(spans(goodM.picks))
        expect(
          said(
            /^- (?:time to take with care|leaning neither way, a little more care needed than in the others:) /
          ).sort(),
          who
        ).toEqual(spans(hardM.picks))
        // 돈: 한 해 전체도 같은 셈으로 한 줄, 고른 때보다 먼저 오는 좋은 때 하나.
        const whole = money.filter((r) => / as a whole /.test(r))
        expect(whole.length, who).toBeLessThanOrEqual(1)
        for (const row of whole) {
          const entry = t.years.find((y) => row.startsWith(`- ${y.year} as a whole`))!
          expect(row, who).toContain(`[${entry.pillar} `)
          expect(/on the good side/.test(row), `${row} · ${who}`).toBe(entry.money >= 2)
          expect(/more tends to go out than usual/.test(row), `${row} · ${who}`).toBe(
            entry.money <= -2
          )
        }
        const firstGood = goodM.picks.map((m) => m.from).sort()[0]
        const before = months
          .filter((m) => goodM.clear && m.from < firstGood && m.money >= 2)
          .sort((a, b) => b.money - a.money || (a.from < b.from ? -1 : 1))
        expect(said(/^- a good time that comes sooner /), who).toEqual(spans(before.slice(0, 1)))
        if (before.length) seen.sooner++
        for (const row of [
          ...money.filter((r) => !whole.includes(r)),
          ...love.filter((r) => / (?:now until|\S{10}~)/.test(r)),
        ]) {
          const m = at(row)!
          expect(m, `${row} · ${who}`).toBeTruthy()
          if (m.now) seen.now++
          expect(row, who).toContain(`[${m.pillar} `)
          expect(row.includes('for starting'), `${row} · ${who}`).toBe(m.isVoid)
          if (/^- (?:best|second best) time/.test(row) && love.includes(row)) {
            expect(m.love, who).not.toContain('seat clash')
            for (const sign of m.love) expect(row, who).toContain(sign)
            // 좋은 달에도 배우자 자리가 걸리면 그렇다고 적는다.
            const touchy = m.light.includes('close ties')
            expect(/small things are more likely to hurt/.test(row), `${row} · ${who}`).toBe(touchy)
            if (touchy) seen.touchy++
          }
          if (/^- time to go easy in love/.test(row)) expect(m.love, who).toContain('seat clash')
        }
        // 가장 좋은 때 = 일지 충이 없는 달 가운데 무게가 가장 큰(가장 가까운) 달, 둘째 = 남은 달 가운데 가장 큰
        // 달(동점이면 첫째 바로 옆 달이 아닌 것부터).
        const weight = (m: Month) => m.love.reduce((sum, x) => sum + LOVE_WEIGHT[x], 0)
        const lovely = months
          .filter((m) => !m.love.includes('seat clash') && weight(m) >= 3)
          .sort((a, b) => weight(b) - weight(a) || (a.from < b.from ? -1 : 1))
        const rest = lovely.slice(1).filter((m) => weight(m) === weight(lovely[1]))
        const next =
          rest.find((m) => Math.abs(months.indexOf(m) - months.indexOf(lovely[0])) > 1) ?? rest[0]
        expect(love.filter((r) => /^- (?:second )?best time/.test(r)).map(spanOf), who).toEqual(
          [lovely[0], next].filter((m) => m !== undefined).map(span)
        )
        const clash = months.find((m) => m.love.includes('seat clash'))
        expect(love.filter((r) => /^- time to go easy in love/.test(r)).map(spanOf), who).toEqual(
          clash ? [span(clash)] : []
        )
        // 사랑의 해는 순위표(## LOVE YEARS)의 첫 줄과, 그보다 먼저 오는 해 가운데 순위가 높은 둘이다.
        const ranked = t.love.join('\n')
        const first = Number(/\d{4}/.exec(t.love[0] ?? '')?.[0])
        for (const row of love.filter((r) => /year/.test(r) && /turns/.test(r))) {
          const [, year, age] = /(\d{4}) \(turns (\d+)/.exec(row)!
          expect(ranked, `${row} · ${who}`).toMatch(new RegExp(`${year} \\S+ turns ${age}`))
          if (/the clearest year|the nearest good year/.test(row))
            expect(Number(year), who).toBe(first)
          else expect(Number(year), who).toBeLessThan(first)
        }
        const early = t.love.flatMap((line, rank) =>
          (line.match(/\d{4}(?= \S+ turns)/g) ?? [])
            .filter((year) => Number(year) < first)
            .map((year) => ({ year, rank }))
        )
        const sooner = love.filter((r) => /^- a year that comes sooner/.test(r))
        expect(sooner.map((r) => /\d{4}/.exec(r)![0]).sort(), who).toEqual(
          early
            .slice(0, 2)
            .map((y) => y.year)
            .sort()
        )
        // 싣지 못한 해가 같은 순위면 그렇다고 적는다.
        const cut = early.slice(2).filter((y) => y.rank === early[1].rank)
        expect(
          sooner.some((r) => NAMED_TIE.test(r)),
          who
        ).toBe(cut.length > 0)
      }

      // ── 글: 두 언어가 같은 때, 영어에 한글 없음, 시 같은 말과 옛 라벨 없음, 판단은 이 블록에만.
      const numbers = (s: string) =>
        s
          .split('\n')
          .slice(1)
          .join('\n')
          .match(/\d{4}(?:-\d\d-\d\d)?/g)
      expect(numbers(koBlock), who).toEqual(numbers(block))
      expect(koBlock.split('\n'), who).toHaveLength(block.split('\n').length)
      expect(block, who).not.toMatch(/[가-힣]/)
      expect(poeticHit(block, 'en'), who).toBeNull()
      expect(poeticHit(koBlock, 'ko'), who).toBeNull()
      expect(labelHit(block, ENGINE_LABELS.en), who).toBeNull()
      expect(labelHit(koBlock, ENGINE_LABELS.ko), who).toBeNull()
      expect(labelHit(stable + rest, JUDGED_WORDS.en), who).toBeNull()
      expect(labelHit(ko.stable + cutPicked(ko.daily, 'ko').rest, JUDGED_WORDS.ko), who).toBeNull()
      // 빈 제목이 없다: 부분의 제목마다 줄이 있고, 블록은 하나다.
      for (const [head, rows] of parts) expect(rows.length, `${head} · ${who}`).toBeGreaterThan(0)
      expect(daily.split(PICKED_HEAD.en), who).toHaveLength(2)
      expect(daily.trimEnd().endsWith(block), who).toBe(true)
    }
    // 위의 갈래들이 실제로 나왔다 — 아무도 없는 조건을 지나간 것이 아니다.
    for (const [what, n] of Object.entries(seen)) expect(n, what).toBeGreaterThan(5)
  }, 60_000)
})

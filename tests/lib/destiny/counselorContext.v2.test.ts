/**
 * 상담 컨텍스트(V2 데이터 쪽) — 엔진은 계산하고, 저울질은 LLM 이 한다(좋다·나쁘다 라벨 없음).
 *  - 범례: 실제 데이터와 부딪히던 예시 대운('32~41 甲戌(now …)')을 빼고, 라벨 이름을 데이터와 맞춘다
 *    (## TIMING · daeun: · ## MONTHS AHEAD), 줄마다 적힌 사실(기운과 역할·관계·연애 신호)의 뜻을 쉬운
 *    말로 적는다.
 *  - 12월 하순: '# Today' 줄이 질문의 '올해' = 다가오는 해라고 적는다.
 *  - 점성만: 달 접촉이 오브 밖이어도 늘 '오늘 행성' 줄(달 사인·위상 + 가장 센 지금 접촉).
 *  - F4: 대운 경계는 3일=1년의 정밀 시각(바닥 나이 날짜가 아니라) — 표시만, 원국·엔진 결과는 그대로.
 */
import { describe, it, expect } from 'vitest'
import type { DestinyBirth } from '@/lib/destiny/counselorContext'
import { buildWholeContext as buildDestinyContext } from '../../helpers/wholeContext'
import { calculateSajuData } from '@/lib/saju/saju'
import { DAEUN_TROPICAL_YEAR_DAYS } from '@/lib/saju/daeunAge'

const SAJU_ONLY = { saju: true, astro: false }
const ASTRO_ONLY = { saju: false, astro: true }
const BOTH = { saju: true, astro: true }
const SEOUL = { timezone: 'Asia/Seoul', latitude: 37.5665, longitude: 126.978 }
const A: DestinyBirth = { birthDate: '1990-05-15', birthTime: '14:30', gender: 'female', ...SEOUL }
const B3: DestinyBirth = {
  birthDate: '1995-03-10',
  birthTime: '09:15',
  gender: 'male',
  timezone: 'America/Los_Angeles',
  latitude: 34.0522,
  longitude: -118.2437,
  birthCityUnknown: true,
}
const KID: DestinyBirth = {
  birthDate: '2024-06-01',
  birthTime: '10:00',
  gender: 'female',
  ...SEOUL,
}
// 2026-12-17 12:00 KST / 2026-12-07 21:00 KST
const DEC17 = new Date(Date.UTC(2026, 11, 17, 3))
const DEC7 = new Date(Date.UTC(2026, 11, 7, 12))

const legendOf = (stable: string, head: string) => stable.slice(stable.indexOf(head))

describe('LEGEND names what the data carries, with no sample cycles', () => {
  it('EN: no hard-coded example cycles; labels match the data', async () => {
    const { stable, daily } = await buildDestinyContext(A, DEC7, 'en', undefined, SAJU_ONLY)
    const legend = legendOf(stable, '## LEGEND')
    expect(legend).not.toMatch(/32~41|31~40|甲戌\(now/)
    expect(legend).toContain(
      "- age: [Age today] is the current age; the start~end ages on the daeun: line are each ten-year cycle's range, not the current age."
    )
    // 3차(r3): 십성 이름만으로 넘겨짚었다 — 십성은 무엇에 관한 때인지만 말한다.
    expect(legend).toContain(
      "- ten gods: each (X/Y) after a pillar is its stem's/branch's ten god relative to the day master 庚: what the period is about."
    )
    // 줄마다 적힌 사실의 뜻 — 가장 필요한 오행은 용신 하나, 희신은 그다음(희신을 용신이라 부른 답이 있었다).
    expect(legend).toContain(
      '- elements: "Metal balancing/Water rival" = the element of the stem, then of the branch ("x2" = both), with its role in this chart: balancing = the yongsin, the one element it needs most; helper = the second one that does it good; burdening = weighs on it; rival = adds to that weight; neither = no role.'
    )
    expect(legend).toContain(
      '- relations: "未丑 clash day" = its character, the natal one it meets, the relation, the natal pillar touched. The words after them say it by part of life: home (year pillar: home and family), work (month), close ties (day branch, love too), self (day stem), plans (hour: plans and creative work). joined (combine, union, trine; half-trine only lightly) = doing something together, or being tied to it; opposed (clash) = an argument, a change of plan; lightly opposed (break, punishment, harm, resentment) = the same but smaller; x2 = stem and branch both. Year rows give only these words. void = its branch is in the day pillar\'s void pair (for preparing and finishing, not for starting).'
    )
    expect(legend).toContain(
      '- love signs: partner star = a ten god that stands for a partner; seat union/seat clash = the branch joins/clashes with the day branch, which is read for life with a partner; peach blossom = attraction. They count from age 18; skip them before that.'
    )
    // 느린 행성과 '행성' 칸은 점성이 있을 때만.
    expect(legend).not.toMatch(/slow runs|AT A GLANCE/)
    const bothCtx = await buildDestinyContext(A, DEC7, 'en')
    const both = legendOf(bothCtx.stable, '## LEGEND')
    // 스타일 C 사실 점검(KO): 관계어 없는 '(금성)'을 합으로, '(짝의 자리)'를 맞은편으로 읽었다.
    expect(both).toContain(
      `- slow runs: a slow planet's contact lasts from its run's start to its end, not to one peak or one "leaves orb"; "[square] Venus" = at a square to their Venus, "on the partnership point" = on it, not across from it; the dates before and after a point are that contact's own span, "exact" or a single date is when it is first exact. "planets" in ## AT A GLANCE = these runs on that part of life.`
    )
    // 트라인을 '상승점을 지난다'고 쓴 답이 있었다 — 결합만 그 점 위다.
    expect(both).toContain(
      '[conjunction] = on the point; any other aspect = at an angle to it, not on it'
    )
    // 범례가 부르는 라벨은 데이터에 그대로 있다('한눈에'는 둘 다 모드만).
    for (const label of ['## TIMING', '\ndaeun: ', '## MONTHS AHEAD', '## LOVE YEARS'])
      expect(daily).toContain(label)
    expect(daily).not.toContain('## AT A GLANCE')
    expect(bothCtx.daily).toContain('## AT A GLANCE')
  })

  it('KO: the same, under the KO labels', async () => {
    const { stable, daily } = await buildDestinyContext(A, DEC7, 'ko', undefined, SAJU_ONLY)
    const legend = legendOf(stable, '## 데이터 범례')
    expect(legend).not.toMatch(/32~41|31~40|甲戌\(현재/)
    expect(legend).toContain('대운: 줄의 시작~끝 나이는 그 10년 운의 범위지 현재 나이가 아니다.')
    expect(legend).toContain(
      '- 십성: 간지 뒤 (X/Y)는 일간 庚 기준 천간/지지 십성. 그 시기가 무엇에 관한지다.'
    )
    expect(legend).toContain(
      "- 그 시기의 오행: '금(용신)/수(구신)' = 그 시기 천간, 지지의 오행('x2' = 둘이 같음)과 이 차트에서의 역할: 용신 = 이 차트에 가장 필요한 오행 하나, 희신 = 그다음으로 이 차트를 돕는 오행, 기신 = 짐이 되는 오행, 구신 = 그 짐을 보태는 오행, 한신 = 어느 쪽도 아님."
    )
    expect(legend).toContain(
      "- 원국 관계: '未丑 충 일' = 그 시기의 글자, 만나는 원국 글자, 관계, 닿는 기둥. 그 뒤의 말은 그것을 삶의 영역으로 적은 것: 집(년 — 집과 가족), 하는 일(월), 가까운 사이(일지 — 연애도), 자신(일간), 계획(시 — 계획과 창작). 이어짐(합·육합·삼합, 반합은 가볍게) = 무언가를 함께 하거나 거기에 매이는 일, 맞부딪침(충) = 말다툼, 계획이 바뀌는 일, 약한 부딪힘(파·형·해·원진) = 충보다 작은 것, x2 = 천간과 지지가 함께. 해마다 줄은 이 말로만 적음. 공망 = 지지가 일주 공망에 듦(새로 시작하기보다 준비와 마무리)."
    )
    expect(legend).toContain(
      '- 연애 신호: 배우자 십성 = 짝을 뜻하는 십성, 일지 합/일지 충 = 지지가 연인 사이를 보는 일지와 합/충, 도화 = 끌림. 만 18세부터 읽고, 그 전 나이에서는 건너뛴다.'
    )
    expect(legend).not.toMatch(/느린 구간|한눈에/)
    const bothCtx = await buildDestinyContext(A, DEC7, 'ko')
    expect(legendOf(bothCtx.stable, '## 데이터 범례')).toContain(
      "- 느린 구간: 느린 행성의 접촉은 그 구간이 시작할 때부터 끝날 때까지다. 정점 하나나 오브 이탈 하나로 끝나지 않는다; '[긴장] 금성' = 금성과 긴장각, '짝의 자리 위' = 그 자리 위(맞은편이 아님), 점 옆의 A~B는 그 접촉만의 기간, '정확'이나 날짜 하나는 처음 정확해지는 날. ## 한눈에의 '행성' = 그 영역에 걸린 이 구간들."
    )
    expect(legendOf(bothCtx.stable, '## 데이터 범례')).toContain(
      '([결합]만 그 점 위, 나머지는 떨어져서 이루는 각)'
    )
    for (const label of ['## 타이밍', '\n대운: ', '## 향후 월운', '## 연애의 해'])
      expect(daily).toContain(label)
    expect(daily).not.toContain('## 한눈에')
    expect(bothCtx.daily).toContain('## 한눈에')
  })

  it('astro-only: no saju legend lines', async () => {
    const { stable } = await buildDestinyContext(A, DEC17, 'en', undefined, ASTRO_ONLY)
    const legend = legendOf(stable, '## LEGEND')
    expect(legend).toContain(
      '- age: [Age today] is the current age; profection age is international age.'
    )
    expect(legend).not.toMatch(/daeun|ten god|elements:|partner star/)
  })
})

describe('the saju year turn and late December', () => {
  it('Ipchun is labelled as the saju year turn, not Lunar New Year (en/ko)', async () => {
    const en = (await buildDestinyContext(A, DEC17, 'en', undefined, SAJU_ONLY)).daily
    expect(en).toContain(
      'saju year turns at Ipchun 2027-02-04 (not Lunar New Year, which is 2027-02-07 on the Korean calendar)'
    )
    expect(en).toMatch(
      /^2027-02-04~2027-03-05 壬寅 \([^)]*\) \(Ipchun: the saju year turns; not Lunar New Year\): /m
    )
    const ko = (await buildDestinyContext(A, DEC17, 'ko', undefined, SAJU_ONLY)).daily
    expect(ko).toContain('사주 해는 입춘 2027-02-04에 바뀜 (설날 2027-02-07이 아님)')
    expect(ko).toMatch(
      /^2027-02-04~2027-03-05 壬寅 \([^)]*\) \(입춘 — 사주 해 바뀜, 설날 아님\): /m
    )
  })

  it('from mid-December the # Today line says "this year" usually means the year ahead', async () => {
    const dec17 = (await buildDestinyContext(A, DEC17, 'en', undefined, SAJU_ONLY)).daily
    expect(dec17.split('\n')[0]).toBe(
      '# Today: 2026-12-17 (dates: Asia/Seoul) · late December: "this year" in a question usually means 2027'
    )
    const ko = (await buildDestinyContext(A, DEC17, 'ko', undefined, SAJU_ONLY)).daily
    expect(ko.split('\n')[0]).toBe(
      "# 오늘: 2026-12-17 (날짜 기준: Asia/Seoul) · 12월 하순 — 질문의 '올해'는 대개 2027년"
    )
    const dec7 = (await buildDestinyContext(A, DEC7, 'en', undefined, SAJU_ONLY)).daily
    expect(dec7.split('\n')[0]).toBe('# Today: 2026-12-07 (dates: Asia/Seoul)')
  })
})

// 그날의 행성 줄은 하루하루의 표(PLANETS DAY BY DAY)의 첫 줄 — 그 표는 하루를 묻는 질문에만 실린다.
describe("the day tables open with today's planets", () => {
  it.each(['en', 'ko'] as const)('%s', async (lang) => {
    const { dayTables = '' } = await buildDestinyContext(A, DEC17, lang, undefined, ASTRO_ONLY)
    const first = dayTables.split('\n').filter(Boolean)[1] ?? ''
    expect(first).toMatch(
      lang === 'en'
        ? /^today's planets \(2026-12-17\): Moon in \w+, [a-z]+ [a-z]+( at \d\d:\d\d)?( in \w+)? · (strongest contact to the birth chart: |no transit|only the Moon)/
        : /^오늘 행성 \(2026-12-17\): 달 \S+자리, (\d\d:\d\d )?(\S+자리에서 )?\S+( 달)? · 출생 차트에/
    )
  })

  it('both mode carries it too; saju-only does not', async () => {
    const both = (await buildDestinyContext(A, DEC17, 'en', undefined, BOTH)).daily
    expect(both).toMatch(/^today's planets \(2026-12-17\): /m)
    const saju = (await buildDestinyContext(A, DEC17, 'en', undefined, SAJU_ONLY)).daily
    expect(saju).not.toContain("today's planets")
  })
})

describe('F4 — the ten-year cycle turns at its precise date (display only)', () => {
  it('engine: startAtMs matches the floor start age and sits on or after it', () => {
    const r = calculateSajuData(
      '1990-05-15',
      '14:30',
      'female',
      'solar',
      'Asia/Seoul',
      undefined,
      126.978,
      DEC7
    )
    const birthMs = Date.UTC(1990, 4, 15, 5, 30)
    const at = r.daeWoon.startAtMs
    expect(typeof at).toBe('number')
    const exactAge = (at! - birthMs) / (DAEUN_TROPICAL_YEAR_DAYS * 86400000)
    expect(Math.floor(exactAge)).toBe(Math.max(1, r.daeWoon.startAge))
  })

  it('after the precise turn: "from around" the exact date (en/ko)', async () => {
    const en = (await buildDestinyContext(A, DEC7, 'en', undefined, SAJU_ONLY)).daily
    expect(en).toContain('daeun now 丁丑 from around 2023-07-09 · next 丙子 from around 2033-07-09')
    const ko = (await buildDestinyContext(A, DEC7, 'ko', undefined, SAJU_ONLY)).daily
    expect(ko).toContain('현재 대운 丁丑 2023-07-09쯤부터 · 다음 丙子 2033-07-09쯤부터')
  })

  it('between the floor date and the precise turn: says the previous cycle lingers', async () => {
    const jun1 = new Date(Date.UTC(2026, 5, 1, 12))
    const en = (await buildDestinyContext(B3, jun1, 'en', undefined, SAJU_ONLY)).daily
    expect(en).toContain(
      'daeun now 乙亥 from 2026-03-10 (exact turn around 2026-09-28; until then the previous cycle still counts) · next 甲戌 from around 2036-09-28'
    )
    const ko = (await buildDestinyContext(B3, jun1, 'ko', undefined, SAJU_ONLY)).daily
    expect(ko).toContain(
      '현재 대운 乙亥 2026-03-10부터 (정밀 전환은 2026-09-28쯤 — 그때까지는 앞 대운도 함께 봄) · 다음 甲戌 2036-09-28쯤부터'
    )
  })

  // 절기 사흘 안에 태어나면 첫 대운이 한 살 전에 열린다(표기는 1세부터) — 정밀 전환이 생일보다 먼저 온다.
  it('precise turn passed, whole age not yet: both dates, and the life map names the same turn', async () => {
    const early: DestinyBirth = {
      birthDate: '1996-05-03',
      birthTime: '07:10',
      gender: 'male',
      timezone: 'America/New_York',
      latitude: 33.749,
      longitude: -84.388,
    }
    const at = (ymd: string, lang: 'en' | 'ko') =>
      buildDestinyContext(early, new Date(`${ymd}T17:00:00Z`), lang, undefined, SAJU_ONLY)
    const en = await at('2026-12-26', 'en')
    expect(en.daily).toContain(
      'daeun now 乙未 from around 2016-12-03 · next 丙申 from 2027-05-03 (exact turn around 2026-12-03; it already counts in part)'
    )
    expect(en.stable).toMatch(/^31~40 2026-12-03~2036-12-02 丙申 /m)
    const ko = await at('2026-12-26', 'ko')
    expect(ko.daily).toContain(
      '현재 대운 乙未 2016-12-03쯤부터 · 다음 丙申 2027-05-03부터 (정밀 전환은 2026-12-03쯤 — 이미 그 대운도 함께 봄)'
    )
    expect(ko.stable).toMatch(/^31~40세 2026-12-03~2036-12-02 丙申 /m)
    // 그 앞과 생일 뒤엔 날짜 하나뿐이다.
    expect((await at('2026-12-01', 'en')).daily).toContain('· next 丙申 from around 2026-12-03\n')
    expect((await at('2027-05-04', 'en')).daily).toContain(
      'daeun now 丙申 from around 2026-12-03 ·'
    )
  })

  it('before the first cycle: its precise start date', async () => {
    const en = (await buildDestinyContext(KID, DEC7, 'en', undefined, SAJU_ONLY)).daily
    expect(en).toContain('daeun starts around 2033-06-05')
    const ko = (await buildDestinyContext(KID, DEC7, 'ko', undefined, SAJU_ONLY)).daily
    expect(ko).toContain('대운 시작 2033-06-05쯤')
  })
})

// 블라인드 점검들이 찾은 빈틈 — 모델이 끝을 스스로 정하거나(느린 행성), 영역에 닿는 달을 빠뜨리지 않게
// 엔진이 적는 것들. 좋다·나쁘다는 적지 않는다.
describe('the engine writes the facts of now and next, and an index by part of life', () => {
  it('the decade, year and month facts sit under "now and next"; the season on the day-master line (en/ko)', async () => {
    const en = await buildDestinyContext(A, DEC17, 'en', undefined, SAJU_ONLY)
    expect(en.daily).toContain(
      'daeun now 丁丑 from around 2023-07-09 · next 丙子 from around 2033-07-09\n'
    )
    expect(en.daily).toContain(
      [
        'now and next (columns as in LIFE MAP):',
        '  decade 丁丑: Fire burdening/Earth helper · 丑午 harm,resentment year · 丑辰 break day · 丁癸 clash hour · 丑未 clash hour · home: lightly opposed, close ties: lightly opposed, plans: opposed x2 · partner star',
        '  annual 2026 丙午: Fire burdening x2 · 午午 punishment year · 丙辛 combine month · 午未 union hour · home: lightly opposed, work: joined, plans: joined · partner star',
        '  next annual 2027 丁未: Fire burdening/Earth helper · 未午 union year · 丁癸 clash hour · home: joined, plans: opposed · partner star',
        '  month 庚子: Metal neither/Water balancing · 子午 clash year · 子辰 half-trine day (申 absent) · 子未 harm,resentment hour · home: opposed, close ties: lightly joined, plans: lightly opposed',
      ].join('\n')
    )
    expect(en.stable).toMatch(
      /^day_master: 庚 \(yang Metal\) .* · born early summer \(month 巳\)$/m
    )
    const ko = await buildDestinyContext(A, DEC17, 'ko', undefined, SAJU_ONLY)
    expect(ko.daily).toContain(
      [
        '지금과 다음 시기 (칸은 평생 표와 같음):',
        '  대운 丁丑: 화(기신)/토(희신) · 丑午 해,원진 년 · 丑辰 파 일 · 丁癸 충 시 · 丑未 충 시 · 집: 약한 부딪힘, 가까운 사이: 약한 부딪힘, 계획: 맞부딪침 x2 · 배우자 십성',
        '  세운 2026 丙午: 화(기신) x2 · 午午 형 년 · 丙辛 합 월 · 午未 육합 시 · 집: 약한 부딪힘, 하는 일: 이어짐, 계획: 이어짐 · 배우자 십성',
        '  다음 세운 2027 丁未: 화(기신)/토(희신) · 未午 육합 년 · 丁癸 충 시 · 집: 이어짐, 계획: 맞부딪침 · 배우자 십성',
        '  월운 庚子: 금(한신)/수(용신) · 子午 충 년 · 子辰 반합 일 (申 없음) · 子未 해,원진 시 · 집: 맞부딪침, 가까운 사이: 가볍게 이어짐, 계획: 약한 부딪힘',
      ].join('\n')
    )
    expect(ko.stable).toContain(' · 초여름생(월지 巳)')
  })

  // 저울질의 첫 칸 — 용신은 하나뿐이고, 줄마다 적힌 역할이 원국의 용신 줄과 같다.
  it('the element roles on the rows are the ones the chart line names', async () => {
    const { stable, daily } = await buildDestinyContext(A, DEC17, 'en', undefined, SAJU_ONLY)
    expect(stable).toContain(
      'balancing element (yongsin): Water(Climatic) | helper: Earth · burdening: Fire · rival: Wood'
    )
    const text = stable.slice(0, stable.indexOf('## LEGEND')) + daily
    const roles = new Map<string, Set<string>>()
    for (const [, el, role] of text.matchAll(
      /(Wood|Fire|Earth|Metal|Water) (balancing|helper|burdening|rival|neither)\b/g
    ))
      roles.set(el, (roles.get(el) ?? new Set()).add(role))
    expect(Object.fromEntries([...roles].map(([k, v]) => [k, [...v]]))).toEqual({
      Water: ['balancing'],
      Earth: ['helper'],
      Fire: ['burdening'],
      Wood: ['rival'],
      Metal: ['neither'],
    })
  })

  it('love years: ranked by code, with their signs (en/ko)', async () => {
    const en = (await buildDestinyContext(A, DEC17, 'en', undefined, SAJU_ONLY)).daily
    const years = en.slice(en.indexOf('## LOVE YEARS')).split('\n\n')[0].split('\n')
    expect(years[0]).toMatch(
      /^## LOVE YEARS \(for when to marry or meet someone: 2027~2038 ranked by code on love signs, partner star and seat union, then peach blossom; a seat clash is shown, not counted; years on one line tie\)$/
    )
    expect(years[1]).toBe('rank 1: 2029 己酉 turns 39, seat union, peach blossom')
    expect(years[2]).toBe(
      'rank 2 (tie): 2027 丁未 turns 37, partner star · 2036 丙辰 turns 46, partner star · 2037 丁巳 turns 47, partner star · 2038 戊午 turns 48, partner star'
    )
    expect(years).toHaveLength(3)
    const ko = (await buildDestinyContext(A, DEC17, 'ko', undefined, SAJU_ONLY)).daily
    expect(ko).toContain('1위: 2029 己酉 만 39세가 되는 해, 일지 합, 도화')
  })

  // 옛 '한눈에'는 온기·마찰로 다시 묶었다 — 이제는 영역마다 닿는 해·달을 관계 이름으로만 모은다.
  it('at a glance: an index by part of life with full-date ranges, slow planets per area (both mode only)', async () => {
    const both = (await buildDestinyContext(A, DEC17, 'en')).daily
    const saju = (await buildDestinyContext(A, DEC17, 'en', undefined, SAJU_ONLY)).daily
    const line = (t: string, head: string) =>
      t.split('\n').find((l) => l.startsWith(`${head} (`)) ?? ''
    expect(both).toContain(
      '## AT A GLANCE (an index of the year and month rows above by part of life; A~B = from A through B)'
    )
    // 일지에 닿는 해·달 전부 — 붙은 영역 표시는 관계 이름뿐.
    expect(line(both, 'love and people')).toContain(
      'love and people (day branch): year 2027 partner star · 2026-12-07~2027-01-04 (now) 子辰 half-trine · 2027-01-05~2027-02-03 丑辰 break · 2027-03-06~2027-04-04 卯辰 harm · 2027-04-05~2027-05-05 辰辰 punishment · 2027-05-06~2027-06-05 partner star · '
    )
    expect(line(both, 'love and people')).toContain('2027-09-08~2027-10-07 酉辰 union · ')
    expect(line(both, 'work')).toContain(
      'work (month pillar): 2027-02-04~2027-03-05 寅巳 punishment,harm · 2027-05-06~2027-06-05 乙辛 clash · '
    )
    expect(line(both, 'home and family')).toContain(
      'home and family (year pillar): year 2027 未午 union · 2026-12-07~2027-01-04 (now) 子午 clash · '
    )
    // both: the slow planets' runs on that part of life ride on the same line (this suite's
    // ephemeris is the test stub, so only the shape is checked here; the real one is in the captures)
    for (const head of ['love and people', 'work'])
      expect(line(both, head)).toMatch(
        / · planets (Saturn|Uranus|Neptune|Pluto) (now|\d{4}-\d{2}-\d{2})~(past )?\d{4}-\d{2}-\d{2} \([^)]+\)(, |$)/
      )
    // 사주만은 색인이 자리값을 못 한다(점성 구간을 얹을 것이 없다) — 달 줄을 그대로 읽는다.
    expect(saju).not.toContain('## AT A GLANCE')
    expect(saju).not.toMatch(/ · planets /)
    const ko = (await buildDestinyContext(A, DEC17, 'ko')).daily
    expect(ko).toMatch(
      /^연애와 인간관계\(일지\): 2027년 전체 배우자 십성 · 2026-12-07~2027-01-04 \(지금\) 子辰 반합 · /m
    )
    expect(ko).toMatch(/^일\(월주\): .* · 행성 (토성|천왕성|해왕성|명왕성) /m)
  })
})

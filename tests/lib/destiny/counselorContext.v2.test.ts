/**
 * 상담 컨텍스트(V2 데이터 쪽) — 엔진이 판단, LLM 은 표현.
 *  - 범례: 실제 데이터와 부딪히던 예시 대운('32~41 甲戌(now …)')을 빼고, 라벨 이름을 데이터와 맞춘다
 *    (## TIMING · daeun: · ## MONTHS AHEAD), 해·달 판정 꼬리의 뜻을 적는다.
 *  - 12월 하순: '# Today' 줄이 질문의 '올해' = 다가오는 해라고 적는다.
 *  - 점성만: 달 접촉이 오브 밖이어도 늘 '오늘 하늘' 줄(달 사인·위상 + 가장 센 지금 접촉).
 *  - F4: 대운 경계는 3일=1년의 정밀 시각(바닥 나이 날짜가 아니라) — 표시만, 원국·엔진 결과는 그대로.
 */
import { describe, it, expect } from 'vitest'
import { buildDestinyContext, type DestinyBirth } from '@/lib/destiny/counselorContext'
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
    expect(legend).toContain(
      '- ten gods: each (X/Y) after a pillar in ## TIMING, ## MONTHS AHEAD and the daily rows is the stem/branch ten god relative to the day master 庚.'
    )
    // 3차(r3): 십성 이름만으로 넘겨짚었다 — 십성은 무엇에 관한지, 판정은 어떻게 흘러가는지.
    expect(legend).toContain('They say what a period is about; its verdict says how it goes.')
    expect(legend).toContain(
      "- [supportive/mixed/pressing/steady: reasons] = the engine's verdict on that ten-year cycle, year, month or day"
    )
    expect(legend).toContain(
      '## AT A GLANCE regroups the same verdicts: years, runs of months, hard stretches (one stretch from its first date to its last, through the easier month inside it; a hard time eases where its stretch ends, not where one month or signal lets up), each part of life (now = the current month; warmth in a pressing month is still a pressing month; no help = no month helps it; act = the months to do something about it: warmth, not a pressing month, no friction from the year), partner signs (someone comes into view; not a time to act by itself), the next 14 days (with the month they fall in).'
    )
    // 'sky' (the slow planets per part of life) only when astrology is in the data
    expect(legend).not.toContain('sky =')
    const both = legendOf((await buildDestinyContext(A, DEC7, 'en')).stable, '## LEGEND')
    expect(both).toContain(
      "no friction from the year; sky = the slow planets' heavy runs on it (that part's own from~through, each contact's peak after it), to set beside the saju; an act month's sky tail names the ones over it)"
    )
    // 스타일 C 사실 점검(KO): 관계어 없는 '(금성)'을 합으로, '(짝의 자리)'를 맞은편으로 읽었다.
    expect(both).toContain(
      "- heavy runs: a slow planet's weight starts where its run starts and lifts where it ends, not where one contact peaks or leaves orb; each contact reads like a transit row ([square] Venus = pressing on their Venus; on the partnership point = on it, not across from it), and the date after it is when it is first exact (its peak)."
    )
    // 범례가 부르는 라벨은 데이터에 그대로 있다.
    for (const label of ['## TIMING', '\ndaeun: ', '## MONTHS AHEAD', '## AT A GLANCE'])
      expect(daily).toContain(label)
  })

  it('KO: the same, under the KO labels', async () => {
    const { stable, daily } = await buildDestinyContext(A, DEC7, 'ko', undefined, SAJU_ONLY)
    const legend = legendOf(stable, '## 데이터 범례')
    expect(legend).not.toMatch(/32~41|31~40|甲戌\(현재/)
    expect(legend).toContain('대운: 줄의 시작~끝 나이는 그 10년 운의 범위지 현재 나이가 아니다.')
    expect(legend).toContain(
      '- 십성: ## 타이밍·## 향후 월운·일진 줄에서 간지 뒤 (X/Y)는 일간 庚 기준'
    )
    expect(legend).toContain(
      '십성은 그 시기가 무엇에 관한지, 판정은 그 시기가 어떻게 흘러가는지를 말한다.'
    )
    expect(legend).toContain(
      '- [순함/섞임/버거움/잔잔함: 이유] = 그 대운·해·달·날이 원국과 맺는 관계로 엔진이 내린 판정'
    )
    expect(legend).toContain(
      '## 한눈에는 같은 판정을 해·달 구간·힘든 구간(사이에 낀 덜 버거운 달까지 첫 날짜부터 끝 날짜까지 한 구간; 힘든 때는 그 구간이 끝날 때 풀린다 — 한 달이나 신호 하나가 물러나는 날이 아니다)·삶의 영역(지금 = 지금 달; 버거운 달의 온기도 버거운 달이다; 도움 없음 = 그 영역을 돕는 달이 없음; 움직일 때 = 그 영역에 무언가 해 볼 달: 온기, 버거운 달 아님, 해의 마찰 없음)·배우자 별(짝이 눈에 들어옴; 그것만으로 움직일 때는 아님)·앞으로 14일(그 날들이 든 달과 함께)로 다시 묶은 것.'
    )
    for (const label of ['## 타이밍', '\n대운: ', '## 향후 월운', '## 한눈에'])
      expect(daily).toContain(label)
  })

  it('astro-only: no saju legend lines', async () => {
    const { stable } = await buildDestinyContext(A, DEC17, 'en', undefined, ASTRO_ONLY)
    const legend = legendOf(stable, '## LEGEND')
    expect(legend).toContain(
      '- age: [Age today] is the current age; profection age is international age.'
    )
    expect(legend).not.toMatch(/daeun|ten god|supportive\/mixed/)
  })
})

describe('the saju year turn and late December', () => {
  it('Ipchun is labelled as the saju year turn, not Lunar New Year (en/ko)', async () => {
    const en = (await buildDestinyContext(A, DEC17, 'en', undefined, SAJU_ONLY)).daily
    expect(en).toContain(
      'saju year turns at Ipchun 2027-02-04 (not Lunar New Year, which is 2027-02-07 on the Korean calendar)'
    )
    expect(en).toMatch(
      /^2027-02-04 壬寅 \([^)]*\) \(Ipchun: the saju year turns; not Lunar New Year\): /m
    )
    const ko = (await buildDestinyContext(A, DEC17, 'ko', undefined, SAJU_ONLY)).daily
    expect(ko).toContain('사주 해는 입춘 2027-02-04에 바뀜 (설날 2027-02-07이 아님)')
    expect(ko).toMatch(/^2027-02-04 壬寅 \([^)]*\) \(입춘 — 사주 해 바뀜, 설날 아님\): /m)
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

describe("astro-only always carries a today's-sky line", () => {
  it.each(['en', 'ko'] as const)('%s', async (lang) => {
    const { daily } = await buildDestinyContext(A, DEC17, lang, undefined, ASTRO_ONLY)
    const timing = daily.slice(daily.indexOf(lang === 'en' ? '## TIMING' : '## 타이밍'))
    const first = timing.split('\n').filter(Boolean)[1] ?? ''
    expect(first).toMatch(
      lang === 'en'
        ? /^today's sky \(2026-12-17\): Moon in \w+, [a-z]+ [a-z]+( at \d\d:\d\d)?( in \w+)? · (strongest contact to the birth chart: |no transit|only the Moon)/
        : /^오늘 하늘 \(2026-12-17\): 달 \S+자리, (\d\d:\d\d )?(\S+자리에서 )?\S+( 달)? · 출생 차트에/
    )
  })

  it('both mode carries it too; saju-only does not', async () => {
    const both = (await buildDestinyContext(A, DEC17, 'en', undefined, BOTH)).daily
    expect(both).toMatch(/^today's sky \(2026-12-17\): /m)
    const saju = (await buildDestinyContext(A, DEC17, 'en', undefined, SAJU_ONLY)).daily
    expect(saju).not.toContain("today's sky")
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
      'daeun now 乙亥 from 2026-03-10 (exact turn around 2026-09-28; the previous cycle lingers until then) · next 甲戌 from around 2036-09-28'
    )
    const ko = (await buildDestinyContext(B3, jun1, 'ko', undefined, SAJU_ONLY)).daily
    expect(ko).toContain(
      '현재 대운 乙亥 2026-03-10부터 (정밀 전환은 2026-09-28쯤 — 그때까지 앞 대운 기운이 남음) · 다음 甲戌 2036-09-28쯤부터'
    )
  })

  it('before the first cycle: its precise start date', async () => {
    const en = (await buildDestinyContext(KID, DEC7, 'en', undefined, SAJU_ONLY)).daily
    expect(en).toContain('daeun starts around 2033-06-05')
    const ko = (await buildDestinyContext(KID, DEC7, 'ko', undefined, SAJU_ONLY)).daily
    expect(ko).toContain('대운 시작 2033-06-05쯤')
  })
})

// 3차 블라인드(chat10 r3) 뒤 — 모델이 끝을 스스로 정하거나(느린 행성·버거운 달), 십성 이름만으로
// 넘겨짚지 않게 엔진이 적는 것들.
describe('third blind round: the engine writes the ends and the decade verdict', () => {
  it('the decade verdict sits on the daeun-now line; the season on the day-master line (en/ko)', async () => {
    const en = await buildDestinyContext(A, DEC17, 'en', undefined, SAJU_ONLY)
    expect(en.daily).toMatch(
      /^daeun now 丁丑 from around 2023-07-09 · next 丙子 from around 2033-07-09 · 丁丑 to natal: \[pressing: [^\]]+\]$/m
    )
    expect(en.stable).toMatch(
      /^day_master: 庚 \(yang Metal\) .* · born early summer \(month 巳\)$/m
    )
    const ko = await buildDestinyContext(A, DEC17, 'ko', undefined, SAJU_ONLY)
    expect(ko.daily).toMatch(
      /^현재 대운 丁丑 2023-07-09쯤부터 · 다음 丙子 2033-07-09쯤부터 · 丁丑 원국 관계: \[버거움: [^\]]+\]$/m
    )
    expect(ko.stable).toContain(' · 초여름생(월지 巳)')
  })

  it('at a glance: full-date ranges, year by year, hard stretches and the current decade as a partner sign', async () => {
    const { daily } = await buildDestinyContext(A, DEC17, 'en', undefined, SAJU_ONLY)
    expect(daily).toContain(
      '## AT A GLANCE (the verdicts above, regrouped by the engine; A~B = from A through B)'
    )
    // 4차(r5): the year's reasons ride on it ('steady year' was dropped for 'yes, this year')
    expect(daily).toMatch(
      /^year by year: 2027 mixed 2027-02-04~2028-02-03 \(a jolt in ideas and creative work; warmth in home and family\)$/m
    )
    expect(daily).toMatch(/^month by month: pressing 2026-12-07~2027-05-05 \(now\) · /m)
    expect(daily).toMatch(
      /^hard stretches \(pressing months; one easier month between them stays inside the stretch\): 2026-12-07~2027-05-05 \(now\)/m
    )
    expect(daily).toMatch(/^partner signs: ten-year cycle 丁丑 \(now\), year 2027, /m)
  })

  // 4차 블라인드(chat10 r5): 버거운 달의 온기를 '따뜻한 창'으로, 돕는 달이 없는 영역의 구간을 권하고, 사주
  // 달과 하늘을 섞어 '두 체계가 같다', 까칠한 날 목록에서 일주 충 날 누락 — 엔진이 적는다.
  it('fourth blind round: pressing-month tails, no-help spans, sky per part of life (both only), next 14 days', async () => {
    const saju = (await buildDestinyContext(A, DEC17, 'en', undefined, SAJU_ONLY)).daily
    const both = (await buildDestinyContext(A, DEC17, 'en')).daily
    const line = (t: string, head: string) =>
      t.split('\n').find((l) => l.startsWith(`${head}: `) || l.startsWith(`${head} (`)) ?? ''
    expect(line(saju, 'love and people')).toMatch(/ \(light; pressing month\)/)
    expect(line(saju, 'work')).toMatch(/ · no help 2026-12-07~2027-06-05, /)
    expect(saju).not.toMatch(/ · sky /)
    // both: the slow planets' heavy runs on that part of life ride on the same line (this suite's
    // ephemeris is the test stub, so only the shape is checked here; the real one is in the captures)
    for (const head of ['love and people', 'work'])
      expect(line(both, head)).toMatch(
        / · sky (Saturn|Uranus|Neptune|Pluto) (now|\d{4}-\d{2}-\d{2})~(past )?\d{4}-\d{2}-\d{2} \([^)]+\)(, |$)/
      )
    expect(line(saju, 'next 14 days')).toMatch(
      /^next 14 days \(pressing month through 2027-01-04\): supportive 2026-12-\d{2}.* · pressing 2026-12-\d{2}/
    )
  })

  // 스타일 C 두 번째 사실 점검: 할 일을 그 영역이 마찰인 달·버거운 달에 두고('5월에 첫 커피', '이번 주에
  // 커피 약속') 말하지 않았다 — 엔진이 영역마다 움직일 때와 지금 달을 적는다.
  it('style C fact check: act months per part of life, the current month marked, the next days’ month', async () => {
    const saju = (await buildDestinyContext(A, DEC17, 'en', undefined, SAJU_ONLY)).daily
    const line = (head: string) => saju.split('\n').find((l) => l.startsWith(`${head}: `)) ?? ''
    // love: the only warm month that is not pressing is the void 酉 month
    expect(line('love and people')).toMatch(
      / · warmth 2026-12-07~2027-01-04 \(now; light; pressing month\), .* · act 2027-09-08~2027-10-07 \(weak for new starts\)$/
    )
    expect(line('work')).toMatch(
      / · act 2027-06-06~2027-07-06, 2027-09-08~2027-10-07 \(light; weak for new starts\)$/
    )
    expect(line('home and family')).toMatch(
      /^home and family: friction 2026-12-07~2027-02-03 \(now\), /
    )
    expect(saju).not.toMatch(/ · sky /)
    const ko = (await buildDestinyContext(A, DEC17, 'ko', undefined, SAJU_ONLY)).daily
    expect(ko).toMatch(
      /^연애와 인간관계: .* · 움직일 때 2027-09-08~2027-10-07 \(새로 시작하기엔 약함\)$/m
    )
    expect(ko).toMatch(/^앞으로 14일 \(2027-01-04까지 버거운 달\): /m)
  })
})

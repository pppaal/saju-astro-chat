/**
 * 상담사 컨텍스트 — 사주 raw 사실 + 한 타임라인 날짜. 좋다/나쁘다·점수·등급 어휘는 없다(소유자 결정).
 * V2 뒤: 해·달 줄엔 엔진 판정 꼬리 [supportive/mixed/pressing/steady: 가장 센 이유]가 붙는다
 * (엔진이 판단, LLM 은 표현 — 모델이 날것 한자 관계를 저울질하지 않게). chat10 뒤 일진 줄에도 판정이
 * 붙는다 — 이유는 오늘·내일 줄에만, 나머지 날은 판정과 공망 꼬리만.
 *
 * 시간 사실은 전부
 * 보는 사람 현지 날짜 한 타임라인(언제나 YYYY-MM-DD — LEAN+)에 실어 LLM 이 사주와 점성을
 * 날짜로 직접 맞춘다. 여기서 잠그는 것:
 *   S11  일간 줄의 5단계 강약 라벨, 격국 확신도/폴백 사유
 *   JOHU 조후는 보조 참고(최종은 용신 줄)
 *   VOID 일주 기준 공망 두 지지
 *   B5   본명 반합 + 빠진 세 번째 지지
 *   S25  현재 대운 시작일 + 다음 대운 시작일(포함 끝 없음) — F4: 엔진 정밀 시각 기준 'from around'
 *   S26/S27 세운·월운 시작일 + 다음 + (오늘 시작); D4 다음 세운 × 원국 관계
 *   D5/D8 ## MONTHS AHEAD — 다음 달부터 11개 월주 + 원국 관계 + 공망
 *   S32/S34 운 교차 줄 = 관계 전부(형·파·해·원진·반합·삼합·공망)
 *   S31  일진 행 꼬리 = 원국 년/월/일/시 관계(시간 미상이면 시 빠짐)
 *   R1   기둥 단어(year/month/day/hour · 년/월/일/시)
 */
import { describe, it, expect } from 'vitest'
import { buildDestinyContext, type DestinyBirth } from '@/lib/destiny/counselorContext'

const SAJU_ONLY = { saju: true, astro: false }
const SEOUL = { timezone: 'Asia/Seoul', latitude: 37.5665, longitude: 126.978 }
// 2026-12-07 21:00 KST — 大雪 당일(월운 庚子 시작일).
const DEC7 = new Date(Date.UTC(2026, 11, 7, 12))
const DEC6 = new Date(Date.UTC(2026, 11, 6, 12))

const A: DestinyBirth = { birthDate: '1990-05-15', birthTime: '14:30', gender: 'female', ...SEOUL }
const C: DestinyBirth = {
  birthDate: '1988-08-08',
  birthTime: '12:00',
  birthTimeUnknown: true,
  gender: 'female',
  ...SEOUL,
}
const D: DestinyBirth = { birthDate: '1990-12-31', birthTime: '23:59', gender: 'male', ...SEOUL }
const B3: DestinyBirth = {
  birthDate: '1995-03-10',
  birthTime: '09:15',
  gender: 'male',
  timezone: 'America/Los_Angeles',
  latitude: 34.0522,
  longitude: -118.2437,
  birthCityUnknown: true,
}

const section = (text: string, head: string) => {
  const i = text.indexOf(head)
  if (i < 0) return ''
  const rest = text.slice(i)
  const j = rest.indexOf('\n## ', 1)
  return j < 0 ? rest : rest.slice(0, j)
}
// 판정 어휘 — 엔진 컨텍스트 사실 줄엔 없어야 한다.
const VERDICT =
  /\b(good|bad|favou?rable|unfavou?rable|auspicious|inauspicious|lucky|unlucky|score|grade|strong day|weak day|polarity|tone)\b/i

describe('S11 / JOHU / VOID / B5 — natal raw labels (EN)', () => {
  it('A: 5-band, geokguk confidence + fallback reason, climate as aux reference, void pair', async () => {
    const { stable } = await buildDestinyContext(A, DEC7, 'en', undefined, SAJU_ONLY)
    expect(stable).toContain('day_master: 庚 (yang Metal) weak rooted · 5-band: weak')
    expect(stable).toContain(
      'geokguk: Pyeongwan (Indirect-officer) structure (confidence medium: month-branch main qi, no stem protrusion)'
    )
    expect(stable).toContain('climate(aux, reference; yongsin line is final): Water (hot)')
    expect(stable).toContain('void pair (day pillar): 申酉')
    expect(stable).toContain('  year 庚午 Companion/Direct Officer')
    expect(stable).toContain('  hour 癸未 Hurting Officer/Direct Resource')
  })

  it('C (time unknown): confidence high carries no fallback note; void 辰巳', async () => {
    const { stable } = await buildDestinyContext(C, DEC7, 'en', undefined, SAJU_ONLY)
    expect(stable).toContain('geokguk: Jeonggwan (Direct-officer) structure (confidence high)')
    expect(stable).toContain('void pair (day pillar): 辰巳')
    expect(stable).toContain('  hour unknown (three-pillar reading)')
  })

  it('B3: natal half-trine names the element and the absent third branch', async () => {
    const { stable } = await buildDestinyContext(B3, DEC6, 'en', undefined, SAJU_ONLY)
    expect(stable).toContain('  亥-卯 Branch half-trine (Wood; 未 absent)')
  })

  it('KO pairs: 강약 5단계 · 확신도 · 조후(보조) · 공망(일주 기준)', async () => {
    const { stable } = await buildDestinyContext(A, DEC7, 'ko', undefined, SAJU_ONLY)
    expect(stable).toContain('일간: 庚경(양금) 신약 유근 · 강약 5단계: 신약')
    expect(stable).toContain('격국: 편관격 (확신도 중: 월지 본기 기준, 투출 미확인)')
    expect(stable).toContain('조후(보조·참고; 최종은 용신 줄): 水 (열)')
    expect(stable).toContain('공망(일주 기준): 申酉')
    const b3 = await buildDestinyContext(B3, DEC6, 'ko', undefined, SAJU_ONLY)
    expect(b3.stable).toContain('  亥-卯 반합(목; 未 없음)')
  })
})

describe('S25 / S26 / S27 — dated period lines on one timeline', () => {
  it('A on 2026-12-07: daeun, annual and monthly windows with the next pillar start', async () => {
    const { daily } = await buildDestinyContext(A, DEC7, 'en', undefined, SAJU_ONLY)
    // F4: 대운 경계는 3일=1년의 정밀 시각(바닥 나이 날짜 2023-05-15 가 아님).
    expect(daily).toContain(
      'daeun now 丁丑 from around 2023-07-09 · next 丙子 from around 2033-07-09'
    )
    expect(daily).toContain(
      'Annual 2026 丙午 (Seven Killings/Direct Officer = Officer-Killings Mix) from 2026-02-04 [mixed: pressure in home and family; warmth in work, and in ideas and creative work] · next 2027 丁未 (Direct Officer/Direct Resource) from 2027-02-04 · 丁未 to natal: [mixed: a jolt in ideas and creative work; warmth in home and family] 未午 union year · 丁癸 clash hour'
    )
    expect(daily).toContain(
      'saju year turns at Ipchun 2027-02-04 (not Lunar New Year, which is 2027-02-07 on the Korean calendar)'
    )
    expect(daily).toContain(
      'Monthly 庚子 (Companion/Hurting Officer) from 2026-12-07 (began today) [pressing: quiet friction in ideas and creative work; a jolt in home and family] · next 辛丑 from 2027-01-05'
    )
    // 연도 없는 MM-DD 는 어디에도 없고, 포함 끝(~)은 '## AT A GLANCE'(머리말이 'A~B = A부터 B까지'라고
    // 적는 엔진 묶음 — 3차 블라인드 뒤)에만 있다. 기간 줄은 여전히 'from' · 'next … from'.
    expect(daily).not.toMatch(/(^|[^\d-])\d\d-\d\d(?![\d-])/m)
    const glanceAt = daily.indexOf('\n## AT A GLANCE')
    expect(glanceAt).toBeGreaterThan(0)
    const outsideGlance = daily.slice(0, glanceAt) + daily.slice(daily.indexOf('\n## DAILY'))
    expect(outsideGlance).not.toMatch(/\d~\d{4}|\d~\d\d-/m)
  })

  it('A on 2026-12-06: the monthly window still 己亥, next 庚子 from 12-07 (no "began today")', async () => {
    const { daily } = await buildDestinyContext(A, DEC6, 'en', undefined, SAJU_ONLY)
    const line = daily.split('\n').find((l) => l.startsWith('Monthly ')) ?? ''
    expect(line).toMatch(
      /^Monthly 己亥 \([^)]*\) from 2026-11-07 \[pressing: [^\]]+\] · next 庚子 from 2026-12-07$/
    )
    expect(line).not.toContain('began today')
    // 다음 월주가 ## MONTHS AHEAD 첫 줄.
    expect(section(daily, '## MONTHS AHEAD').split('\n')[1]).toBe(
      '2026-12-07 庚子 (Companion/Hurting Officer): [pressing: quiet friction in ideas and creative work; a jolt in home and family] 子午 clash year · 子辰 half-trine day (申 absent) · 子未 harm,resentment hour'
    )
  })

  it('KO: 현재 대운 · 세운 · 월운 날짜와 (오늘 시작)', async () => {
    const { daily } = await buildDestinyContext(A, DEC7, 'ko', undefined, SAJU_ONLY)
    expect(daily).toContain('현재 대운 丁丑 2023-07-09쯤부터 · 다음 丙子 2033-07-09쯤부터')
    expect(daily).toContain(
      '세운 2026 丙午 (편관/정관 = 관살혼잡) 2026-02-04부터 [섞임: 집과 가족에 압박; 일·계획과 창작에 온기] · 다음 2027 丁未 (정관/정인) 2027-02-04부터 · 丁未 원국 관계: [섞임: 계획과 창작에 흔들림; 집과 가족에 온기] 未午 육합 년 · 丁癸 충 시'
    )
    expect(daily).toContain('사주 해는 입춘 2027-02-04에 바뀜 (설날 2027-02-07이 아님)')
    expect(daily).toContain(
      '월운 庚子 (비견/상관) 2026-12-07부터 (오늘 시작) [버거움: 계획과 창작에 잔잔한 마찰; 집과 가족에 흔들림] · 다음 辛丑 2027-01-05부터'
    )
  })

  it('B3 (Los Angeles, city unknown): windows are in the birth zone, dated', async () => {
    const { daily } = await buildDestinyContext(B3, DEC6, 'en', undefined, SAJU_ONLY)
    expect(daily).toContain(
      'daeun now 乙亥 from around 2026-09-28 · next 甲戌 from around 2036-09-28'
    )
    expect(daily).toContain(
      'from 2026-12-06 (began today) [mixed: pressure in work; warmth in home and family] · next 辛丑 from 2027-01-05'
    )
    // 2027 입춘은 LA 날짜로 02-03.
    expect(daily).toContain(
      'from 2026-02-03 [pressing: a jolt in love and people; strain in work] · next 2027 丁未 (Direct Officer/Direct Resource) from 2027-02-03'
    )
    expect(daily).toContain('saju year turns at Ipchun 2027-02-03 (not Lunar New Year')
  })
})

describe('S32 / S34 — luck × natal cross lines carry every relation', () => {
  it('A: harm · resentment, break, stem clash, half-trine with the absent branch', async () => {
    const { daily } = await buildDestinyContext(A, DEC7, 'en', undefined, SAJU_ONLY)
    const cross = daily.slice(daily.indexOf('cross:'), daily.indexOf('## DAILY'))
    for (const l of [
      '  Decade 丑 ↔ year 午 Branch harm · Resentment',
      '  Decade 丑 ↔ day 辰 Branch break',
      '  Decade 丁 ↔ hour 癸 Stem clash',
      '  Decade 丑 ↔ hour 未 Branch clash',
      '  Annual 午 ↔ year 午 Branch punishment (午午刑 / Wu-Wu Punishment)',
      '  Annual 午 ↔ hour 未 Branch union',
      '  Monthly 子 ↔ year 午 Branch clash',
      '  Monthly 子 ↔ day 辰 Branch half-trine (Water; 申 absent)',
      '  Monthly 子 ↔ hour 未 Branch harm · Resentment',
      // 천간합은 합화 오행만 — "化 미완 가능" 같은 원소 개수 추론은 싣지 않는다(doctrine-F7).
      '  Annual 丙 ↔ month 辛 Stem combine (combine→Water)',
    ])
      expect(cross).toContain(l)
    expect(daily).not.toMatch(/may not complete|化미완|미완/)
    // 일진 교차 줄은 DAILY 블록 행 꼬리로 옮겼다(S31).
    expect(cross).not.toMatch(/^ {2}Daily /m)
  })

  it('C: daeun in natal void, completed trine (not a half-trine), no hour relation', async () => {
    const { daily } = await buildDestinyContext(C, DEC7, 'en', undefined, SAJU_ONLY)
    expect(daily).toContain(
      'daeun now 丙辰 from around 2018-11-11 · next 乙卯 from around 2028-11-10'
    )
    expect(daily).toContain('  Decade 辰 in natal void (辰巳)')
    expect(daily).toContain('  Monthly 子 ↔ year 辰·month 申 Branch trine → Water (申子辰)')
    expect(daily).not.toMatch(/Monthly 子 ↔ (year 辰|month 申) Branch half-trine/)
    expect(daily).not.toMatch(/↔ (\S+·)?hour /)
  })

  it('KO: 해·원진 / 반합(수; 申 없음) / 삼합 / 공망', async () => {
    const a = await buildDestinyContext(A, DEC7, 'ko', undefined, SAJU_ONLY)
    expect(a.daily).toContain('  대운丑 ↔ 년午 해·원진')
    expect(a.daily).toContain('  월운子 ↔ 일辰 반합(수; 申 없음)')
    expect(a.daily).toContain('  세운丙 ↔ 월辛 합 (合→水)')
    expect(a.daily).not.toMatch(/化미완|미완/)
    const c = await buildDestinyContext(C, DEC7, 'ko', undefined, SAJU_ONLY)
    expect(c.daily).toContain('  대운 辰 일주 공망(辰巳) 해당')
    expect(c.daily).toContain('  월운庚 ↔ 일乙 합 (合→金)')
    expect(c.daily).toContain('  월운子 ↔ 년辰·월申 삼합(수, 申子辰)')
  })
})

describe('S31 — DAILY rows carry relations to natal year/month/day/hour', () => {
  it('A: header names the four pillars; rows list kinds + pillars + void', async () => {
    const { daily } = await buildDestinyContext(A, DEC7, 'en', undefined, SAJU_ONLY)
    const block = section(daily, '## DAILY')
    expect(block.split('\n')[0]).toBe(
      '## DAILY (14 days · day pillar (ten-gods rel. to day master 庚) [engine verdict] · relations to natal year/month/day/hour)'
    )
    expect(block).toContain(
      '2026-12-07 Mon (today) 乙卯 (Direct Wealth/Direct Wealth) [mixed: quiet friction in love and people; warmth in home and family, and in your own pace] · 乙庚 combine year,day · 卯午 break year · 乙辛 clash month · 卯辰 harm day · 卯未 half-trine hour (亥 absent)'
    )
    expect(block).toContain(
      '2026-12-12 Sat 庚申 (Companion/Companion) [mixed: weak for new starts] · 申巳 union,punishment,break month · void 申'
    )
    expect(block).toContain(
      '2026-12-08 Tue (tomorrow) 丙辰 (Seven Killings/Indirect Resource) [mixed: pressure in love and people; warmth in work] · 丙辛 combine month · 辰辰 punishment day'
    )
  })

  it('C (time unknown): header drops /hour, rows never cite the hour pillar, completed trine row', async () => {
    const { daily } = await buildDestinyContext(C, DEC7, 'en', undefined, SAJU_ONLY)
    const block = section(daily, '## DAILY')
    expect(block.split('\n')[0]).toBe(
      '## DAILY (14 days · day pillar (ten-gods rel. to day master 乙) [engine verdict] · relations to natal year/month/day)'
    )
    expect(block).not.toMatch(/\bhour\b/)
    expect(block).toContain(
      '2026-12-08 Tue (tomorrow) 丙辰 (Hurting Officer/Direct Wealth) [mixed: pressure in home and family; weak for new starts] · 辰辰 punishment year · void 辰'
    )
    expect(block).toContain(
      '2026-12-09 Wed 丁巳 (Eating God/Hurting Officer) [mixed: weak for new starts] · 巳申 union,punishment,break month · void 巳'
    )
    // 시주를 모르면 빠진 지지가 시지에 있을 수도 있다 — "absent" 대신 년/월/일에 없다고만(doctrine-F9).
    expect(block).toContain(
      '2026-12-07 Mon (today) 乙卯 (Companion/Companion) [mixed: quiet friction in home and family, and in work; warmth in work] · 卯辰 harm year · 乙庚 combine month · 卯申 resentment month · 卯未 half-trine day (亥 not in year/month/day)'
    )
    expect(block).not.toContain('absent')
    const ko = section(
      (await buildDestinyContext(C, DEC7, 'ko', undefined, SAJU_ONLY)).daily,
      '## 일진'
    )
    expect(ko).toContain('卯未 반합 일 (亥 년/월/일에 없음)')
    expect(ko).not.toMatch(/\(亥 없음\)/)
  })

  it('B3 time unknown: natal half-trine names the missing branch as not in year/month/day', async () => {
    const b3NoTime: DestinyBirth = { ...B3, birthTime: '12:00', birthTimeUnknown: true }
    const en = await buildDestinyContext(b3NoTime, DEC6, 'en', undefined, SAJU_ONLY)
    expect(en.stable).toContain('  亥-卯 Branch half-trine (Wood; 未 not in year/month/day)')
    expect(en.stable).not.toContain('未 absent')
    const ko = await buildDestinyContext(b3NoTime, DEC6, 'ko', undefined, SAJU_ONLY)
    expect(ko.stable).toContain('未 년/월/일에 없음')
  })

  it('B3: completed trine in a DAILY row names the trio, pillars and element', async () => {
    const { daily } = await buildDestinyContext(B3, DEC6, 'en', undefined, SAJU_ONLY)
    expect(daily).toContain(
      '2026-12-11 Fri 己未 (Direct Resource/Direct Resource) [mixed] · 未子 harm,resentment day · 未亥卯 trine year,month (Wood)'
    )
  })

  it('KO rows keep the 일진 14일 header anchor and the 공망 tail', async () => {
    const { daily } = await buildDestinyContext(A, DEC7, 'ko', undefined, SAJU_ONLY)
    expect(daily).toContain(
      '## 일진 14일 (일주(십신: 본인 일간 庚 기준) [엔진 판정] · 원국 년/월/일/시 관계)'
    )
    expect(daily).toContain(
      '2026-12-12 토 庚申 (비견/비견) [섞임: 새로 시작하기엔 약함] · 申巳 육합,형,파 월 · 공망 申'
    )
    expect(daily).toContain(
      '2026-12-13 일 辛酉 (겁재/겁재) [순함: 새로 시작하기엔 약함] · 酉巳 반합 월 (丑 없음) · 酉辰 육합 일 · 공망 酉'
    )
  })
})

describe("one clock — the viewer's date labels the header, opens DAILY a day early and carries the (today)/(tomorrow) tags", () => {
  const LA_DEC6 = { tz: 'America/Los_Angeles', day: { year: 2026, month: 12, day: 6 } }

  it('EN: header names both dates; DAILY starts at the viewer date, tagged today; 15 rows', async () => {
    const { daily } = await buildDestinyContext(A, DEC7, 'en', undefined, SAJU_ONLY, LA_DEC6)
    expect(daily.split('\n')[0]).toBe(
      "# Today: 2026-12-07 (dates: Asia/Seoul) · viewer's local date: 2026-12-06 (America/Los_Angeles)"
    )
    const block = section(daily, '## DAILY').split('\n').filter(Boolean)
    expect(block).toHaveLength(16)
    expect(block[0]).toMatch(/^## DAILY \(15 days · /)
    // H4: (today)/(tomorrow) follow the user's (viewer's) date; the rows stay on the birth-tz clock.
    expect(block[1]).toMatch(/^2026-12-06 Sun \(today\) 甲寅 /)
    expect(block[2]).toMatch(/^2026-12-07 Mon \(tomorrow\) 乙卯 /)
    expect(block[3]).toMatch(/^2026-12-08 Tue 丙辰 /)
    expect(daily).not.toContain("viewer's today")
    expect(block.at(-1)).toMatch(/^2026-12-20 Sun 戊辰 /)
    // everything but the header, DAILY and the relative '(began today)' marker is the birth-tz
    // reading — same as without a viewer. The month began on the Seoul date 12-07, the viewer's
    // tomorrow, so the viewer's context keeps the date and drops the marker (H4 follow-up).
    const plain = (await buildDestinyContext(A, DEC7, 'en', undefined, SAJU_ONLY)).daily
    expect(plain).toMatch(/from 2026-12-07 \(began today\) \[[^\]]+\] · next 辛丑/)
    expect(daily).toMatch(
      /Monthly 庚子 \(Companion\/Hurting Officer\) from 2026-12-07 \[[^\]]+\] · next 辛丑/
    )
    // the glance's next-days line follows the DAILY rows from the viewer's date (15 days here)
    expect(daily).toMatch(/^next 15 days \(pressing month through 2027-01-04\): .*2026-12-06/m)
    expect(plain).toMatch(/^next 14 days \(pressing month through 2027-01-04\): /m)
    const cut = (t: string) =>
      t
        .slice(t.indexOf('\n'), t.indexOf('## DAILY'))
        .replace(' (began today)', '')
        .replace(/^next \d+ days[ :].*$/m, '')
    expect(cut(daily)).toBe(cut(plain))
  })

  it('viewer ahead of the birth zone: (today) moves to the viewer date; DAILY still starts at the birth-tz date', async () => {
    const seoulAhead = { tz: 'Asia/Seoul', day: { year: 2026, month: 12, day: 7 } }
    const la: DestinyBirth = {
      ...A,
      timezone: 'America/Los_Angeles',
      latitude: 34.05,
      longitude: -118.24,
    }
    const { daily } = await buildDestinyContext(la, DEC6, 'en', undefined, SAJU_ONLY, seoulAhead)
    expect(daily.split('\n')[0]).toBe(
      "# Today: 2026-12-06 (dates: America/Los_Angeles) · viewer's local date: 2026-12-07 (Asia/Seoul)"
    )
    const block = section(daily, '## DAILY').split('\n')
    expect(block[0]).toMatch(/^## DAILY \(14 days · /)
    expect(block[1]).toMatch(/^2026-12-06 Sun [甲乙丙丁戊己庚辛壬癸]/)
    expect(block[2]).toMatch(/^2026-12-07 Mon \(today\) /)
    expect(block[3]).toMatch(/^2026-12-08 Tue \(tomorrow\) /)
  })

  it("KO: 머리줄 '보는 사람 현지 날짜', (오늘)/(내일) 표지는 보는 사람 날짜 기준", async () => {
    const { daily } = await buildDestinyContext(A, DEC7, 'ko', undefined, SAJU_ONLY, LA_DEC6)
    expect(daily.split('\n')[0]).toContain('보는 사람 현지 날짜: 2026-12-06 (America/Los_Angeles)')
    expect(daily).toContain('## 일진 15일 (')
    expect(daily).toMatch(/2026-12-06 일 \(오늘\) 甲寅 /)
    expect(daily).toMatch(/2026-12-07 월 \(내일\) 乙卯 /)
    expect(daily).not.toContain('보는 사람 오늘')
  })
})

describe('D4 / D5 / D8 — next annual relations and ## MONTHS AHEAD', () => {
  it('D: next annual 丁未 relations; MONTHS AHEAD = 11 month pillars from 2027-01-05 with relations and void', async () => {
    const { daily } = await buildDestinyContext(D, DEC7, 'en', undefined, SAJU_ONLY)
    expect(daily).toContain(
      '· next 2027 丁未 (Seven Killings/Indirect Resource) from 2027-02-04 · 丁未 to natal: [pressing: quiet friction in work, and in ideas and creative work; warmth in home and family] 未午 union year · 未子 harm,resentment month,hour'
    )
    const block = section(daily, '## MONTHS AHEAD').trim().split('\n')
    expect(block[0]).toBe(
      '## MONTHS AHEAD (solar-term start date, month pillar (ten-gods rel. to day master 辛): [engine verdict: strongest reasons] relations to natal year/month/day/hour)'
    )
    const rows = block.slice(1)
    expect(rows).toHaveLength(11)
    expect(rows[0]).toBe(
      '2027-01-05 辛丑 (Companion/Indirect Resource): [pressing: a jolt in love and people; quiet friction in home and family] 丑午 harm,resentment year · 丑子 union month,hour · 丑未 clash day'
    )
    // 다음 세운이 시작되는 달 = 입춘 — 설날이 아니라고 그 줄에 적는다.
    expect(rows[1]).toBe(
      '2027-02-04 壬寅 (Hurting Officer/Direct Wealth) (Ipchun: the saju year turns; not Lunar New Year): [supportive: help in home and family] 寅午 half-trine year (戌 absent)'
    )
    expect(rows.filter((r) => r.includes('Ipchun'))).toHaveLength(1)
    expect(rows.map((r) => r.slice(0, 13))).toEqual([
      '2027-01-05 辛丑',
      '2027-02-04 壬寅',
      '2027-03-06 癸卯',
      '2027-04-05 甲辰',
      '2027-05-06 乙巳',
      '2027-06-06 丙午',
      '2027-07-07 丁未',
      '2027-08-08 戊申',
      '2027-09-08 己酉',
      '2027-10-08 庚戌',
      '2027-11-08 辛亥',
    ])
    expect(rows[9]).toContain('· void 戌')
    expect(rows[10]).toBe(
      '2027-11-08 辛亥 (Companion/Hurting Officer): [steady: weak for new starts] void 亥'
    )
    expect(block.join('\n')).not.toMatch(VERDICT)
  })

  it('C (time unknown): MONTHS AHEAD drops the hour pillar; no-relation rows say so (ko/en)', async () => {
    const en = section(
      (await buildDestinyContext(C, DEC7, 'en', undefined, SAJU_ONLY)).daily,
      '## MONTHS AHEAD'
    )
    expect(en.split('\n')[0]).toContain('relations to natal year/month/day)')
    expect(en).not.toMatch(/\bhour\b/)
    expect(en).toContain(
      '2027-08-08 戊申 (Direct Wealth/Direct Officer): [steady] no natal relation'
    )
    // 다음 세운(丁未)과 같은 월주는 관계를 되풀이하지 않고 세운 줄을 가리킨다.
    expect(en).toContain(
      '2027-07-07 丁未 (Eating God/Indirect Wealth): [steady] same natal relations as next annual 丁未 above'
    )
    const ko = section(
      (await buildDestinyContext(C, DEC7, 'ko', undefined, SAJU_ONLY)).daily,
      '## 향후 월운'
    )
    expect(ko.split('\n')[0]).toBe(
      '## 향후 월운 (절입일 월주 (십성, 일간 乙 기준): [엔진 판정: 가장 센 이유] 원국 년/월/일 관계)'
    )
    expect(ko).toContain('2027-08-08 戊申 (정재/정관): [잔잔함] 원국 관계 없음')
    expect(ko).toContain('2027-07-07 丁未 (식신/편재): [잔잔함] 위 다음 세운 丁未 원국 관계와 같음')
    expect(ko).toContain(
      '2027-04-05 甲辰 (겁재/정재): [버거움: 일에 흔들림; 집과 가족에 압박; 새로 시작하기엔 약함] 辰辰 형 년 · 甲庚 충 월 · 공망 辰'
    )
  })

  it('C: natal day pillar carries the time-unknown alternative (critic gap 1)', async () => {
    const { stable } = await buildDestinyContext(C, DEC7, 'en', undefined, SAJU_ONLY)
    expect(stable).toContain('  day 乙未 Self/Indirect Wealth (甲午 if born before 00:32)')
    const ko = await buildDestinyContext(C, DEC7, 'ko', undefined, SAJU_ONLY)
    expect(ko.stable).toContain('(00:32 이전 출생이면 甲午)')
    // 시간을 알면 대안 없음.
    const a = await buildDestinyContext(A, DEC7, 'en', undefined, SAJU_ONLY)
    expect(a.stable).not.toContain('if born')
  })
})

// 해·달 줄의 판정 꼬리는 supportive/mixed/pressing/steady 낱말만 — good/bad·점수·등급 어휘는 여전히 없다.
describe('no verdict vocabulary in the engine fact lines (owner decision)', () => {
  for (const [id, b, now] of [
    ['A', A, DEC7],
    ['C', C, DEC7],
    ['D', D, DEC7],
    ['B3', B3, DEC6],
  ] as const) {
    it(`${id}: TIMING and DAILY blocks are judgement-free`, async () => {
      const { daily } = await buildDestinyContext(b, now, 'en', undefined, SAJU_ONLY)
      const timing = section(daily, '## TIMING')
      const rows = section(daily, '## DAILY')
      expect(timing.length).toBeGreaterThan(0)
      expect(rows.length).toBeGreaterThan(0)
      expect(timing).not.toMatch(VERDICT)
      expect(rows).not.toMatch(VERDICT)
    })
  }
})

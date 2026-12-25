/**
 * 엔진의 좋다·나쁘다 라벨이 모델에 닿지 않는다 — 세 모드(둘 다·사주만·점성만) × 두 언어 × 여러 사람의
 * 상담 데이터(stable·daily·그해 달마다·그 달의 날마다)와 시스템 프롬프트 전체를 훑는다.
 *
 * 왜 라벨을 뺐는지와 찾는 패턴은 tests/helpers/engineLabels.ts. 판정 함수(monthJudgment)는 쓰는 곳이
 * 없어져 지웠고, 같은 말이 다른 길로 다시 들어오면 이 테스트가 잡는다. 궁합 상담은
 * tests/app/api/compatibility/counselor/route.noLabels.real.node.test.ts 가 같은 일을 한다.
 *
 * '계산이 고른 때'(pickedTimes)만은 좋은 때와 힘든 때를 말한다 — 그 말(JUDGED_WORDS)은 꼭 그 블록에만 있고,
 * 블록도 옛 라벨과 시 같은 말은 쓰지 않는다. 점성만인 상담에는 하우스로 매긴 사랑의 해만, 시간까지 모르면 없다.
 *
 * 같은 글로 말투도 본다: 자료의 머리와 줄 이름에 '기운, 흐름, 하늘' 같은 말이 없다(tests/helpers/poeticWords.ts).
 *
 * 전역 setup 이 swisseph 를 모킹하므로 실제 천체력으로 돈다(점성 줄이 실제 모양이어야 훑는 뜻이 있다).
 *
 * @vitest-environment node
 */
import { expect, it, vi } from 'vitest'
import { ENGINE_LABELS, labelHit, type LabelLang } from '../../helpers/engineLabels'
import { JUDGED_WORDS, cutPicked, pickedParts } from '../../helpers/pickedBlock'
import { poeticHit } from '../../helpers/poeticWords'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../../helpers/realEphemeris')
const { buildWholeContext: buildDestinyContext } = await import('../../helpers/wholeContext')
const { buildCounselorMonthDays, buildCounselorYearDetail } =
  await import('@/lib/destiny/counselorContextCache')
const { buildDestinyCounselorPrompt } = await import('@/lib/prompts/destinyCounselorPrompt')

const hit = (text: string, lang: LabelLang) => labelHit(text, ENGINE_LABELS[lang])

const PEOPLE = {
  // 지금 대운·올해·이달이 원국과 두루 부딪히는 사람(옛 판정이 가장 많이 붙던 차트)
  seoul: {
    birthDate: '1990-05-15',
    birthTime: '14:30',
    gender: 'female' as const,
    timezone: 'Asia/Seoul',
    latitude: 37.5665,
    longitude: 126.978,
  },
  chicagoNoTime: {
    birthDate: '1988-11-02',
    birthTime: '12:00',
    birthTimeUnknown: true,
    gender: 'male' as const,
    timezone: 'America/Chicago',
    latitude: 41.8781,
    longitude: -87.6298,
  },
  london: {
    birthDate: '1971-08-30',
    birthTime: '03:20',
    gender: 'male' as const,
    timezone: 'Europe/London',
    latitude: 51.5074,
    longitude: -0.1278,
  },
}
const MODES = {
  both: { saju: true, astro: true },
  'saju only': { saju: true, astro: false },
  'astrology only': { saju: false, astro: true },
}
const TODAY = new Date(Date.UTC(2026, 11, 23, 12))

describeRealEphemeris('no good/bad label reaches the model', () => {
  for (const [mode, sources] of Object.entries(MODES))
    for (const lang of ['en', 'ko'] as const)
      it(`${mode} · ${lang}: stable, daily, year detail and month days`, async () => {
        for (const p of Object.values(PEOPLE)) {
          const { stable, daily } = await buildDestinyContext(p, TODAY, lang, undefined, sources)
          expect(hit(stable, lang)).toBeNull()
          expect(hit(daily, lang)).toBeNull()
          const detail = buildCounselorYearDetail(
            p,
            lang,
            sources,
            ['How was 2019 for me, and what about 2034? 2019년과 2034년은요?'],
            TODAY
          )
          if (sources.saju) expect(detail.length).toBeGreaterThan(500)
          else expect(detail).toBe('')
          expect(hit(detail, lang)).toBeNull()
          const ask = ['Best and worst days in March 2027? 2027년 3월에 좋은 날과 나쁜 날은요?']
          const days = await buildCounselorMonthDays(p, lang, sources, ask, TODAY)
          expect(days).toContain(
            lang === 'en' ? '## MONTH DAYS 2027-03' : '## 그 달의 날마다 2027-03'
          )
          expect(days.split('\n').length).toBeGreaterThan(sources.saju ? 33 : 8)
          expect(hit(days, lang)).toBeNull()
          // 표의 머리와 줄 이름도 시처럼 말하지 않는다 — 모델은 읽은 말을 따라 한다.
          expect(poeticHit([stable, daily, detail, days].join('\n'), lang)).toBeNull()
          // 좋고 힘들다는 말은 고른 때의 블록에만 있고, 그 블록은 맨 끝이다.
          const { block, rest } = cutPicked(daily, lang)
          expect(labelHit([stable, rest, detail, days].join('\n'), JUDGED_WORDS[lang])).toBeNull()
          const parts = [...pickedParts(block)]
          expect(parts).toHaveLength(sources.saju ? 4 : 'birthTimeUnknown' in p ? 0 : 1)
          for (const [, rows] of parts) expect(rows.length).toBeGreaterThan(0)
          if (block) expect(daily.trimEnd().endsWith(block)).toBe(true)
          if (!sources.saju)
            expect(block).not.toMatch(
              /[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]|십성|partner star/
            )
          if (!sources.astro) expect(block).not.toMatch(/하우스|목성|토성|house|Jupiter|Saturn/)
          // 라벨을 뺀 자리에 사실이 있다 — 그 모드의 시기 줄이 비지 않았다.
          if (sources.saju)
            expect(`${stable}\n${daily}`).toMatch(
              lang === 'en'
                ? /: (?:Wood|Fire|Earth|Metal|Water) (?:balancing|helper|burdening|rival|neither)/
                : /: [목화토금수]\([용희기구한]신\)/
            )
        }
      })

  it('the system prompt neither uses the labels nor tells it to follow a verdict', () => {
    for (const sources of Object.values(MODES)) {
      expect(hit(buildDestinyCounselorPrompt('en', sources), 'en')).toBeNull()
      expect(hit(buildDestinyCounselorPrompt('ko', sources), 'ko')).toBeNull()
    }
  })

  it('the patterns do catch the old labels', () => {
    // 이 테스트가 헛돌지 않게 — 예전 판정 함수가 줄 끝에 붙이던 꼬리 그대로 두 언어 모두 걸린다.
    for (const t of [
      '[steady]',
      '[mixed: pressure and warmth in love]',
      '[pressing: a jolt in love and people]',
      '[supportive: warmth in work]',
      'pressing love- work- home+, weak start',
      'no help 2027-01-05~2027-02-03',
    ])
      expect(hit(t, 'en')).not.toBeNull()
    for (const t of [
      '[잔잔함]',
      '[버거움: 연애와 인간관계에 흔들림]',
      '[순함: 일에 도움]',
      '일에 도움이 되는',
    ])
      expect(hit(t, 'ko')).not.toBeNull()
    for (const t of ['버거움 연애- 일- 집+, 새 시작 약함', '연애와 인간관계: 온기 2027-01-05'])
      expect(hit(t, 'ko')).not.toBeNull()
    // 사실의 이름은 걸리지 않는다.
    expect(hit('Metal balancing/Water rival · 子卯 punishment month · seat union', 'en')).toBeNull()
    expect(hit('금(용신)/수(구신) · 子卯 형 월 · 일지 합', 'ko')).toBeNull()
  })
})

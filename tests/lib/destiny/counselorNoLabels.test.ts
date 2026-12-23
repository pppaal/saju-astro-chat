/**
 * 엔진의 좋다·나쁘다 라벨이 모델에 닿지 않는다 — 세 모드(둘 다·사주만·점성만) × 두 언어 × 여러 사람의
 * 상담 데이터(stable·daily·그해 달마다)와 시스템 프롬프트 전체를 훑는다.
 *
 * 왜: 예전 판정(supportive/mixed/pressing/steady, love+ work- …)은 합과 충을 더하고 뺀 것이라 그 시기가
 * 차트에 필요한 기운을 가져오는지를 보지 않았고, 그 라벨 위에 쓴 답은 어둡게 기울었다. 이제 상담사는
 * 계산된 사실만 받고 저울질을 직접 한다. 판정 함수(monthJudgment)는 다른 곳(궁합)이 쓰므로 그대로
 * 있고, 운명 상담 데이터에 다시 새어 들면 이 테스트가 잡는다.
 *
 * 전역 setup 이 swisseph 를 모킹하므로 실제 천체력으로 돈다(점성 줄이 실제 모양이어야 훑는 뜻이 있다).
 *
 * @vitest-environment node
 */
import { expect, it, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../../helpers/realEphemeris')
const { buildDestinyContext } = await import('@/lib/destiny/counselorContext')
const { buildCounselorYearDetail } = await import('@/lib/destiny/counselorContextCache')
const { buildDestinyCounselorPrompt } = await import('@/lib/prompts/destinyCounselorPrompt')
const { judgeLuckRelations, formatLuckJudgment } = await import('@/lib/destiny/monthJudgment')

/** 옛 라벨 — 톤, 이유 말, 영역 표시(+ - ±), 다시 묶은 구간의 이름. */
const LABELS: Record<'en' | 'ko', RegExp> = {
  en: /\b(?:supportive|pressing|steady|mixed|verdicts?|jolt|strain(?:ed)?|friction|warmth|no help|heavy runs?|hard stretch(?:es)?|weak start|weak for new starts)\b|\bpressure (?:in|and warmth)\b|\bact \d{4}-|\b(?:love|work|home|ideas|you)[+±-](?=[\s,·]|$)/im,
  ko: /순함|섞임|버거움|버거운|잔잔함|잔잔한 마찰|흔들림|삐걱임|마찰|온기|도움 없음|움직일 때 \d{4}-|무거운 구간|힘든 구간|판정|새 시작 약함|새로 시작하기엔 약함|에 (?:압박|도움)|(?:연애|일|집|나 자신|계획)[+±-](?=[\s,·]|$)/m,
}

const hit = (text: string, lang: 'en' | 'ko') => {
  const m = text.match(LABELS[lang])
  // 어디서 샜는지 바로 보이게 그 줄을 낸다.
  return m ? text.slice(Math.max(0, m.index! - 60), m.index! + 60) : null
}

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
      it(`${mode} · ${lang}: stable, daily and year detail`, async () => {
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
      // 'no legal verdicts' 는 돌봄의 선(법적 판단 금지)이라 시기의 판정이 아니다.
      const en = buildDestinyCounselorPrompt('en', sources).replace('no legal verdicts', '')
      expect(hit(en, 'en')).toBeNull()
      expect(hit(buildDestinyCounselorPrompt('ko', sources), 'ko')).toBeNull()
    }
  })

  it('the patterns do catch the old labels', () => {
    // 이 테스트가 헛돌지 않게 — 판정 함수가 내는 꼬리는 두 언어 모두 걸린다.
    for (const lang of ['en', 'ko'] as const)
      for (const rels of [
        [],
        [{ kind: '지지충', natalPillar: 'day', luckChar: '子', natalChar: '午' }],
        [{ kind: '지지육합', natalPillar: 'month', luckChar: '子', natalChar: '丑' }],
        [
          { kind: '지지형', natalPillar: 'year', luckChar: '子', natalChar: '卯' },
          { kind: '천간합', natalPillar: 'month', luckChar: '甲', natalChar: '己' },
        ],
      ] as Parameters<typeof judgeLuckRelations>[0][])
        expect(hit(formatLuckJudgment(judgeLuckRelations(rels, lang), lang), lang)).not.toBeNull()
    for (const t of ['pressing love- work- home+, weak start', 'no help 2027-01-05~2027-02-03'])
      expect(hit(t, 'en')).not.toBeNull()
    for (const t of ['버거움 연애- 일- 집+, 새 시작 약함', '연애와 인간관계: 온기 2027-01-05'])
      expect(hit(t, 'ko')).not.toBeNull()
    // 사실의 이름은 걸리지 않는다.
    expect(hit('Metal balancing/Water rival · 子卯 punishment month · seat union', 'en')).toBeNull()
    expect(hit('금(용신)/수(구신) · 子卯 형 월 · 일지 합', 'ko')).toBeNull()
  })
})

/**
 * 궁합 코드 판정 — 판정 SSOT(compatBandVerdict · 헤드라인 점수)와 끌림/마찰 고르기(compatCodeVerdict) 단위
 * 테스트. 천체력 없이 사주 기둥(과 손으로 만든 시너스트리 줄)으로 돌린다(실제 천체력은 parity real 테스트).
 */
import { describe, it, expect } from 'vitest'
import {
  compatBandTotal,
  compatVerdictText,
  compatVerdictTier,
  compatVerdictTotal,
} from '@/lib/compatibility/compatBandVerdict'
import {
  buildCompatCodeVerdict,
  formatCompatCodeVerdict,
  PLANET_WORDS,
  TONE_WORDS,
  VERDICT_WORDS,
} from '@/lib/compatibility/compatCodeVerdict'
import { buildCompatReport, type CompatReport } from '@/lib/compatibility/compatReport'
import {
  buildFreeCompatNarrative,
  compatHeadlineGrade,
  compatHeadlineScore,
} from '@/lib/compatibility/freeReport/buildNarrative'
import type { SynAspectView, SynOverlayView } from '@/lib/compatibility/synastryView'

const P = (s: string) => s.split(' ').map((x) => ({ stem: x[0], branch: x[1] }))

describe('compatBandVerdict', () => {
  it('band total = rounded mean of the bars present; null when none', () => {
    expect(compatBandTotal(null)).toBeNull()
    expect(compatBandTotal({})).toBeNull()
    expect(compatBandTotal({ eastern_hap: 60, eastern_chung: 85 })).toBe(73)
    expect(
      compatBandTotal({
        eastern_hap: 100,
        eastern_chung: 70,
        elements_match: 40,
        synastry_harmonic: 80,
        synastry_tension: 60,
      })
    ).toBe(70)
  })
  it('verdict tiers at 90 / 75 / 60 / 45 with ko/en labels', () => {
    expect([90, 89, 75, 74, 60, 59, 45, 44].map(compatVerdictTier)).toEqual([
      'profound',
      'complementary',
      'complementary',
      'moderate',
      'moderate',
      'challenging',
      'challenging',
      'apart',
    ])
    expect(compatVerdictText(52, 'en')).toBe('Challenging — mind the friction zones')
    expect(compatVerdictText(80, 'ko')).toBe('다른 결이 서로 보완 — 깊되 살짝 자극도')
  })
  it('verdict total = the headline score when there is one, else the bar mean', () => {
    const band = {
      eastern_hap: 40,
      eastern_chung: 40,
      elements_match: 40,
      synastry_harmonic: 100,
      synastry_tension: 40,
    }
    expect(compatBandTotal(band)).toBe(52)
    expect(compatVerdictTotal(77, band)).toBe(77)
    expect(compatVerdictTotal(null, band)).toBe(52)
    expect(compatVerdictTotal(undefined, band)).toBe(52)
    expect(compatVerdictTotal(Number.NaN, band)).toBe(52)
    expect(compatVerdictTotal(120, band)).toBe(100)
    expect(compatVerdictTotal(null, null)).toBeNull()
  })
})

describe('headline score — one rule for the free page, the pop-up and the chat', () => {
  const pillarsA = P('庚午 辛巳 庚辰 癸未')
  const pillarsB = P('戊辰 壬戌 辛酉 壬辰')
  const report = buildCompatReport({
    astroA: null,
    astroB: null,
    pillarsA,
    pillarsB,
    genderA: 'female',
    genderB: 'male',
    lang: 'en',
  })

  it('buildCompatReport carries the free page number as headlineScore', () => {
    const page = buildFreeCompatNarrative(report, { labelA: 'Ann', labelB: 'Ben', lang: 'en' })
    expect(typeof report.headlineScore).toBe('number')
    expect(report.headlineScore).toBe(page.overallScore)
    // 이름·언어와 무관(신호 극성만) — 상담이 고정 라벨로 다시 계산해도 같은 값.
    const ko = buildFreeCompatNarrative(report, { labelA: '지은', labelB: '민호', lang: 'ko' })
    expect(ko.overallScore).toBe(page.overallScore)
    expect(compatHeadlineScore(report)).toBe(page.overallScore)
    // JSON 왕복(라우트 → 페이지) 뒤에도 같은 값.
    const wire = JSON.parse(JSON.stringify(report)) as CompatReport
    expect(
      buildFreeCompatNarrative(wire, { labelA: 'A', labelB: 'B', lang: 'en' }).overallScore
    ).toBe(report.headlineScore)
    expect(compatHeadlineGrade(page.overallScore as number, 'en')).toBe(page.overallGrade)
    expect(compatHeadlineGrade(page.overallScore as number, 'ko')).toBe(ko.overallGrade)
  })

  it('chat [VERDICT] = page number + the plain words of the page band + page grade (EN and KO)', () => {
    const score = report.headlineScore as number
    for (const lang of ['en', 'ko'] as const) {
      const v = buildCompatCodeVerdict({
        report,
        lang,
        scope: 'both',
        nameA: 'Ann',
        nameB: 'Ben',
        genderA: 'female',
        genderB: 'male',
        pillarsA,
        pillarsB,
      })
      expect(v.total).toBe(score)
      const words = VERDICT_WORDS[compatVerdictTier(score)][lang]
      const tone = TONE_WORDS[report.crossVerdict!.tone][lang]
      expect(v.verdict).toBe(words)
      expect(v.grade).toBe(compatHeadlineGrade(score, lang))
      const line = formatCompatCodeVerdict(v, lang).split('\n')[1]
      expect(line).toBe(
        lang === 'en'
          ? `[VERDICT] ${words} · ${compatHeadlineGrade(score, 'en')} (score ${score}/100, the same as the compatibility page and the couple chart; never say the number) · overall: ${tone}`
          : `[총평] ${words} · ${compatHeadlineGrade(score, 'ko')} (점수 ${score}/100 — 궁합 페이지·궁합 차트와 같은 값, 숫자는 말하지 않음) · 전체: ${tone}`
      )
    }
  })

  it('a report without headlineScore (hand-built) is scored by the same builder', () => {
    const { headlineScore, ...bare } = report
    const v = buildCompatCodeVerdict({ report: bare as CompatReport, lang: 'en', scope: 'both' })
    expect(v.total).toBe(headlineScore)
  })

  it('no headline (friction-only signals) → bar mean, no grade', () => {
    const v = buildCompatCodeVerdict({
      report: { ...report, headlineScore: null },
      lang: 'en',
      scope: 'both',
    })
    expect(v.total).toBe(compatBandTotal(report.band))
    expect(v.grade).toBeNull()
    expect(formatCompatCodeVerdict(v, 'en').split('\n')[1]).toMatch(
      /^\[VERDICT\] [^·]+ \(score \d+\/100, the same as/
    )
  })
})

describe('compatCodeVerdict (astro side)', () => {
  const asp = (
    aKey: string,
    bKey: string,
    type: string,
    tone: SynAspectView['tone'],
    orb: number
  ): SynAspectView => ({
    a: aKey,
    b: bKey,
    aKey,
    bKey,
    type,
    label: type,
    tone,
    meaning: `${aKey}-${bKey}`,
    orb,
    strength: orb <= 1.5 ? 'strong' : orb <= 3 ? 'clear' : 'faint',
  })
  // 차트 뷰 8개 — 외행성·교점 접촉이 자리를 차지해 태양-달 사각(1.5°)이 빠진 모양.
  const view: SynAspectView[] = [
    asp('Mercury', 'Neptune', 'trine', 'harmony', 0),
    asp('True Node', 'Sun', 'square', 'tension', 0.1),
    asp('Moon', 'Mars', 'sextile', 'harmony', 0.5),
    asp('Moon', 'Ascendant', 'sextile', 'harmony', 0.6),
    asp('Venus', 'Pluto', 'quincunx', 'tension', 0.7),
    asp('Jupiter', 'Sun', 'trine', 'harmony', 0.8),
    asp('Sun', 'Mercury', 'quincunx', 'tension', 0.8),
    asp('Uranus', 'Sun', 'sextile', 'harmony', 1.2),
  ]
  const contacts = [...view, asp('Sun', 'Moon', 'square', 'tension', 1.5)]
  const report: CompatReport = {
    synView: { aspects: view, overlaysAtoB: [], overlaysBtoA: [], harmony: 0, tension: 0 },
    dayMaster: null,
    spouseStars: [],
    pillarRelations: [],
    branchCombos: [],
    headlineScore: 70,
  }

  it('ranks from the full contact list: Sun square Moon outranks minor misfits', () => {
    const fromView = buildCompatCodeVerdict({ report, lang: 'en', scope: 'astro' })
    expect(fromView.frictions.map((f) => f.text).join('\n')).not.toContain("A's Sun and B's Moon")
    const v = buildCompatCodeVerdict({ report, contacts, lang: 'en', scope: 'astro' })
    expect(v.frictions[0].text).toMatch(/^A's Sun and B's Moon \(square, strong\)/)
  })

  // 'tend to go well together' 같은 문장은 답이 그대로 옮겼다 — 두 사람의 무엇과 맞음·부딪힘만 적는다.
  it('an astrology line names both sides and fits or clashes, never a ready-made sentence', () => {
    for (const [lang, end] of [
      ['en', / = (?:fits|clashes)(?:, the classic pair for attraction)?$/],
      ['ko', / = (?:잘 맞음|부딪힘)(?:, 끌림을 보는 대표 짝)?$/],
    ] as const) {
      const v = buildCompatCodeVerdict({ report, contacts, lang, scope: 'astro' })
      const texts = [...v.bonds, ...v.frictions].map((x) => x.text)
      expect(texts.length).toBeGreaterThan(0)
      for (const text of texts) expect(text).toMatch(end)
    }
  })

  it('a quincunx weighs less than a major aspect between the same planets', () => {
    const pairReport: CompatReport = {
      ...report,
      synView: { ...report.synView!, aspects: [] },
    }
    const v = buildCompatCodeVerdict({
      report: pairReport,
      contacts: [
        asp('Venus', 'Sun', 'quincunx', 'tension', 1.2),
        asp('Venus', 'Mars', 'square', 'tension', 1.2),
      ],
      lang: 'en',
      scope: 'astro',
    })
    // 금성-태양 4 · 금성-화성 5 — 엇박은 0.6배(2.4), 사각은 그대로(5).
    expect(v.frictions.map((f) => [f.text.slice(0, 22), f.weight])).toEqual([
      ["A's Venus and B's Mars", 5],
      ["A's Venus and B's Sun ", 2.4],
    ])
  })

  it("skips the time-unknown side's Moon in the top lists (its orb can't be trusted)", () => {
    const v = buildCompatCodeVerdict({
      report,
      contacts,
      lang: 'en',
      scope: 'astro',
      timeUnknownB: true,
    })
    const all = [...v.bonds, ...v.frictions].map((x) => x.text).join('\n')
    expect(all).not.toMatch(/B's Moon/)
    // A 쪽(시간 앎)의 달 접촉은 그대로.
    expect(v.bonds.map((b) => b.text).join('\n')).toMatch(/A's Moon and B's Mars/)
    // 판정 총점은 그대로(페이지와 같은 점수).
    expect(v.total).toBe(70)
  })
})

describe('compatCodeVerdict (saju side)', () => {
  // A 일주 庚午, B 일주 甲子 — 두 일지 子午 충, 일간 庚→甲 극.
  const pillarsA = P('庚午 辛巳 庚午 癸未')
  const pillarsB = P('戊辰 壬戌 甲子 丙寅')
  const report = buildCompatReport({
    astroA: null,
    astroB: null,
    pillarsA,
    pillarsB,
    genderA: 'female',
    genderB: 'male',
    lang: 'en',
  })

  it('day-seat clash is the top friction; total/verdict = the page headline score', () => {
    const v = buildCompatCodeVerdict({
      report,
      lang: 'en',
      scope: 'saju',
      nameA: 'Ann',
      nameB: 'Ben',
      genderA: 'female',
      genderB: 'male',
      pillarsA,
      pillarsB,
    })
    expect(v.total).toBe(compatVerdictTotal(report.headlineScore, report.band))
    expect(v.verdict).toBe(VERDICT_WORDS[compatVerdictTier(v.total as number)].en)
    expect(v.frictions[0].text).toMatch(
      /^Your spouse seats collide \(Ann day 午 \+ Ben day 子 clash\)/
    )
    expect(v.bonds.every((b) => b.system === 'saju')).toBe(true)
    // 한 체계만이면 '두 체계가 같은 말' 줄이 없다.
    expect(v.agree).toBeNull()
    const text = formatCompatCodeVerdict(v, 'en')
    expect(text.split('\n')[0]).toBe('== Reading (decided in code) ==')
    expect(text).toContain('[VERDICT · saju side only] ')
    expect(text).toContain('/100, from this side only; never say the number)')
    expect(text).not.toContain('[BOTH SYSTEMS AGREE ON]')
  })

  it("day masters that are each other's partner star are a bond, not a friction", () => {
    // A 남 庚(금), B 여 甲(목) — 금극목: A 에게 B 는 재성, B 에게 A 는 관성(둘 다 배우자 별).
    const v = buildCompatCodeVerdict({
      report: buildCompatReport({
        astroA: null,
        astroB: null,
        pillarsA,
        pillarsB,
        genderA: 'male',
        genderB: 'female',
        lang: 'en',
      }),
      lang: 'en',
      scope: 'saju',
      nameA: 'Ann',
      nameB: 'Ben',
      genderA: 'male',
      genderB: 'female',
    })
    expect(v.bonds.map((b) => b.text).join('\n')).toMatch(
      /^You are each other's classic partner star \(Metal shapes Wood\)/m
    )
    expect(v.frictions.map((b) => b.text).join('\n')).not.toMatch(/presses on/)
  })

  it('KO lines pick the right particle for Hangul names', () => {
    const v = buildCompatCodeVerdict({
      report: buildCompatReport({
        astroA: null,
        astroB: null,
        pillarsA,
        pillarsB,
        genderA: 'female',
        genderB: 'male',
        lang: 'ko',
      }),
      lang: 'ko',
      scope: 'saju',
      nameA: '지은',
      nameB: '민호',
      genderA: 'female',
      genderB: 'male',
    })
    const all = [...v.bonds, ...v.frictions].map((x) => x.text).join('\n')
    expect(all).toContain('지은의 본바탕이 민호를 누르는 쪽이에요')
    expect(all).toContain('지은이 지시하거나')
    expect(formatCompatCodeVerdict(v, 'ko')).toContain('[총평 · 사주 쪽만] ')
  })

  it('no inputs → empty block', () => {
    const v = buildCompatCodeVerdict({
      report: buildCompatReport({ astroA: null, astroB: null, pillarsA: null, pillarsB: null }),
      lang: 'en',
      scope: 'both',
    })
    expect(formatCompatCodeVerdict(v, 'en')).toBe('')
  })
})

describe('two people who are not a couple (love: false)', () => {
  const COUPLE = {
    en: /spouse|wife|husband|marri|wedding|desire|attract|affection|obsession|\blov(?:e|es|ing|ers?)\b|romanc|romantic|chemistry|physical|partner|merging|peach|red charm|strong mutual pull/i,
    ko: /배우자|아내|남편|결혼|연애|욕망|집착|케미|도화|홍염|끌림|끌려|끌리|끌어당|설렘|낭만|애정|사랑|동반자|짝/,
  }
  const LANGS = ['en', 'ko'] as const
  const PLANETS = [
    'Sun',
    'Moon',
    'Mercury',
    'Venus',
    'Mars',
    'Jupiter',
    'Saturn',
    'Uranus',
    'Neptune',
    'Pluto',
    'Ascendant',
    'True Node',
  ]

  it('no planet word speaks of love for them; the couple words of Venus and Mars do', () => {
    for (const lang of LANGS) {
      for (const planet of PLANETS) {
        const words = PLANET_WORDS[planet]
        const text = (words.plain ?? words)[lang]
        expect(text.match(COUPLE[lang])?.[0] ?? null, `${planet}: ${text}`).toBeNull()
      }
      for (const planet of ['Venus', 'Mars'])
        expect(PLANET_WORDS[planet][lang], planet).toMatch(COUPLE[lang])
    }
  })

  it('no line of the reading does, whatever the two charts hold; score and label stay', () => {
    const [stems, branches] = ['甲乙丙丁戊己庚辛壬癸', '子丑寅卯辰巳午未申酉戌亥']
    let seed = 20261226
    const next = (n: number) => (seed = (seed * 48271) % 2147483647) % n
    const chart = () =>
      Array.from({ length: 4 }, () => next(60)).map((n) => ({
        stem: stems[n % 10],
        branch: branches[n % 12],
      }))
    const type = { harmony: 'trine', tension: 'square' } as const
    const kinds = { en: new Set<string>(), ko: new Set<string>() }
    for (let i = 0; i < 400; i++) {
      const [pillarsA, pillarsB] = [chart(), chart()]
      const genders = next(2) ? (['female', 'male'] as const) : (['male', 'female'] as const)
      const contact = () => ({
        a: PLANETS[next(PLANETS.length)],
        b: PLANETS[next(PLANETS.length)],
        tone: next(2) ? ('harmony' as const) : ('tension' as const),
      })
      const contacts = Array.from({ length: 5 }, contact)
      const overlay = (): SynOverlayView[] => [
        { planet: 'Venus', planetKey: 'Venus', house: 1 + next(12), meaning: '' },
        { planet: 'Mars', planetKey: 'Mars', house: 1 + next(12), meaning: '' },
      ]
      const [overlaysAtoB, overlaysBtoA] = [overlay(), overlay()]
      for (const lang of LANGS) {
        const base = {
          report: {
            ...buildCompatReport({
              astroA: null,
              astroB: null,
              pillarsA,
              pillarsB,
              genderA: genders[0],
              genderB: genders[1],
              lang,
            }),
            synView: { aspects: [], overlaysAtoB, overlaysBtoA, harmony: 0, tension: 0 },
            crossVerdict: {
              tone: (['aligned', 'mixed', 'neutral', 'tension'] as const)[i % 4],
              // '긴장' 문장에는 끌림이 없다 — 나머지 셋은 바꿔 적는다.
              text: lang === 'en' ? 'tone' : i % 4 === 3 ? '긴장' : '서로 끌리는 결',
            },
          } as CompatReport,
          contacts: contacts.map(({ a, b, tone }) => ({
            a,
            b,
            aKey: a,
            bKey: b,
            type: type[tone],
            label: type[tone],
            tone,
            meaning: '',
            orb: 1,
            strength: 'strong',
          })),
          lang,
          scope: 'both' as const,
          nameA: 'Ann',
          nameB: 'Ben',
          genderA: genders[0],
          genderB: genders[1],
          pillarsA,
          pillarsB,
        }
        const couple = buildCompatCodeVerdict(base)
        expect(buildCompatCodeVerdict({ ...base, love: true })).toEqual(couple)
        const plain = buildCompatCodeVerdict({ ...base, love: false })
        expect([plain.total, plain.verdict, plain.grade, plain.tone]).toEqual([
          couple.total,
          couple.verdict,
          couple.grade,
          couple.tone,
        ])
        const lines = [...plain.bonds, ...plain.frictions].map((x) => x.text)
        for (const text of [...lines, plain.agree ?? '', plain.toneText ?? ''])
          expect(text.match(COUPLE[lang])?.[0] ?? null, text).toBeNull()
        for (const text of [...couple.bonds, ...couple.frictions].map((x) => x.text))
          for (const hit of text.match(new RegExp(COUPLE[lang], 'gi')) ?? [])
            kinds[lang].add(hit.toLowerCase())
      }
    }
    // 같은 두 차트를 연인으로 읽으면 이 말들이 실제로 나온다 — 빈 검사가 아니다.
    for (const word of ['spouse', 'marri', 'partner', 'attract', 'physical', 'peach', 'desire'])
      expect(
        [...kinds.en].some((k) => k.startsWith(word)),
        word
      ).toBe(true)
    for (const word of ['배우자', '결혼', '도화', '홍염', '끌리', '연애', '욕망', '애정'])
      expect(kinds.ko.has(word), word).toBe(true)
  })
})

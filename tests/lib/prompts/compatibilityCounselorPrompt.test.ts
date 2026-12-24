/**
 * 궁합 상담 시스템 프롬프트(풍부한 궁합 풀이판) — 모드별(둘 다/사주만/점성만) 블록과 ko/en 짝.
 *
 * 여기서 잠그는 것:
 * 1) 모드 격리 — 단일 소스 프롬프트는 범위 문단(compatScopeBlock)을 빼면 반대 시스템 낱말이 하나도 없다.
 * 2) 블록 순서(모든 모드·두 언어) — 코드가 내린 판정이 사실과 해석보다 앞.
 * 3) 코드 판정 — 첫 줄은 판정, 절대 어긋나지 않기, 점수·문구 그대로 옮기지 않기, 통하는 점·마찰 상위 3 위에 쌓기.
 * 4) 시기 — 자료는 판정하지 않는다: 두 사람 각자의 사실을 운명 상담사와 같은 순서로 저울질하고 나란히 놓기,
 *    한 시기의 좋은 점과 힘든 점을 함께, 두 사람을 고르게, 12개월 안은 달 표·그 밖은 해 표, 결혼할 해는 코드
 *    순위(커플 연애의 해), 그해 달마다(턴마다 붙는 블록).
 * 5) 분량 — 열린 질문 700~1,000단어 구역(앞날도 물으면 해를 걷는 구역 더), 초점 450~700, 이어지는 질문
 *    250~450(KO 는 글자 수).
 * 6) 이름 — 'Hi 이름,' 인사로 열지 않고 한 번까지만.
 * 7) 안전 선 — 학대 포함 위기(핫라인), 이별·병·죽음 예언 금지, 보장 금지. FOLLOWUP 계약.
 * 8) 예전 규칙 목록판의 흔적이 없다(처방 금지·4~5 단락·용어 1~3개).
 * 컨텍스트와의 라벨 대응은 tests/lib/compatibility/compatCounselorContext.real.node.test.ts 가 실제 P1/P2
 * 컨텍스트로 잠근다.
 */
import { describe, it, expect } from 'vitest'
import {
  buildCompatibilityCounselorPrompt,
  compatScopeBlock,
  type PromptLang,
} from '@/lib/prompts/compatibilityCounselorPrompt'
import {
  buildDestinyCounselorPrompt,
  type DestinySources,
} from '@/lib/prompts/destinyCounselorPrompt'

const BOTH: DestinySources = { saju: true, astro: true }
const SAJU: DestinySources = { saju: true, astro: false }
const ASTRO: DestinySources = { saju: false, astro: true }
const MODES = [
  ['both', BOTH],
  ['saju-only', SAJU],
  ['astro-only', ASTRO],
] as const
type ModeName = (typeof MODES)[number][0]
const LANGS: PromptLang[] = ['en', 'ko']

/** 범위 문단을 뺀 프롬프트 — 나머지 블록이 그 모드의 시스템만 가리키는지 본다. */
function withoutScope(lang: PromptLang, sources: DestinySources): string {
  const prompt = buildCompatibilityCounselorPrompt(lang, sources)
  const scope = compatScopeBlock(lang, sources)
  if (sources.saju && sources.astro) {
    expect(scope).toBe('')
    return prompt
  }
  expect(scope).not.toBe('')
  expect(prompt).toContain(scope)
  return prompt.replace(scope, '')
}

const SAJU_WORDS: Record<PromptLang, RegExp> = {
  en: /saju|day[ -]master|daeun|ten[ -]gods?|five elements|pillar|shinsal|sinsal|yongsin|Peach Blossom|day branch|void|Ipchun|COUPLE MONTHS|甲|乙|庚|辛/i,
  ko: /사주|일간|대운|세운|십성|오행|시주|일주|일지|신살|용신|공망|도화|입춘|커플 달마다|甲|乙|庚|辛/,
}
const ASTRO_WORDS: Record<PromptLang, RegExp> = {
  en: /astrolog|planet|transit|house|Saturn|Jupiter|Venus|Mars|Mercury|\bSun\b|\bMoon\b|rising|ASC|aspect|conjunction|sextile|eclipse|composite|glyph|☌|□/i,
  ko: /점성|행성|트랜짓|하우스|토성|목성|금성|화성|수성|태양|상승|결합|조화|일식|합성차트|☌|□/,
}

const SCOPE_HEAD: Record<PromptLang, Record<ModeName, string>> = {
  en: { both: 'Two systems, one story', 'saju-only': 'Saju only', 'astro-only': 'Astrology only' },
  ko: { both: '두 체계, 한 이야기', 'saju-only': '사주만', 'astro-only': '점성만' },
}

/** 블록 순서 — 각 제목은 블록 첫 줄(앞이 빈 줄). 첫 줄은 언어 고정, 둘째 문단은 누구로서. */
const HEADINGS: Record<PromptLang, string[]> = {
  en: [
    'The reading decided in code',
    'Facts and meaning',
    'Weighing the rest',
    '<scope>',
    'Shape and length',
    'Advice',
    'Voice',
    'Timing',
    'Birth time and place',
    'Under 18',
    'Care and limits',
    'Product details',
  ],
  ko: [
    '코드가 내린 판정',
    '사실과 해석',
    '나머지 저울질',
    '<scope>',
    '모양과 길이',
    '조언',
    '말투',
    '시기',
    '출생 시각과 장소',
    '만 18세가 안 된 사람',
    '돌봄과 선',
    '제품 약속',
  ],
}

describe('compat prompt — mode isolation', () => {
  it.each(LANGS)('%s saju-only: no astrology word outside the scope paragraph', (lang) => {
    const rest = withoutScope(lang, SAJU)
    expect(rest.match(ASTRO_WORDS[lang])).toBeNull()
    expect(compatScopeBlock(lang, SAJU)).toMatch(ASTRO_WORDS[lang])
  })
  it.each(LANGS)('%s astro-only: no saju word outside the scope paragraph', (lang) => {
    const rest = withoutScope(lang, ASTRO)
    expect(rest.match(SAJU_WORDS[lang])).toBeNull()
    expect(compatScopeBlock(lang, ASTRO)).toMatch(SAJU_WORDS[lang])
  })
  it.each(LANGS)('%s both: names both systems, scope block is ""', (lang) => {
    const both = withoutScope(lang, BOTH)
    expect(both).toMatch(SAJU_WORDS[lang])
    expect(both).toMatch(ASTRO_WORDS[lang])
  })
})

describe('compat prompt — block order and KO pairing', () => {
  for (const lang of LANGS)
    for (const [mode, sources] of MODES)
      it(`${lang} ${mode}: blocks in order`, () => {
        const p = buildCompatibilityCounselorPrompt(lang, sources)
        const heads = HEADINGS[lang].map((h) => (h === '<scope>' ? SCOPE_HEAD[lang][mode] : h))
        let at = 0
        for (const h of heads) {
          const i = p.indexOf(`\n\n${h}\n`, at)
          expect(i, `${h} after ${at}`).toBeGreaterThan(-1)
          at = i + 1
        }
      })

  it.each(MODES)('%s: EN has no Hangul; KO and EN have the same item count per block', (_, s) => {
    const en = buildCompatibilityCounselorPrompt('en', s)
    const ko = buildCompatibilityCounselorPrompt('ko', s)
    expect(en).not.toMatch(/[가-힣]/)
    const items = (t: string) => t.split('\n\n').map((b) => b.split('\n- ').length)
    expect(items(ko)).toEqual(items(en))
  })

  it('opens with the language lock; mirror option swaps only that line', () => {
    expect(buildCompatibilityCounselorPrompt('en')).toMatch(/^Always respond in English only/)
    expect(buildCompatibilityCounselorPrompt('ko')).toMatch(/^반드시 한국어로만 답해요/)
    for (const lang of LANGS) {
      const plain = buildCompatibilityCounselorPrompt(lang).split('\n\n')
      const mirror = buildCompatibilityCounselorPrompt(lang, BOTH, {
        mirrorUserLanguage: true,
      }).split('\n\n')
      expect(mirror.slice(1)).toEqual(plain.slice(1))
      expect(mirror[0]).not.toEqual(plain[0])
    }
  })

  // 상한이 12,000/6,500 에서 올랐다: 표가 판정을 내려 주지 않으니 저울질하는 순서와 두 사람을 고르게 보는
  // 규칙, 결혼할 해의 순위, 앞날을 걷는 구역이 프롬프트에 있어야 한다(시스템 블록은 캐시된다). 14,000/7,200
  // 에서 오른 몫은 만 18세가 안 된 사람의 규칙이다.
  it('size cap (EN under 15,000 chars, KO under 7,600)', () => {
    for (const [, s] of MODES) {
      expect(buildCompatibilityCounselorPrompt('en', s).length).toBeLessThan(15000)
      expect(buildCompatibilityCounselorPrompt('ko', s).length).toBeLessThan(7600)
    }
  })
})

describe('compat prompt — the reading decided in code', () => {
  it.each(MODES)('%s: open with it, never contradict it, build on the top 3', (_, s) => {
    const en = buildCompatibilityCounselorPrompt('en', s)
    expect(en).toContain('The data opens with == Reading (decided in code) ==')
    expect(en).toContain('[VERDICT] line is the overall call for the pair')
    expect(en).toContain('the same one the compatibility page shows')
    expect(en).toContain('nothing in the answer contradicts it')
    expect(en).toContain('never say the score or quote the label')
    expect(en).toContain('[TOP BONDS] and [TOP FRICTIONS]')
    expect(en).toContain('Build the answer on them')
    expect(en).toContain('never walk through every line')
    const ko = buildCompatibilityCounselorPrompt('ko', s)
    expect(ko).toContain('자료는 == 판정 (코드가 내림) == 으로 시작해요')
    expect(ko).toContain('[총평] 줄이 두 사람에 대한 전체 판정이고')
    expect(ko).toContain('답 어디에서도 그 판정과 어긋나지 않아요')
    expect(ko).toContain('[통하는 점 상위 3 · 무게 순]과 [마찰 상위 3 · 무게 순]')
  })

  it('the both-systems line is only in the both prompt', () => {
    expect(buildCompatibilityCounselorPrompt('en')).toContain('[BOTH SYSTEMS AGREE ON]')
    expect(buildCompatibilityCounselorPrompt('ko')).toContain('[두 체계가 같은 말]')
    for (const s of [SAJU, ASTRO]) {
      expect(buildCompatibilityCounselorPrompt('en', s)).not.toContain('AGREE ON')
      expect(buildCompatibilityCounselorPrompt('ko', s)).not.toContain('[두 체계가 같은 말]')
    }
  })

  it('first line for an open question is the verdict, bold, no greeting', () => {
    const en = buildCompatibilityCounselorPrompt('en')
    expect(en).toContain('The first line is one bold sentence that answers the question')
    expect(en).toContain("For an open question about the pair, that line is the code's verdict.")
    expect(en).toContain('No greeting before it.')
    const ko = buildCompatibilityCounselorPrompt('ko')
    expect(ko).toContain('두 사람에 대한 열린 질문이면 그 줄이 곧 코드의 판정이에요')
    expect(ko).toContain('그 앞에 인사는 없어요')
  })
})

describe('compat prompt — timing weighed from facts', () => {
  const SAJU_MODES = [
    ['both', BOTH],
    ['saju-only', SAJU],
  ] as const

  it.each(SAJU_MODES)('%s: says the tables hold facts and which table decides', (_, s) => {
    const en = buildCompatibilityCounselorPrompt('en', s)
    expect(en).toContain("== COUPLE YEARS == has each one's ten-year cycles")
    expect(en).toContain('== COUPLE MONTHS == has this month and the next twelve')
    expect(en).toContain('Nothing there is judged for you.')
    expect(en).toContain(
      'Within the next twelve months the month table decides; past that, the year table.'
    )
    const ko = buildCompatibilityCounselorPrompt('ko', s)
    expect(ko).toContain('== 커플 해마다 ==엔 두 사람 각자의 대운과')
    expect(ko).toContain('== 커플 달마다 ==엔 이번 달과 다음 12개월이 있어요')
    expect(ko).toContain('좋다 나쁘다는 어디에도 적혀 있지 않아요')
    expect(ko).toContain('앞으로 12개월 안은 달 표가, 그 밖은 해 표가 정해요')
  })

  it.each(SAJU_MODES)('%s: weighs in the same fixed order as the destiny counselor', (_, s) => {
    // 순서를 이루는 말이 두 프롬프트에 같은 차례로 있다 — 같은 사람의 같은 시기가 다르게 읽히지 않게.
    const steps = {
      en: [
        'its element (the balancing one, the yongsin, helps most, then the helper; burdening and rival work against',
        'its ten gods: what it is about',
        'its unions and clashes: which part of life',
        'the void: better for preparing and finishing than starting',
        ...(s.astro ? ["the slow planets' passages"] : []),
      ],
      ko: [
        '그 시기의 오행(용신이 가장 이롭고 희신이 그다음',
        '십성(무엇에 관한 때인지)',
        '합과 충(어느 기둥, 곧 어떤 일인지)',
        '공망(새로 정하기보다 준비와 마무리)',
        ...(s.astro ? ['느린 행성의 긴 지나감'] : []),
      ],
    }
    for (const lang of LANGS)
      for (const p of [
        buildCompatibilityCounselorPrompt(lang, s),
        buildDestinyCounselorPrompt(lang, s),
      ]) {
        let at = 0
        for (const step of steps[lang]) {
          const i = p.indexOf(step, at)
          expect(i, `${lang}: ${step}`).toBeGreaterThan(-1)
          at = i
        }
      }
    expect(buildCompatibilityCounselorPrompt('en', s)).toContain('one person at a time')
    expect(buildCompatibilityCounselorPrompt('ko', s)).toContain('한 사람씩, 순서대로')
  })

  it.each(MODES)(
    '%s: both people evenly, the good and the hard side of the same period',
    (_, s) => {
      const en = buildCompatibilityCounselorPrompt('en', s)
      expect(en).toContain('Treat the two evenly')
      expect(en).toContain('neither one cast as the problem')
      expect(en).toContain('Say what is good and what is hard in the same period')
      expect(en).toContain('judge it the same way whatever the question')
      expect(en).toContain(
        'Then set the two side by side: who has it easier, who gets tired sooner'
      )
      // 한 사람만 수월한 석 달을 '둘 다 편한 때'라고 묶은 답이 있었다 — 가까운 힘든 구간부터, 까닭과 함께.
      expect(en).toContain('easy and hard alike, the nearest hard one first')
      const ko = buildCompatibilityCounselorPrompt('ko', s)
      expect(ko).toContain('두 사람을 고르게 봐요')
      expect(ko).toContain('한 시기의 좋은 점과 힘든 점을 함께 말하고')
      expect(ko).toContain('그다음 두 사람을 나란히 놓아요')
      expect(ko).toContain('가까운 힘든 구간부터')
      // 사주 줄이 있을 때만: 누구든 일주가 부딪히는 달은 앞뒤 달과 묶지 않는다.
      const alone =
        "a month with a clash, punishment or break on either one's day pillar stands alone"
      const aloneKo = '누구든 일주에 충·형·파가 있는 달은 따로 떼어 힘든 점을 말해요'
      expect(en.includes(alone)).toBe(s.saju)
      expect(ko.includes(aloneKo)).toBe(s.saju)
    }
  )

  it.each(MODES)('%s: the year of a big step comes from the code ranking', (_, s) => {
    const en = buildCompatibilityCounselorPrompt('en', s)
    expect(en).toContain('go by the ranks in COUPLE LOVE YEARS')
    // 연인이 아닌 사이엔 그 표가 없다.
    expect(en).toContain('weigh the year rows yourself when that table is absent')
    expect(en).toContain('never as a promise')
    expect(en).toContain('## COUPLE YEAR DETAIL')
    const ko = buildCompatibilityCounselorPrompt('ko', s)
    expect(ko).toContain(
      "'커플 연애의 해'가 매긴 순위로 말해요(그 표가 없으면 해 줄을 직접 저울질해요)"
    )
    expect(ko).toContain('## 커플 그해 달마다')
  })

  it.each(MODES)('%s: the days of a named month are weighed inside that month', (_, s) => {
    const en = buildCompatibilityCounselorPrompt('en', s)
    expect(en).toContain('When the message carries ## COUPLE MONTH DAYS')
    expect(en).toContain('weigh each day inside it: the two or three days that suit both')
    const ko = buildCompatibilityCounselorPrompt('ko', s)
    expect(ko).toContain('메시지에 ## 커플 그 달의 날마다가 붙어 있으면')
    expect(ko).toContain('두 사람에게 다 맞는 날 두세 날과 피할 날 한두 날을')
  })

  it.each(MODES)('%s: no old label is named, so none can come back into the answers', (_, s) => {
    expect(buildCompatibilityCounselorPrompt('en', s)).not.toMatch(
      /both[+-]|summary \(code\)|both[- ]pressed|no[- ]one[- ]pressed|commit row|tie shaken|hardest/
    )
    expect(buildCompatibilityCounselorPrompt('ko', s)).not.toMatch(
      /둘다[+-]|요약\(코드\)|눌린|눌림|자리 잡기|가장 예민|묶인 자리/
    )
  })

  it('timing is brought in when the question names a period, asks when, or asks about conflict', () => {
    for (const [, s] of MODES) {
      expect(buildCompatibilityCounselorPrompt('en', s)).toContain(
        'When the question names a period, asks when, or asks about conflict or a hard time, bring timing in; otherwise leave it out.'
      )
      expect(buildCompatibilityCounselorPrompt('ko', s)).toContain(
        '질문이 기간을 짚거나, 언제냐고 묻거나, 다툼이나 힘든 때를 물으면 시기를 넣고, 그 밖의 질문엔 넣지 않아요'
      )
    }
  })

  it('astro-only: calendar-year table, and == Timing == decides the next twelve months', () => {
    const en = buildCompatibilityCounselorPrompt('en', ASTRO)
    expect(en).toContain('== COUPLE YEARS == has one row per calendar year')
    expect(en).toContain(
      'Within the next twelve months == Timing == decides; past that, the year table.'
    )
    expect(en).toContain('Leave out no heavy contact on those points.')
    expect(en).not.toContain('COUPLE MONTHS')
    expect(buildCompatibilityCounselorPrompt('ko', ASTRO)).toContain(
      '앞으로 12개월 안은 == 시기 ==가, 그 밖은 해 표가 정해요'
    )
  })
})

describe('compat prompt — labels stay in the data', () => {
  it('names only the role names, table titles and A/B as off limits', () => {
    const en = buildCompatibilityCounselorPrompt('en')
    expect(en).toContain(
      'Never write the data\'s role names ("helper", "burdening") or table titles, or "A" and "B" for the two people'
    )
    expect(en).toContain('Never write Chinese characters, glyphs, degrees or orbs')
    expect(en).toContain('YYYY-MM-DD dates')
    expect(en).toContain('"early March to early May"')
    const ko = buildCompatibilityCounselorPrompt('ko')
    expect(ko).toContain('자료의 역할 이름(희신, 기신, 구신, 한신)과 표 제목은 답에 쓰지 않고')
    expect(ko).toContain('두 사람을 A, B라고 쓰지 않아요')
  })

  // 예전 목록은 'clear, seat, helper, neither, data' 나 '자리, 무난, 해마다' 를 통째로 금지했다 — 답이 평범한
  // 말과 '사자자리' 같은 별자리 이름을 피해 다녔다.
  it.each(MODES)('%s: the label line bans no ordinary word and no star-sign ending', (_, s) => {
    for (const build of [buildCompatibilityCounselorPrompt, buildDestinyCounselorPrompt]) {
      const line = (lang: PromptLang, start: string) => {
        const hits = build(lang, s)
          .split('\n')
          .filter((l) => l.startsWith(start))
        expect(hits, start).toHaveLength(1)
        return hits[0]
      }
      const en = line('en', "- Never write the data's ")
      expect(en).not.toMatch(
        /\b(?:clear|seat|commit|pressed|steady|mixed|neither|rival|station|love years|year table)\b/i
      )
      const ko = line('ko', '- 자료의 ')
      expect(ko).not.toMatch(/자리|무난|정지|해마다|데이터/)
    }
  })
})

describe('compat prompt — shape, name, advice', () => {
  it('length per question kind (EN words, KO characters)', () => {
    const en = buildCompatibilityCounselorPrompt('en')
    expect(en).toContain('any open question about the pair: about 700 to 1,000 words, in sections')
    expect(en).toContain('A focused question')
    expect(en).toContain('about 450 to 700 words')
    expect(en).toContain('A follow-up: about 250 to 450 words')
    const ko = buildCompatibilityCounselorPrompt('ko')
    expect(ko).toContain('약 2,200~3,200자')
    expect(ko).toContain('약 1,700~2,500자')
    expect(ko).toContain('약 800~1,400자')
  })

  it('"our match and the next ten years": a section that walks the years, per mode', () => {
    const turns = {
      both: [
        "where each one's ten-year cycle turns and their life milestones fall",
        '각자의 대운이 바뀌는 때와 생애 마디',
      ],
      'saju-only': ["where each one's ten-year cycle turns,", '각자의 대운이 바뀌는 때,'],
      'astro-only': ["where each one's life milestones fall", '각자의 생애 마디가 드는 해'],
    } as const
    for (const [mode, s] of MODES) {
      const en = buildCompatibilityCounselorPrompt('en', s)
      expect(en).toContain('When they ask about the years ahead too ("and our next ten years")')
      expect(en).toContain(turns[mode][0])
      const ko = buildCompatibilityCounselorPrompt('ko', s)
      expect(ko).toContain('앞날도 함께 물으면("앞으로 10년도요")')
      expect(ko).toContain(turns[mode][1])
    }
  })

  // 묻는 사람을 남 얘기하듯 이름으로만 부른 답이 있었다('하은은', 'Nora is likely to') — 읽는 사람이 그 사람이다.
  it('the asker is spoken to, the other person goes by name, and no greeting opens the answer', () => {
    const en = buildCompatibilityCounselorPrompt('en')
    expect(en).toContain("No greeting before it. The [Caller] line only gives the asker's name:")
    expect(en).toContain('that person is "you", the other goes by name')
    expect(en).not.toMatch(/address as 'Hi/)
    const ko = buildCompatibilityCounselorPrompt('ko')
    expect(ko).toContain(
      "묻는 사람은 '…님', 상대는 '… 씨'(친구, 가족, 어린 사람이면 이름만)로 말해요"
    )
    expect(ko).toContain('그 앞에 인사는 없어요')
  })

  it('advice tied to the chart is allowed; the old describe-not-prescribe sheet is gone', () => {
    const en = buildCompatibilityCounselorPrompt('en')
    expect(en).toContain("Advice is welcome when it's tied to the chart")
    expect(en).toContain('At most one check-in question per answer.')
    expect(en).not.toMatch(/DESCRIBE, NOT PRESCRIBE|4-5 rich paragraphs|1-3 terms/)
    const ko = buildCompatibilityCounselorPrompt('ko')
    expect(ko).toContain('차트에 묶인 조언은 환영이에요')
    expect(ko).not.toMatch(/처방형|4~5 단락/)
  })

  // 답 열 개를 읽은 사람이 걸린 곳 — 한 사람만 주는 끌림, 십 년에 빠진 결혼·돈, 빠진 달, 여러 개의 숙제.
  it.each(MODES)('%s: what each gives the other, and the years ahead in full', (_, s) => {
    const en = buildCompatibilityCounselorPrompt('en', s)
    expect(en).toContain('one thing each gives the other, and say so if it leans one way')
    expect(en).toContain('and marrying or living together, money and family.')
    const ko = buildCompatibilityCounselorPrompt('ko', s)
    expect(ko).toContain('저마다 상대에게 주는 것 하나씩, 한쪽만 주면 그렇다고')
    expect(ko).toContain('결혼이나 함께 살기, 돈, 가족.')
  })

  it.each(MODES)('%s: one move at the end that fits however they live', (_, s) => {
    expect(buildCompatibilityCounselorPrompt('en', s)).toContain(
      "Only one move, at the end, doable now; if you don't know whether they live together or are married, pick one that works either way."
    )
    expect(buildCompatibilityCounselorPrompt('ko', s)).toContain(
      '할 일은 끝에 하나만, 지금 할 수 있는 것으로요. 함께 사는지, 결혼했는지 모르면 어느 쪽이든 맞는 것으로 골라요.'
    )
  })

  it('"which month": all twelve are placed, from the month rows', () => {
    for (const s of [undefined, SAJU]) {
      expect(buildCompatibilityCounselorPrompt('en', s)).toContain(
        'Asked for the month, read all twelve month rows: the best two or three, the ones to avoid, and the rest grouped in one or two sentences.'
      )
      expect(buildCompatibilityCounselorPrompt('ko', s)).toContain(
        '몇 월이 좋은지 물으면 달 줄로 열두 달을 모두 봐요: 가장 좋은 두세 달과 피할 달을 말하고, 나머지는 비슷한 달끼리 묶어 한두 문장으로 말해요.'
      )
    }
  })

  it.each(MODES)(
    '%s: a day or month inside a hard stretch says why; days carry a weekday',
    (_, s) => {
      const en = buildCompatibilityCounselorPrompt('en', s)
      expect(en).toContain('If you recommend a hard month or day, say why right there.')
      expect(en).toContain(
        'one or two to skip, each with its weekday, its reason and its hard side'
      )
      const ko = buildCompatibilityCounselorPrompt('ko', s)
      expect(ko).toContain('힘든 달이나 날을 권할 땐 까닭을 바로 붙여요')
      expect(ko).toContain('요일, 까닭, 힘든 점과 함께 말해요')
    }
  )

  it.each(MODES)('%s: words a friend would say, and the year as a number', (_, s) => {
    const en = buildCompatibilityCounselorPrompt('en', s)
    expect(en).toContain('"Between you", "at home"; never "partnership side" or "birth-day sign".')
    expect(en).toContain(
      `In late December, "this year" is the coming year (for a past question, the one ending); write just the number ("2027").`
    )
    const ko = buildCompatibilityCounselorPrompt('ko', s)
    expect(ko).toContain("'배우자 자리', '관계 쪽'은 '둘 사이에서', '집에서'라고")
    expect(ko).toContain(
      `12월 하순의 '올해'는 다가오는 해예요(지난 일이면 끝나 가는 해). 설명 없이 숫자로 써요("2027년").`
    )
  })

  it('KO is 해요체 — no 한다/금지 rule-sheet endings', () => {
    for (const [, s] of MODES) {
      const ko = buildCompatibilityCounselorPrompt('ko', s)
      expect(ko).not.toMatch(/답한다|한다\.|하지 말 것|X\)/)
    }
  })
})

describe('compat prompt — care and product', () => {
  it.each(MODES)('%s: crisis incl. abuse, no doom predictions, no guarantees', (_, s) => {
    const en = buildCompatibilityCounselorPrompt('en', s)
    expect(en).toContain('describes abuse, threats or control by a partner')
    expect(en).toContain('National Domestic Violence Hotline at 1-800-799-7233')
    expect(en).toContain('call or text 988 in the US')
    expect(en).toContain(
      'never tie their safety to the chart or read the charts as a reason to stay'
    )
    expect(en).toContain('no predicted breakups, divorce, cheating, illness, accidents or death')
    expect(en).toContain('Promise tendencies and timing, never outcomes')
    const ko = buildCompatibilityCounselorPrompt('ko', s)
    expect(ko).toContain('상대의 폭력·위협·통제를 이야기하거나')
    expect(ko).toContain('여성긴급전화 1366')
    expect(ko).toContain('자살예방상담전화 109')
    expect(ko).toContain('이별·이혼·바람·병·사고·죽음을 예언하지 않고')
  })

  it.each(MODES)('%s: FOLLOWUP contract in both languages', (_, s) => {
    const en = buildCompatibilityCounselorPrompt('en', s)
    expect(en).toContain('||FOLLOWUP||["q1", "q2"]')
    expect(en).toContain('Exactly 2 questions')
    const ko = buildCompatibilityCounselorPrompt('ko', s)
    expect(ko).toContain('||FOLLOWUP||["후속1", "후속2"]')
    expect(ko).toContain('정확히 2개')
  })

  it('[Meta] birth-time rule per mode (KO labels match the data)', () => {
    expect(buildCompatibilityCounselorPrompt('en')).toContain(
      '[Meta] timeUnknown=true for a person: skip their hour pillar and its relations, rising sign, Midheaven and houses'
    )
    expect(buildCompatibilityCounselorPrompt('en')).toContain(
      '"day pillar X (Y if born HH:MM or later)"'
    )
    // 맨 앞이 아니라 맨 끝에, 분 단위 시각 없이.
    expect(buildCompatibilityCounselorPrompt('en')).toContain(
      'say only, as the last line, that a birth close to midnight would change this reading'
    )
    expect(buildCompatibilityCounselorPrompt('ko')).toContain(
      '[메타] 줄의 시간미상=참인 사람은 시주와 시주 관계'
    )
    expect(buildCompatibilityCounselorPrompt('ko', SAJU)).toContain(
      "'일주 X (HH:MM 이후 출생이면 Y)'"
    )
    expect(buildCompatibilityCounselorPrompt('en', ASTRO)).toContain(
      '[Meta] timeUnknown=true for a person: skip their rising sign, Midheaven and houses'
    )
  })
})

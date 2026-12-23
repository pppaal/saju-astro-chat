/**
 * 궁합 상담 시스템 프롬프트(풍부한 궁합 풀이판) — 모드별(둘 다/사주만/점성만) 블록과 ko/en 짝.
 *
 * 여기서 잠그는 것:
 * 1) 모드 격리 — 단일 소스 프롬프트는 범위 문단(compatScopeBlock)을 빼면 반대 시스템 낱말이 하나도 없다.
 * 2) 블록 순서(모든 모드·두 언어) — 코드가 내린 판정이 사실과 해석보다 앞.
 * 3) 코드 판정 — 첫 줄은 판정, 절대 어긋나지 않기, 점수·문구 그대로 옮기지 않기, 끌림·마찰 상위 3 위에 쌓기.
 * 4) 시기 — 커플 해마다·달마다의 요약(코드) 줄에서 읽기, 묻는 기간의 가장 예민한·둘 다 눌린 구간은 모두,
 *    그런 구간이 든 기간을 좋은 때라 하지 않기, 결혼은 자리 잡기 좋은 줄부터, 그해 달마다(턴마다 붙는 블록).
 * 5) 분량 — 열린 질문 700~1,000단어 구역, 초점 450~700, 이어지는 질문 250~450(KO 는 글자 수).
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
import type { DestinySources } from '@/lib/prompts/destinyCounselorPrompt'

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
  en: /saju|day[ -]master|daeun|ten[ -]gods?|five elements|pillar|shinsal|sinsal|yongsin|Peach Blossom|day branch|void|Ipchun|COUPLE YEARS|COUPLE MONTHS|甲|乙|庚|辛/i,
  ko: /사주|일간|대운|세운|십성|오행|시주|일주|일지|신살|용신|공망|도화|입춘|커플 해마다|커플 달마다|甲|乙|庚|辛/,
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
    'Plain words',
    'Timing',
    'Birth time and place',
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
    '쉬운 말',
    '시기',
    '출생 시각과 장소',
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

  it('size cap (EN under 12,000 chars, KO under 6,500)', () => {
    for (const [, s] of MODES) {
      expect(buildCompatibilityCounselorPrompt('en', s).length).toBeLessThan(12000)
      expect(buildCompatibilityCounselorPrompt('ko', s).length).toBeLessThan(6500)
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
    expect(ko).toContain('[끌림 상위 3 · 센 순서]와 [마찰 상위 3 · 센 순서]')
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
    expect(en).toContain('The first line is bold and answers the question in one line')
    expect(en).toContain("For an open question about the pair, that line is the code's verdict.")
    expect(en).toContain('No greeting before it.')
    const ko = buildCompatibilityCounselorPrompt('ko')
    expect(ko).toContain('두 사람에 대한 열린 질문이면 그 줄이 곧 코드의 판정이에요')
    expect(ko).toContain('그 앞에 인사는 없어요')
  })
})

describe('compat prompt — timing from the couple tables', () => {
  it.each([BOTH, SAJU])('saju=$saju astro=$astro: reads the code summary lines', (s) => {
    const en = buildCompatibilityCounselorPrompt('en', s)
    expect(en).toContain('== COUPLE YEARS (decided in code) ==')
    expect(en).toContain('== COUPLE MONTHS (decided in code) ==')
    expect(en).toContain("The summary (code) lines under each table are the code's picks")
    expect(en).toContain('never pick risky or good months yourself')
    expect(en).toContain(
      'name every hardest and both-pressed run from the summary lines that falls inside the window you discuss'
    )
    expect(en).toContain('never call a window good when one of them sits inside it')
    expect(en).toContain('lead with the commit rows and the no-one-pressed stretches')
    expect(en).toContain('## COUPLE YEAR DETAIL')
    expect(en).toContain('Otherwise leave timing out.')
    expect(en).toContain('never drop a hard run to save space')
    const ko = buildCompatibilityCounselorPrompt('ko', s)
    expect(ko).toContain('== 커플 해마다 (코드가 판정) ==')
    expect(ko).toContain('== 커플 달마다 (코드가 판정) ==')
    expect(ko).toContain('요약(코드) 줄이 코드가 고른 구간이에요')
    expect(ko).toContain('요약 줄에서 하나도 빼지 않고 말하고')
    expect(ko).toContain('그런 구간이 든 기간을 좋은 때라고 하지 않아요')
    expect(ko).toContain('## 커플 그해 달마다')
  })

  it('timing is brought in when the question names a period, asks when, or asks about conflict', () => {
    for (const [, s] of MODES) {
      expect(buildCompatibilityCounselorPrompt('en', s)).toContain(
        'When the question names a period, asks when, or asks about conflict or a hard time, bring timing in'
      )
      expect(buildCompatibilityCounselorPrompt('ko', s)).toContain(
        '질문이 기간을 짚거나, 언제냐고 묻거나, 다툼이나 힘든 때를 물으면 시기를 넣어요'
      )
    }
  })

  it('astro-only reads heavy contacts on the love points from == Timing ==', () => {
    const en = buildCompatibilityCounselorPrompt('en', ASTRO)
    expect(en).toContain('== Timing == holds each person')
    expect(en).toContain('name every heavy contact on those points inside the window you discuss')
    expect(en).not.toContain('COUPLE')
  })

  it('code words stay in the data, plain dates in the answer', () => {
    const en = buildCompatibilityCounselorPrompt('en')
    expect(en).toContain('both+, both-, A-, B-, clear, seat, tie shaken, commit, pressed')
    expect(en).toContain('are labels for you, never words for the answer')
    expect(en).toContain('Never write Chinese characters, glyphs, degrees or orbs')
    expect(en).toContain('YYYY-MM-DD dates')
    expect(en).toContain('"early March to early May"')
    const ko = buildCompatibilityCounselorPrompt('ko')
    expect(ko).toContain('둘다+, 둘다-, A-, B-, 무난, 자리, 묶인 자리 흔들림, 자리 잡기 좋음')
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
    expect(ko).toContain('약 1,400~2,200자')
    expect(ko).toContain('약 800~1,400자')
  })

  it('caller name at most once, never a "Hi" opener', () => {
    const en = buildCompatibilityCounselorPrompt('en')
    expect(en).toContain(
      'The [Caller] line only gives the asker\'s name: use it once at most, never as a "Hi" opener'
    )
    expect(en).not.toMatch(/address as 'Hi/)
    const ko = buildCompatibilityCounselorPrompt('ko')
    expect(ko).toContain('이름은 한 답에 한 번까지만 부르고')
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

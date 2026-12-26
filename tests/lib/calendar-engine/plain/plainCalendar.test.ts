/**
 * 쉬운 달력 내용 표 — 엔진 행동 풀(dayActions)과 화면 말(plainWords)을 전수로 잠근다.
 *
 *  - 빠짐 없음: 엔진 풀의 모든 ref 가 자기 표(Good for · Try not to · Tip)에 키를 갖고, 표엔 풀에
 *    없는 키가 없다(엔진에 줄이 늘면 이 테스트가 먼저 깨진다).
 *  - 빈칸(null)은 돈 · 건강 줄만 — 목록을 고정해 둔다(늘리거나 줄이면 의도적으로 고쳐야 한다).
 *  - 어느 날이든 Good for · Try not to 가 최소 하나 남는다.
 *  - ko/en 둘 다 비어 있지 않고, 영어엔 한글이 없고, 정직 검사(honestyViolations)를 통과한다.
 *  - 로케일 입구는 enabledLocale 하나(EN 전용 중엔 무조건 'en').
 */
import { describe, it, expect } from 'vitest'
import {
  DO_WORDS,
  TRY_NOT_WORDS,
  TIP_WORDS,
  RUNG_WORDS,
  HOLIDAY_WORDS,
  TERM_BY_BRANCH,
  gradeLine,
  honestyViolations,
  plainLocale,
} from '@/lib/calendar-engine/plain/plainCalendar'
import {
  KIND_WORDS,
  HOW_DECIDES,
  UI_KEYS,
  drawnState,
  drawnTitle,
  tagWords,
  ui,
  say,
} from '@/lib/calendar-engine/plain/plainWords'
import type { DayKind, ReasonTag } from '@/lib/calendar-engine/plain/plainTypes'
import {
  dayActionPoolEntries,
  deriveDayActionRefs,
  deriveDayActions,
  dayActionText,
} from '@/lib/calendar-engine/derivers/dayActions'
import { enabledLocale } from '@/i18n/localeSwitch'
import { HALF_DAY, KIND_IDS, KIND_PLANET, MORNING } from '@/lib/calendar-engine/plain/dayKindRules'
import { kindName } from '@/lib/calendar-engine/plain/dayKinds'

const HANGUL = /[ㄱ-ㆎ가-힣]/
const BANNED_KO =
  /돈|재물|투자|대출|건강|병원|질병|수면|소송|법적|계약|안전|사고|위험|여행|반드시|틀림없|확실히|경고|재앙/

const POOL = dayActionPoolEntries()
const TABLE = { do: DO_WORDS, avoid: TRY_NOT_WORDS, tip: TIP_WORDS } as const
const TEN_GODS = ['비견', '겁재', '식신', '상관', '정재', '편재', '정관', '편관', '정인', '편인']

function cleanEn(label: string, en: string) {
  expect(en.trim(), label).not.toBe('')
  expect(HANGUL.test(en), `${label}: Hangul in EN "${en}"`).toBe(false)
  expect(honestyViolations(en), `${label}: "${en}"`).toEqual([])
}
function cleanKo(label: string, ko: string) {
  expect(ko.trim(), label).not.toBe('')
  expect(BANNED_KO.test(ko), `${label}: "${ko}"`).toBe(false)
}

describe('plain tables cover the engine action pool exactly', () => {
  it('has a key for every pool ref, in the table for its slot', () => {
    expect(POOL.length).toBe(132)
    for (const e of POOL) {
      expect(Object.prototype.hasOwnProperty.call(TABLE[e.slot], e.ref), `${e.slot} ${e.ref}`).toBe(
        true
      )
    }
  })

  it('has no key that the pool does not have', () => {
    for (const slot of ['do', 'avoid', 'tip'] as const) {
      const pool = new Set(POOL.filter((e) => e.slot === slot).map((e) => e.ref))
      for (const k of Object.keys(TABLE[slot])) expect(pool.has(k), `${slot} ${k}`).toBe(true)
    }
  })

  it('leaves out only the money and health lines (fixed list)', () => {
    const nulls = POOL.filter((e) => TABLE[e.slot][e.ref] === null).map((e) => e.ref)
    expect(nulls.sort()).toEqual(
      [
        'sib:겁재:do:3',
        'sib:식신:do:3',
        'sib:정재:do:0',
        'sib:정재:do:1',
        'sib:편재:do:4',
        'sib:비견:avoid:0',
        'sib:겁재:avoid:2',
        'sib:식신:avoid:0',
        'sib:정재:avoid:1',
        'sib:편재:avoid:2',
        'sib:편관:avoid:3',
        'sib:겁재:tip:2',
        'sib:정재:tip:0',
        'sib:편재:tip:1',
        'sib:편재:tip:2',
      ].sort()
    )
  })

  it('keeps at least one Good for and one Try not to on any day', () => {
    // Good for: 등급 줄(lead)은 하나도 빠지지 않는다 → 하루에 최소 하나.
    for (const e of POOL.filter((x) => x.ref.startsWith('lead:'))) {
      expect(DO_WORDS[e.ref], e.ref).not.toBeNull()
    }
    // Try not to: 하루에 십성 줄 두 개를 고르므로, 십성마다 빈칸이 하나 이하면 최소 하나 남는다.
    for (const g of TEN_GODS) {
      const avoid = POOL.filter((e) => e.ref.startsWith(`sib:${g}:avoid:`))
      expect(avoid.length).toBeGreaterThanOrEqual(2)
      expect(avoid.filter((e) => TRY_NOT_WORDS[e.ref] === null).length, g).toBeLessThanOrEqual(1)
    }
  })

  it('every day the engine can pick renders at least one item in each list', () => {
    for (const g of TEN_GODS) {
      for (const band of ['good', 'mid', 'low'] as const) {
        for (let seed = 0; seed < 60; seed++) {
          const refs = deriveDayActionRefs({ iljinSibsin: g, scoreBand: band, seed })!
          expect(
            refs.do.some((r) => DO_WORDS[r]),
            `${g} ${band} ${seed}`
          ).toBe(true)
          expect(
            refs.avoid.some((r) => TRY_NOT_WORDS[r]),
            `${g} ${band} ${seed}`
          ).toBe(true)
        }
      }
    }
  })
})

describe('engine refs stay in step with the engine wording', () => {
  it('refs mapped to text equal deriveDayActions output', () => {
    for (const g of TEN_GODS) {
      for (const band of ['good', 'mid', 'low'] as const) {
        for (let seed = 0; seed < 40; seed++) {
          const refs = deriveDayActionRefs({ iljinSibsin: g, scoreBand: band, seed })!
          const text = deriveDayActions({ iljinSibsin: g, scoreBand: band, seed })!
          expect(refs.do.map((r) => dayActionText(r)!.ko)).toEqual(text.do)
          expect(refs.do.map((r) => dayActionText(r)!.en)).toEqual(text.doEn)
          expect(refs.avoid.map((r) => dayActionText(r)!.ko)).toEqual(text.avoid)
          expect(refs.avoid.map((r) => dayActionText(r)!.en)).toEqual(text.avoidEn)
          expect(dayActionText(refs.tip)!.ko).toBe(text.tip)
          expect(dayActionText(refs.tip)!.en).toBe(text.tipEn)
        }
      }
    }
  })

  it('is pure: same input, same refs', () => {
    const a = deriveDayActionRefs({ iljinSibsin: '정인', scoreBand: 'good', seed: 7 })
    const b = deriveDayActionRefs({ iljinSibsin: '정인', scoreBand: 'good', seed: 7 })
    expect(a).toEqual(b)
  })
})

describe('plain wording is honest and paired', () => {
  it('Good for / Try not to / Tip entries are clean in both languages', () => {
    for (const slot of ['do', 'avoid', 'tip'] as const) {
      for (const [ref, w] of Object.entries(TABLE[slot])) {
        if (!w) continue
        cleanEn(`${slot} ${ref}`, w.en)
        cleanKo(`${slot} ${ref}`, w.ko)
      }
    }
  })

  it('Try not to items read as verb phrases (no "Go easy on")', () => {
    for (const [ref, w] of Object.entries(TRY_NOT_WORDS)) {
      if (!w) continue
      expect(/^go easy/i.test(w.en), ref).toBe(false)
      expect(/[.!]$/.test(w.en), `${ref} should be a phrase, not a sentence`).toBe(false)
    }
  })

  it('carries no tense words, so one line works on today and other days', () => {
    for (const slot of ['do', 'avoid', 'tip'] as const) {
      for (const [ref, w] of Object.entries(TABLE[slot])) {
        if (!w) continue
        expect(/\b(today|tonight|tomorrow)\b/i.test(w.en), ref).toBe(false)
      }
    }
  })

  it('Good for entries carry an energy and a known group', () => {
    const groups = new Set(['work', 'people', 'learn', 'make'])
    for (const [ref, w] of Object.entries(DO_WORDS)) {
      if (!w) continue
      expect(['calm', 'active']).toContain(w.energy)
      if (w.group !== null) expect(groups.has(w.group), ref).toBe(true)
    }
  })

  it('kind, group, rung, holiday and term words are clean pairs', () => {
    const pairs: Array<[string, { en: string; ko: string }]> = [
      ...Object.entries(KIND_WORDS).flatMap(([k, v]) => [
        [`kind ${k} word`, v.word] as [string, { en: string; ko: string }],
        [`kind ${k} title`, v.title] as [string, { en: string; ko: string }],
      ]),
      ...Object.entries(RUNG_WORDS).flatMap(([k, v]) =>
        Object.entries(v).map(([kk, vv]) => [`rung ${k}.${kk}`, vv] as [string, typeof vv])
      ),
      ...Object.entries(HOLIDAY_WORDS).flatMap(([k, v]) => [
        [`holiday ${k} full`, v.full] as [string, { en: string; ko: string }],
        [`holiday ${k} short`, v.short] as [string, { en: string; ko: string }],
      ]),
    ]
    for (const [label, v] of pairs) {
      cleanEn(label, v.en)
      cleanKo(label, v.ko)
    }
    for (const [b, t] of Object.entries(TERM_BY_BRANCH)) {
      cleanEn(`term ${b}`, `${t.en} ${t.roman}`)
      cleanKo(`term ${b}`, t.ko)
    }
  })

  it('long holiday cell names can break with a hyphen in a narrow cell; full names never carry one', () => {
    const SHY = '\u00AD'
    for (const [k, v] of Object.entries(HOLIDAY_WORDS)) {
      expect(v.full.en, k).not.toContain(SHY)
      expect(v.full.ko, k).not.toContain(SHY)
      expect(v.short.ko, k).not.toContain(SHY)
      // A one-word short name longer than 8 letters must offer a break point.
      if (!/\s/.test(v.short.en) && v.short.en.replace(/\u00AD/g, '').length > 8) {
        expect(v.short.en, k).toContain(SHY)
      }
    }
    expect(HOLIDAY_WORDS.christmas.short.en.replace(/\u00AD/g, '')).toBe('Christmas')
  })

  it('names one state one way: no "Mixed" and no "Go easy on" anywhere on screen', () => {
    for (const v of Object.values(KIND_WORDS)) {
      expect(v.word.en).not.toMatch(/mixed/i)
      expect(v.title.en).not.toMatch(/mixed/i)
    }
    expect(ui('tryNot', 'en')).toBe('Try not to')
  })

  it('screen chrome (UI table) has both languages and passes the honesty check, every key', () => {
    expect(UI_KEYS.length).toBeGreaterThan(70)
    for (const k of UI_KEYS) {
      cleanEn(`ui ${k}`, ui(k, 'en'))
      expect(ui(k, 'ko').trim(), `ui ${k} ko`).not.toBe('')
    }
    expect(ui('promise', 'en')).toBe('A reading is a tendency, not a promise.')
  })

  it('compact calendar labels: the owner-approved words, in ko/en pairs (T3, T5)', () => {
    expect(ui('moreAbout', 'en')).toBe('More about this day')
    expect(ui('moreAbout', 'ko')).toBe('이날 더 보기')
    expect(ui('sampleTag', 'en')).toBe('Example: a sample birthday')
    expect(ui('sampleTag', 'ko')).toBe('예시: 샘플 생일')
    expect(ui('makeYours', 'en')).toBe('Make yours')
    expect(ui('everyReason', 'en')).toBe('Reasons in detail')
    expect(ui('keyNone', 'en')).toBe('No mark: in-between')
    expect(ui('inBetween', 'en')).toBe('In-between day')
  })

  it('compact calendar labels stay short (word budgets)', () => {
    const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length
    // 열쇠 줄 4 항목이 360px 한 줄에 든다 — 합쳐 8 낱말 이하, 항목마다 3 낱말 이하.
    const key = [
      KIND_WORDS.good.word.en,
      KIND_WORDS.best.word.en,
      KIND_WORDS.easy.word.en,
      ui('keyNone', 'en'),
    ]
    expect(key.reduce((n, s) => n + words(s), 0)).toBeLessThanOrEqual(8)
    for (const s of key) expect(words(s), s).toBeLessThanOrEqual(3)
    // 그려지는 이름은 세 낱말 이하(오늘 카드 · 시트 제목, 'Take it easy').
    for (const k of ['good', 'best', 'easy', 'mixed', 'ordinary'] as const) {
      expect(words(drawnTitle(k, 'en')), k).toBeLessThanOrEqual(3)
    }
    // 접힘 · 버튼 이름.
    for (const k of [
      'moreAbout',
      'everyReason',
      'howCalendar',
      'shareDay',
      'backToday',
      'makeYours',
    ] as const) {
      expect(words(ui(k, 'en')), k).toBeLessThanOrEqual(5)
    }
    expect(words(say.shareMonth('December', 'en'))).toBeLessThanOrEqual(3)
    // 달 카드 밑 안내 한 줄.
    expect(words(ui('tapWhy', 'en'))).toBeLessThanOrEqual(6)
    expect(words(say.nextGoodLead('en'))).toBeLessThanOrEqual(3)
  })

  it('the example names whose clock it is: here, or its own birth city (never "where you are now" for the birth clock)', () => {
    expect(say.zoneLine('US Pacific', 'here', 'Seoul', true, 'en')).toBe(
      'Days and hours are in your local time (US Pacific). The example’s birth chart uses the clock at the birthplace (Seoul time).'
    )
    // Born where they are: the second clock would be the same one.
    expect(say.zoneLine('US Central', 'same', 'US Central', false, 'en')).toBe(
      'Days and hours are in your local time (US Central).'
    )
    expect(say.zoneLine('미국 중부', 'same', '미국 중부', false, 'ko')).toBe(
      '날짜와 시간은 지금 있는 곳(미국 중부) 기준이에요.'
    )
    expect(say.zoneLine('Seoul', 'born', 'Seoul', true, 'en')).toBe(
      'Days follow Seoul time, where the example person was born.'
    )
    expect(say.zoneLine('Seoul', 'born', 'Seoul', true, 'ko')).toBe(
      '날짜는 예시가 태어난 곳인 Seoul 시간을 따라요.'
    )
    expect(say.zoneLine('Seoul', 'born', 'Seoul', false, 'en')).toBe(
      'Days follow Seoul time, where you were born.'
    )
  })

  it('a birthplace is named by its time only: somebody from Atlanta was not born in New York', () => {
    expect(say.zoneTime('New York', 'en')).toBe('US Eastern time')
    expect(say.zoneTime('뉴욕', 'ko')).toBe('미국 동부 시간')
    expect(say.zoneTime('Los Angeles', 'en')).toBe('US Pacific time')
    expect(say.zoneTime('시카고', 'ko')).toBe('미국 중부 시간')
  })

  it('no screen word says the two systems agree or confirm each other, and none baits a return', () => {
    const BANNED =
      /\bagree|both bring up|confirm|back each other|don['’]t miss|come back tomorrow|streak|unlock/i
    for (const k of UI_KEYS) {
      expect(ui(k, 'en'), k).not.toMatch(BANNED)
    }
    for (const s of [
      say.zoneLine('US Central', 'here', 'Austin', false, 'en'),
      say.zoneLine('Seoul', 'born', 'Seoul', false, 'en'),
      say.zoneLine('US Central', 'here', 'Seoul', true, 'en'),
      say.zoneLine('Seoul', 'born', 'Seoul', true, 'en'),
      say.bestHours('9 am–3 pm', 'en'),
      say.hoursAround('9:00 am – 3:00 pm', 'US Central', 'en'),
      say.hoursWhy(['Water', 'Wood'], 'en'),
      say.monthPlan(
        {
          best: { iso: '2027-01-04', title: 'Best day for love', top: true, today: false },
          rest: ['2027-01-13', '2027-01-15'],
        },
        null,
        'en'
      ),
      say.shareMonth('January', 'en'),
      say.dayTurn('11:30 pm', false, 'en'),
      say.westSigns('Sun in Taurus', 'en'),
      say.shareNote('My best day is Monday the 4th.', 'en'),
      ...[1, 2, 3, 4].map((n) => say.signsTitle(n, 'en')),
      say.helperAnimals(['Pig', 'Rooster'], 'en'),
      say.sampleBorn('Feb 9, 1995', '6:40 AM', 'Seoul', 'en'),
      say.bornLine('Austin', 'Mar 14, 1992', '8:30 AM', 'en'),
      say.todayAria('2026-12-18', 'In-between day', 'en'),
    ]) {
      expect(s).not.toMatch(BANNED)
    }
  })

  it('evidence tags are clean pairs', () => {
    const tags: ReasonTag[] = [
      { size: 'big', dir: 'lift' },
      { size: 'medium', dir: 'lift' },
      { size: 'small', dir: 'lift' },
      { size: 'small', dir: 'pull' },
      { size: 'medium', dir: 'pull' },
      { size: 'big', dir: 'pull' },
      { size: null, dir: 'mix' },
    ]
    for (const t of tags) {
      cleanEn(`tag ${t.size} ${t.dir}`, tagWords(t, 'en'))
      cleanKo(`tag ${t.size} ${t.dir}`, tagWords(t, 'ko'))
    }
    expect(tagWords({ size: 'big', dir: 'pull' }, 'en')).toBe('Big pull')
    expect(tagWords({ size: null, dir: 'mix' }, 'en')).toBe('Lift and pull')
  })

  it('the How the calendar decides page is clean and paired (its last section names the limits)', () => {
    const last = HOW_DECIDES.sections[HOW_DECIDES.sections.length - 1]
    const kinds = HOW_DECIDES.sections.find((s) => s.title.en === 'What each day is good for')
    expect(kinds).toBeDefined()
    expect(last.title.en).toBe('What it never does')
    expect(HOW_DECIDES.sections.length).toBeGreaterThanOrEqual(4)
    for (const locale of ['en', 'ko'] as const) {
      for (const sec of HOW_DECIDES.sections) {
        const pairs = [
          sec.title,
          ...sec.paras,
          ...(sec.items ?? []).flatMap((i) => [i.lead, i.text]),
        ]
        for (const p of pairs) {
          expect(p[locale].trim(), sec.title.en).not.toBe('')
          // 'What it never does' has to name money, health, legal matters and safety.
          if (sec === last) continue
          if (locale === 'en') cleanEn(`how ${sec.title.en}`, p.en)
          // A trip is one of the thirteen kinds: here, and nowhere else on this page, the word is a name.
          else cleanKo(`how ${sec.title.en}`, sec === kinds ? p.ko.replaceAll('여행', '') : p.ko)
        }
      }
      for (const p of [HOW_DECIDES.title, HOW_DECIDES.intro, HOW_DECIDES.back]) {
        if (locale === 'en') cleanEn('how head', p.en)
        else cleanKo('how head', p.ko)
      }
    }
  })

  it('the help page and the no-time note name only the marks the calendar draws', () => {
    // 칸에 그리지 않는 종류의 이름('Uneven' · 'Ordinary')은 달력 어디에도 없다 — 설명에도 없어야 한다.
    const undrawn = (Object.keys(KIND_WORDS) as DayKind[]).filter((k) => drawnState(k) === 'none')
    expect(undrawn).toEqual(['mixed', 'ordinary'])
    const marks = HOW_DECIDES.sections[0].items ?? []
    const texts = [ui('tuNoteText', 'en'), ...marks.flatMap((i) => [i.lead.en, i.text.en])]
    for (const k of undrawn) {
      for (const t of texts) expect(t).not.toContain(KIND_WORDS[k].word.en)
      for (const i of marks) expect(i.lead.ko).not.toContain(KIND_WORDS[k].word.ko)
    }
    // 열쇠 줄의 네 이름을 모두 설명한다: Good · Best · Take it easy · No mark.
    const all = texts.join(' ')
    for (const k of ['good', 'best', 'easy'] as const) expect(all).toContain(KIND_WORDS[k].word.en)
    expect(marks.map((i) => i.lead.en)).toContain('No mark (in-between):')
    expect(ui('keyNone', 'en')).toBe('No mark: in-between')
  })

  it('the short pieces of the day window read right in both languages', () => {
    expect(say.bestHours('오후 3–11시', 'ko')).toBe('오후 3–11시가 가장 좋아요')
    expect(say.bestHours('오전 7시 반–11시 반', 'ko')).toBe('오전 7시 반–11시 반이 가장 좋아요')
    expect(say.bestHours('3–11 pm', 'en')).toBe('best 3–11 pm')
    // The same clock hours carry another element on another day, so the sentence says that they do.
    expect(say.hoursWhy(['Water'], undefined, 'en')).toBe(
      'On this day these are Water hours, good for you.'
    )
    // The words of the line under the birthday, the best one first.
    expect(say.hoursWhy(['Water', 'Wood'], 'Wood', 'en')).toBe(
      'On this day these are Wood hours, best for you, and Water hours, good for you.'
    )
    expect(say.hoursWhy(['물', '나무'], '나무', 'ko')).toBe(
      '이날 이때는 나무 · 물의 시간이에요. 나무는 나에게 가장 좋고, 물은 좋아요.'
    )
    expect(say.signsTitle(3, 'en')).toBe('Your three signs')
    expect(say.signsTitle(4, 'ko')).toBe('내 네 자리')
    expect(say.helperAnimals(['돼지', '닭'], 'ko')).toContain('돼지 · 닭이에요.')
    expect(say.helperAnimals(['닭', '돼지'], 'ko')).toContain('닭 · 돼지예요.')
  })

  it('the month in two sentences: the best day by its own name and line, then the slow days', () => {
    const rest = ['2027-01-13', '2027-01-14', '2027-01-22']
    const day = { iso: '2027-01-23', top: true, today: false }
    const en = {
      ...day,
      title: 'Best day for love',
      line: 'Tell one person what they mean to you.',
    }
    const ko = {
      ...day,
      title: '사랑하는 사람과 보내기 가장 좋은 날',
      line: '한 사람에게 얼마나 소중한지 말해 주세요.',
    }
    expect(say.monthPlan({ best: en, rest }, null, 'en')).toBe(
      'Saturday the 23rd is your best day for love: tell one person what they mean to you. 3 days to take it easy, the first on the 13th.'
    )
    expect(say.monthPlan({ best: ko, rest }, null, 'ko')).toBe(
      '23일 토요일은 사랑하는 사람과 보내기 가장 좋은 날이에요. 한 사람에게 얼마나 소중한지 말해 주세요. 쉬어 갈 날이 3번 있고, 첫 번째는 13일이에요.'
    )
    // The best day is over: the next one is a good day.
    expect(
      say.monthPlan({ best: { ...en, title: 'Good day for family', top: false } }, null, 'en')
    ).toBe('Saturday the 23rd is a good day for family: tell one person what they mean to you.')
    expect(say.monthPlan({ best: { ...en, today: true } }, null, 'en')).toMatch(
      /^Today is your best day for love: /
    )
    expect(say.monthPlan({ best: { ...ko, today: true } }, null, 'ko')).toMatch(/^오늘은 /)
    // The month after the one on the page is called by its name, once.
    expect(say.monthPlan({ best: en, rest }, 'January', 'en')).toMatch(
      /^In January, Saturday the 23rd is .+ 3 days to take it easy, the first on the 13th\.$/
    )
    expect(say.monthPlan({ best: ko }, '1월', 'ko')).toMatch(/^1월 23일 토요일은 /)
    expect(say.monthPlan({ rest }, 'January', 'en')).toBe(
      'In January, 3 days to take it easy, the first on the 13th.'
    )
    // The month has begun: some of the clouds in the grid may be over.
    expect(say.monthPlan({ rest, begun: true }, null, 'en')).toBe(
      '3 more days to take it easy, the first on the 13th.'
    )
    expect(say.monthPlan({ rest: ['2027-01-21', '2027-01-22'] }, null, 'en')).toBe(
      'Take it easy on the 21st and the 22nd.'
    )
    expect(say.monthPlan({ rest: ['2027-01-21'] }, 'January', 'en')).toBe(
      'In January, take it easy on the 21st.'
    )
    // A day that is good for no one thing in particular.
    const any = (title: string, top: boolean) =>
      say.monthPlan({ best: { ...day, title, top } }, null, 'en')
    expect(any('Best day of the month', true)).toBe(
      'Saturday the 23rd is your best day of the month.'
    )
    expect(any('A good day', false)).toBe('Saturday the 23rd is a good day.')
    // An older saved month has no name and no line.
    expect(say.monthPlan({ best: day }, null, 'en')).toBe('Saturday the 23rd is your best day.')
    expect(say.monthPlan({ best: day }, null, 'ko')).toBe('23일 토요일은 가장 좋은 날이에요.')
    expect(say.monthPlan({}, null, 'en')).toBe('')
  })

  it('one or two good days left are named on the button, never "December’s good days"', () => {
    expect(say.addDays(['2026-12-28'], 'en')).toBe('Add December 28 to my calendar')
    expect(say.addDays(['2026-12-25', '2026-12-28'], 'en')).toBe(
      'Add December 25 and 28 to my calendar'
    )
    expect(say.addDays(['2026-12-28'], 'ko')).toBe('12월 28일을 내 캘린더에')
    expect(say.addDays(['2026-12-25', '2026-12-28'], 'ko')).toBe('12월 25일, 28일을 내 캘린더에')
  })

  it('birth time unknown: the other end of the birth date is said in one sentence', () => {
    expect(say.dayTurn('11:30 pm', false, 'en')).toBe(
      'Born after 11:30 pm? In Korean astrology that already counts as the next day. Add your birth time.'
    )
    expect(say.dayTurn('12:20 am', true, 'en')).toBe(
      'Born before 12:20 am? In Korean astrology that still counts as the day before. Add your birth time.'
    )
    expect(say.dayTurn('오전 12:20', true, 'ko')).toContain('오전 12:20 전에 태어났다면')
  })

  it('the help page says which part is a rule and which part is our example', () => {
    const text = JSON.stringify(HOW_DECIDES)
    expect(text).toContain('are examples we wrote')
    expect(text).toContain('우리가 써 둔 예')
    // Words that no longer stand on the page are not explained either.
    expect(text).not.toMatch(/can swing|counted 4 ways|Big, Medium|What set/)
  })

  it('the help page says how a day gets its one thing, and says only what the rules do', () => {
    const sec = HOW_DECIDES.sections.find((s) => s.title.en === 'What each day is good for')!
    const en = sec.paras.map((p) => p.en).join(' ')
    const ko = sec.paras.map((p) => p.ko).join(' ')
    // The thirteen stand above the text, each with its picture and its name (tests/app/calendar/howKinds.test.tsx).
    expect(KIND_IDS).toHaveLength(13)
    expect(en).toContain('out of these thirteen')
    expect(ko).toContain('이 열세 가지 가운데 하나')
    // The two examples of a planet of its own, and the half day, are the ones of the rules.
    expect([KIND_PLANET.date, KIND_PLANET.talk]).toEqual(['Venus', 'Mercury'])
    expect(en).toContain('Venus for dates, Mercury for talks')
    expect(HALF_DAY * 2).toBe((24 - Number(MORNING.slice(0, 2))) * 60)
    expect(en).toContain('at least half the day')
    expect(en).toContain('60 and 120 degrees')
    expect(en).toContain('90 and 180')
    // Neither one proves the other, and what is our own is called our own.
    expect(en).toContain('That doesn’t mean one proves the other')
    expect(ko).toContain('둘이 서로를 증명하는 건 아니에요')
    expect(en).toContain('rules of our own')
    expect(ko).toContain('우리가 정한 규칙')
    expect(en).toContain('our own light version')
    expect(`${en} ${ko}`).not.toMatch(/agree|confirm|같은 말|별자리|기운|흐름|에너지/)
    // Each paragraph is short enough to be read.
    for (const p of sec.paras) expect(p.en.split(' ').length, p.en).toBeLessThanOrEqual(75)
  })

  it('sentence helpers are clean and grammatical in English', () => {
    const lines = [
      say.addMonth('December', 'en'),
      say.monthSaved(1, 'en'),
      say.todayAria('2026-12-18', 'In-between day', 'en'),
      say.nextGoodLead('en'),
      say.bornLine('Austin', 'Mar 14, 1992', '8:30 AM', 'en'),
      say.bornLine('Chicago', 'Mar 14, 1992', null, 'en'),
      say.sampleBorn('Feb 9, 1995', '6:40 AM', 'Seoul', 'en'),
      say.zoneLine('US Central', 'here', 'Austin', false, 'en'),
      say.zoneLine('Seoul', 'born', 'Seoul', false, 'en'),
      say.zoneLine('US Central', 'here', 'Seoul', true, 'en'),
      say.zoneLine('Seoul', 'born', 'Seoul', true, 'en'),
      say.hoursAround('7:30 am – 11:30 am', 'US Central', true, 'en'),
      say.askCaption(1, 'en'),
      gradeLine('positive', 'December', 'en'),
      gradeLine('mixed', 'December', 'en'),
      gradeLine('caution', 'December', 'en'),
      gradeLine('positive', 'December', 'en', true),
    ]
    for (const l of lines) cleanEn('say', l)
    // The Best day's fold says the same as its hero ('Your top day'), not 'one of your better days'.
    expect(gradeLine('positive', 'December', 'en', true)).toMatch(
      /^Graded on a curve: your top day in December\. /
    )
    expect(gradeLine('positive', 'December', 'ko', true)).toContain('가장 높은 날')
    expect(say.todayAria('2026-12-18', 'In-between day', 'en')).toBe(
      'Today, Friday December 18: In-between day. Open the full reading'
    )
    expect(say.bornLine('Austin', 'Mar 14, 1992', '8:30 AM', 'en')).toBe(
      'Born Austin · Mar 14, 1992 · 8:30 AM'
    )
    expect(say.bornLine('Chicago', 'Mar 14, 1992', null, 'en')).toBe('Born Chicago · Mar 14, 1992')
    expect(say.monthSaved(1, 'en')).toBe('Saved 1 good day as a calendar file.')
    expect(say.askCaption(1, 'en')).toContain('Each question uses 1 credit.')
    expect(say.askCaption(2, 'en')).toContain('Each question uses 2 credits.')
  })

  it('the honesty filter catches the words it is meant to', () => {
    expect(honestyViolations('Good for spending money')).not.toEqual([])
    expect(honestyViolations('Avoid travel')).not.toEqual([])
    expect(honestyViolations('the sky confirms it')).not.toEqual([])
    expect(honestyViolations('This will happen')).not.toEqual([])
    expect(honestyViolations('A task you can finish on your own')).toEqual([])
  })
})

describe('locale entry', () => {
  it('routes every input through enabledLocale', () => {
    for (const raw of ['ko', 'en', 'fr', '', null, undefined, 42]) {
      expect(plainLocale(raw)).toBe(enabledLocale(raw))
    }
  })
})

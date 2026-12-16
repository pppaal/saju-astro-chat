/**
 * 반복 가드 (repeatGuard.ts) — 순수 함수. 합성 문구만.
 * 2026-12-16 리뷰: 후크·첫 줄만 보면 머리만 바꾼 같은 본문(엔진 문장 그대로)이 지나갔다 →
 * 캡션 전체 비교(같은 긴 문장 · 내용어 Jaccard)와 플랫폼별 비교를 더했다.
 */
import { describe, it, expect } from 'vitest'
import {
  SHARED_SENTENCE_MIN_WORDS,
  hookCore,
  isSeriesFixedFactSentence,
  repeatsRecent,
  sharesSentence,
  tooSimilar,
  tooSimilarBody,
  type RecentPost,
} from '@/lib/social/repeatGuard'
import { seriesTopic } from '@/lib/social/series'
import { subjectFor } from '@/lib/social/generateDrafts'
import type { SocialPostDraft } from '@/lib/social/types'

const TODAY = '2026-12-22'

function d(
  id: string,
  over: Partial<SocialPostDraft> & { th?: string; ig?: string } = {}
): SocialPostDraft {
  const { th, ig, ...rest } = over
  return {
    id,
    date: TODAY,
    locale: 'en',
    category: 'zodiac',
    cardName: id,
    hook: `hook ${id}`,
    variants: [
      { platform: 'threads', caption: th ?? `threads ${id}`, hashtags: [] },
      { platform: 'instagram', caption: ig ?? `instagram ${id}`, hashtags: [] },
    ],
    status: 'pending',
    createdAt: `${TODAY}T08:40:00Z`,
    updatedAt: `${TODAY}T08:40:00Z`,
    ...rest,
  } as SocialPostDraft
}

describe('sharesSentence / tooSimilarBody', () => {
  it('a shared sentence of 6+ words counts (case and punctuation ignored); short closers do not', () => {
    expect(SHARED_SENTENCE_MIN_WORDS).toBe(6)
    expect(
      sharesSentence(
        'snake years.\nLet small irritations sleep a night before you answer!',
        'monkey years, wednesday.\nlet small irritations sleep a night before you answer.'
      )
    ).toBe(true)
    expect(sharesSentence('fire or water?', 'something else entirely.\nfire or water?')).toBe(false)
  })

  it('whole-caption Jaccard >= 0.5 counts; same-series frame words are ignored between series posts', () => {
    const a = 'rabbit years get a quiet lift on wednesday, the shared effort day'
    const b = 'a quiet lift on wednesday for rabbit years: the shared effort day'
    expect(tooSimilarBody(a, b)).toBe(true)
    const s1 = '2027 fire goat year for rat-year people: say important things plainly'
    const s2 = '2027 fire goat year for ox-year people: finish old business first'
    expect(tooSimilarBody(s1, s2, true)).toBe(false)
    expect(tooSimilarBody('', b)).toBe(false)
  })

  it('tooSimilar still checks the head only (first three words or Jaccard)', () => {
    expect(tooSimilar('your rest is the plan', 'your rest is a gift')).toBe(true)
  })
})

describe('repeatsRecent — per platform, head and body', () => {
  const recent = (over: Partial<RecentPost> & { id: string; body?: string }): RecentPost => ({
    date: '2026-12-21',
    cardName: over.id,
    text: `old head ${over.id}`,
    ...over,
  })

  it('a different head with the same engine sentence in the body is a repeat', () => {
    const body =
      'wed dec 23 is the lift.\nshared efforts go further on a three harmony day with your sign.'
    const r = [recent({ id: 'old', body })]
    expect(repeatsRecent(d('new', { th: `a brand new opening line.\n${body}` }), r, TODAY)).toBe(
      'similar_text'
    )
  })

  it('compares the platform it is given: the Instagram caption on Instagram', () => {
    const ig = 'Ox years: the steady flame of a candle backs slow, steady building this year.'
    const r = [recent({ id: 'old-ig', text: 'x', body: ig })]
    expect(
      repeatsRecent(d('n', { ig, th: 'totally different words here' }), r, TODAY, 'instagram')
    ).toBe('similar_text')
    expect(
      repeatsRecent(
        d('n', { ig: 'other words', th: 'totally different words here' }),
        r,
        TODAY,
        'instagram'
      )
    ).toBeNull()
  })

  it('older recent rows without a body still work (head-only, as before)', () => {
    const r = [recent({ id: 'legacy' })]
    expect(repeatsRecent(d('n2'), r, TODAY)).toBeNull()
  })
})

describe('repeatsRecent — sentences copied from the subject are not repeats on their own', () => {
  // 2026-12-16 리뷰 2: 시리즈 필수 사실·엔진이 며칠마다 다시 쓰는 띠 문장 하나 때문에 다른 글이
  // 막혀 Threads 가 하루 6건을 못 채웠다.
  const BIRTHDAY = 'A January or early-February birthday counts as the year before.'
  const y2027 = (id: string, date: string, ig: string, th: string): SocialPostDraft => {
    const t = seriesTopic(date)!
    expect(t.series).toBe('y2027')
    return d(id, {
      date,
      series: 'y2027',
      cardName: t.subject.nameEn,
      subjectDetails: [...t.subject.keywordsEn],
      hook: `hook ${id}`,
      ig,
      th,
    })
  }
  const asRecent = (x: SocialPostDraft, platform: 'threads' | 'instagram'): RecentPost => ({
    id: x.id,
    date: x.date,
    cardName: x.cardName,
    text: `${x.hook}\n${x.variants.find((v) => v.platform === platform)!.caption.split('\n')[0]}`,
    body: x.variants.find((v) => v.platform === platform)!.caption,
    series: x.series,
  })

  it('two y2027 posts that share only the birthday-rule fact pass on both platforms', () => {
    const rat = y2027(
      'rat',
      '2026-12-26',
      `Born 1960, 1972, 1984 or 1996? This one is yours.\n${BIRTHDAY}\nThe Goat year sits in quiet friction (hae) with your sign, so say important things plainly.`,
      `rat-year people (1960, 1972, 1984, 1996): the goat year asks you to say it plainly.\n${BIRTHDAY.toLowerCase()}\ndirect or diplomatic?`
    )
    const ox = y2027(
      'ox',
      '2026-12-27',
      `Born 1961, 1973, 1985 or 1997? This one is yours.\n${BIRTHDAY}\nThe Goat year sits opposite your sign (chung): a year of movement, so finish old business first.`,
      `ox-year people (1961, 1973, 1985, 1997): 2027 is a year of movement.\n${BIRTHDAY.toLowerCase()}\nfinish first or start fresh?`
    )
    for (const platform of ['threads', 'instagram'] as const) {
      expect(sharesSentence(asRecent(ox, platform).body!, asRecent(rat, platform).body!)).toBe(true)
      expect(repeatsRecent(ox, [asRecent(rat, platform)], '2026-12-27', platform)).toBeNull()
    }
  })

  it('a series sentence made only of frame words does not count', () => {
    const frame = 'The 2027 Fire Goat year for Goat-year people.'
    expect(
      tooSimilarBody(
        `${frame}\nsay important things plainly and early.`,
        `${frame}\nfinish old business before you start new things.`,
        true
      )
    ).toBe(false)
  })

  it('one engine line shared by two zodiac posts on different days passes; a copied body still does not', () => {
    const engine =
      'The current pushes you forward today. Borrow this momentum for the thing you have hesitated to start.'
    const subjectDetails = [
      'Day pillar 丙寅',
      `Horse (Excellent): ${engine}`,
      'Horse advice: Front-load your heaviest task.',
    ]
    const draft = d('z-new', {
      date: '2026-12-24',
      cardName: 'Horse rising, Monkey caution (丙寅)',
      subjectDetails,
      th: `horse-year people, the day is on your side.\n${engine}\nfront-load the heavy task. what goes first?`,
    })
    const old: RecentPost = {
      id: 'z-old',
      date: '2026-12-21',
      cardName: 'Tiger rising, Pig caution (癸亥)',
      text: 'tiger-year people get a push',
      body: `tiger-year people, start the stalled thing.\n${engine}\nwhich project have you been circling?`,
    }
    expect(repeatsRecent(draft, [old], '2026-12-24')).toBeNull()
    // 본문이 거의 같으면(엔진 문장만 이어 붙인 글) Jaccard 가 여전히 막는다.
    const copied: RecentPost = { ...old, body: draft.variants[0].caption.replace('horse', 'tiger') }
    expect(repeatsRecent(draft, [copied], '2026-12-24')).toBe('similar_text')
    // 소재에 없는 같은 긴 문장은 여전히 반복이다.
    const other = 'Let small irritations sleep a night before you answer anyone.'
    const own: RecentPost = { ...old, body: `tiger years.\n${other}` }
    const z2 = d('z2', {
      date: '2026-12-24',
      cardName: draft.cardName,
      subjectDetails,
      th: `horse years.\n${other}`,
    })
    expect(repeatsRecent(z2, [own], '2026-12-24')).toBe('similar_text')
  })
})

describe('repeatsRecent — one series family (y2027 + week12) and its fixed fact sentences', () => {
  // 2026-12 리뷰 (social4 reviews[1] #2): 브리프가 매번 주는 생일 경계·입춘 카운트다운을 모델이
  // 조금 바꿔 쓰면("you count as the year before") 같은 문장 규칙에 걸렸고, y2027 → week12
  // 사이(다른 시리즈)는 틀 단어도 빠지지 않았다.
  const series = (id: string, date: string, hook: string, ig: string, th: string) => {
    const t = seriesTopic(date)!
    return d(id, {
      date,
      series: t.series,
      seriesSlug: t.slug,
      cardName: t.subject.nameEn,
      subjectDetails: [...t.subject.keywordsEn],
      hook,
      ig,
      th,
    })
  }
  const asRecent = (x: SocialPostDraft, platform: 'threads' | 'instagram'): RecentPost => ({
    id: x.id,
    date: x.date,
    cardName: x.cardName,
    text: `${x.hook}\n${x.variants.find((v) => v.platform === platform)!.caption.split('\n')[0]}`,
    body: x.variants.find((v) => v.platform === platform)!.caption,
    series: x.series,
  })

  it('fixed fact sentences: the birthday cut-off and the Ipchun / LNY countdown, reworded', () => {
    for (const s of [
      'you count as the year before',
      'A January or early-February birthday counts as the year before.',
      'born in january or early february? that makes you the previous animal',
      'it starts at ipchun (the saju new year), wed feb 3, 8:46pm et',
      'the goat year starts at ipchun, feb 3, 8:46pm et (5:46pm pt)',
      'lunar new year is sat feb 6, three days away',
    ]) {
      expect(isSeriesFixedFactSentence(s), s).toBe(true)
    }
    for (const s of [
      'let small irritations sleep a night before you answer',
      'ipchun is the reason your saju year feels different',
      'group plans and joint projects get extra lift this week',
    ]) {
      expect(isSeriesFixedFactSentence(s), s).toBe(false)
    }
  })

  it('two week12 posts that reword the cut-off the same way are not a repeat (Dec 24 Goat, Dec 25 Monkey)', () => {
    const goat = series(
      's-1224',
      '2026-12-24',
      'Goat-year people: Sunday is your team-up day.',
      'Born 1967, 1979, 1991 or 2003? Sun Dec 27 is your team-up day.',
      "1967, 1979, 1991, 2003: goat years in korean astrology. january or early-february birthday? you count as the year before.\n\nsun dec 27 is three harmony (samhap) with your sign. group plans go further.\n\ntue dec 29 is a clash (chung) day. light schedule, big calls can wait.\n\nwhat's the plan you'd move to sunday?"
    )
    const monkey = series(
      's-1225',
      '2026-12-25',
      'Monkey-year folks: Monday is made for teaming up.',
      'Born 1968, 1980, 1992 or 2004? Mon Dec 28 is made for teaming up.',
      '1968, 1980, 1992, 2004: monkey years in korean astrology. january or early-february birthday? you count as the year before.\n\nmon dec 28 is three harmony (samhap) with your sign. do the group thing.\n\nwed dec 30 is a clash (chung) day. simple plans, flexible ones.\n\nsolo grind or group project this week?'
    )
    expect(sharesSentence(asRecent(monkey, 'threads').body!, asRecent(goat, 'threads').body!)).toBe(
      true
    )
    expect(repeatsRecent(monkey, [asRecent(goat, 'threads')], '2026-12-25', 'threads')).toBeNull()
  })

  it('y2027 → week12 hand-off: different animals sharing only the series frame and fixed facts pass', () => {
    // 2/5 y2027 Snake 와 2/9 week12 Monkey — 다른 시리즈 이름이지만 한 가족.
    const snake = series(
      'y-0205',
      '2027-02-05',
      'Born in a Snake year? 2027 runs on your energy.',
      'Born in a Snake year: 1965, 1977, 1989 or 2001? A January or early-February birthday counts as the year before.\nThe Goat year began at Ipchun, Wed Feb 3, 8:46pm ET.\nYour Fire feeds the year: pace yourself.',
      'born in a snake year: 1965, 1977, 1989, 2001.\njanuary or early-february birthday? you count as the year before.\nthe goat year began at ipchun, wed feb 3, 8:46pm et.\nyour fire feeds the year. pace yourself.'
    )
    const monkey = series(
      'w-0209',
      '2027-02-09',
      'Born in a Monkey year? Thursday is your ask day.',
      'Born in a Monkey year: 1968, 1980, 1992 or 2004? A January or early-February birthday counts as the year before.\nThu Feb 11 is your easy-ask day.\nSat Feb 13 is a keep-it-simple day.',
      'born in a monkey year: 1968, 1980, 1992, 2004.\njanuary or early-february birthday? you count as the year before.\nthu feb 11: make the ask.\nsat feb 13: keep it simple.'
    )
    expect(snake.series).toBe('y2027')
    expect(monkey.series).toBe('week12')
    for (const platform of ['threads', 'instagram'] as const) {
      expect(repeatsRecent(monkey, [asRecent(snake, platform)], '2027-02-09', platform)).toBeNull()
    }
    // 같은 띠·같은 출생 연도를 다시 쓰는 본문은 여전히 반복이다 (Jaccard).
    const sameAnimal = series(
      'w-0209b',
      '2027-02-09',
      'Born in a Snake year? Thursday is your ask day.',
      'Born in a Snake year: 1965, 1977, 1989 or 2001? Your Fire feeds the year: pace yourself.',
      'born in a snake year: 1965, 1977, 1989, 2001.\nyour fire feeds the year. pace yourself.'
    )
    expect(repeatsRecent(sameAnimal, [asRecent(snake, 'threads')], '2027-02-09', 'threads')).toBe(
      'similar_text'
    )
  })
})

describe('repeatsRecent — 2026-12 verify review: series vs regular openers, fixed facts only between series, same hook', () => {
  const asRecent = (x: SocialPostDraft, platform: 'threads' | 'instagram'): RecentPost => ({
    id: x.id,
    date: x.date,
    cardName: x.cardName,
    text: `${x.hook}\n${x.variants.find((v) => v.platform === platform)!.caption.split('\n')[0]}`,
    body: x.variants.find((v) => v.platform === platform)!.caption,
    series: x.series,
  })
  const seriesDraft = (id: string, date: string, hook: string, body: string) => {
    const t = seriesTopic(date)!
    return d(id, {
      date,
      series: t.series,
      seriesSlug: t.slug,
      cardName: t.subject.nameEn,
      subjectDetails: [...t.subject.keywordsEn],
      hook,
      ig: body,
      th: body,
    })
  }
  const regular = (
    id: string,
    date: string,
    category: 'zodiac' | 'tarot' | 'saju',
    hook: string,
    body: string
  ) => {
    const s = subjectFor(category, date)
    return d(id, {
      date,
      category,
      cardName: s.nameEn,
      subjectDetails: [...s.keywordsEn],
      hook,
      ig: body,
      th: body,
    })
  }

  it('a week12 Horse post is not blocked by a regular "Horse rising" card that opened the same way', () => {
    // 2/4 정규 띠운세 'Horse rising' 와 2/7 week12 Horse — 둘 다 "Horse-year people" 로 연다.
    const zodiac = regular(
      'z-0204',
      '2027-02-04',
      'zodiac',
      'Horse-year people: start the thing you keep postponing.',
      "horse-year people: today's the day to start the thing you keep postponing.\nmonkey-year people: keep it simple.\nthe other ten animals are on the free daily page."
    )
    const week = seriesDraft(
      's-0207',
      '2027-02-07',
      'Horse-year people: Tuesday is for the talk you put off.',
      'horse-year people (1966, 1978, 1990, 2002): tue feb 9 is your easy day for the talk you put off.\nkeep sat feb 13 light: do fewer things, well.\nput the ask on tuesday.'
    )
    expect(week.series).toBe('week12')
    for (const platform of ['threads', 'instagram'] as const) {
      expect(repeatsRecent(week, [asRecent(zodiac, platform)], '2027-02-07', platform)).toBeNull()
    }
    // 정규 글끼리는 첫 세 단어 규칙이 그대로다.
    const zodiac2 = regular(
      'z-0207',
      '2027-02-07',
      'zodiac',
      'Horse-year people: say the quiet part kindly.',
      'horse-year people: a soft voice wins today.\nsay the thing kindly.'
    )
    expect(repeatsRecent(zodiac2, [asRecent(zodiac, 'threads')], '2027-02-07', 'threads')).toBe(
      'similar_text'
    )
  })

  it('two regular posts that open with the same "year before" sentence are a repeat (fixed facts only between series)', () => {
    const line = 'the version of you that counts is not the one from the year before.'
    const saju = regular(
      'r-0110',
      '2027-01-10',
      'saju',
      'Earth-Ox day: slow wins.',
      `${line}\nearth over earth today: finish, do not start.\nclose one loop before dinner.`
    )
    const tarot = regular(
      'r-0112',
      '2027-01-12',
      'tarot',
      'Judgement: the card of the second look.',
      `${line}\njudgement asks for one honest look back, then a step forward.\nwhich step is first?`
    )
    expect(repeatsRecent(tarot, [asRecent(saju, 'threads')], '2027-01-12', 'threads')).toBe(
      'similar_text'
    )
  })

  it('inside the series family the exact same hook two days later is a repeat', () => {
    const hook = 'Your Goat year starts with one small yes.'
    const y = seriesDraft(
      's-0205',
      '2027-02-05',
      hook,
      "snake-year people (1965, 1977, 1989, 2001): in 2027 your fire feeds the year's earth.\nyou give more than you get, so pace yourself.\nthe goat year began at ipchun, wed feb 3."
    )
    const w = seriesDraft(
      's-0207b',
      '2027-02-07',
      hook,
      'horse-year people (1966, 1978, 1990, 2002): tue feb 9 is your easy day for the favor you put off.\nkeep sat feb 13 light: do fewer things, well.\nput the ask on tuesday.'
    )
    expect(y.series).toBe('y2027')
    expect(w.series).toBe('week12')
    expect(repeatsRecent(w, [asRecent(y, 'threads')], '2027-02-07', 'threads')).toBe('similar_text')
    // 후크만 다르면(틀 단어 Jaccard 도 낮으면) 통과.
    const w2 = { ...w, hook: 'Horse-year people: Tuesday is for the favor.' }
    expect(repeatsRecent(w2, [asRecent(y, 'threads')], '2027-02-07', 'threads')).toBeNull()
  })

  it('the exact same hook is a repeat even when only one side is a series post (both orders)', () => {
    // 2026-12-16 검증 리뷰 3: 한쪽만 시리즈면 첫 세 단어 규칙을 건너뛰어, 카드 이미지에 박히는 같은
    // 후크가 정규 글과 시리즈 글로 두 번 나갔다.
    const hook = 'Horse-year people: ask for the favor.'
    const zodiac = regular(
      'z-0205',
      '2027-02-05',
      'zodiac',
      hook,
      'horse-year people: a soft ask lands today.\nmonkey-year people: keep it simple.'
    )
    const week = seriesDraft(
      's-0207c',
      '2027-02-07',
      hook,
      'horse-year people (1966, 1978, 1990, 2002): tue feb 9 is your easy day for the favor.\nkeep sat feb 13 light.'
    )
    expect(week.series).toBe('week12')
    for (const platform of ['threads', 'instagram'] as const) {
      expect(repeatsRecent(week, [asRecent(zodiac, platform)], '2027-02-07', platform)).toBe(
        'similar_text'
      )
      const later = { ...zodiac, id: 'z-0209', date: '2027-02-09' }
      expect(repeatsRecent(later, [asRecent(week, platform)], '2027-02-09', platform)).toBe(
        'similar_text'
      )
    }
  })

  it('the Lunar New Year post is not blocked by the Ipchun post over one shared word ("starts")', () => {
    const ipchun = seriesDraft(
      's-0203',
      '2027-02-03',
      'The Fire Goat year starts tonight at 8:46pm ET.',
      'korean astrology turns the year at ipchun: wed feb 3, 8:46pm et (5:46pm pt).\nborn this week? you might be a goat.'
    )
    for (const hook of [
      'Happy Lunar New Year: the Year of the Goat is here.',
      'The Year of the Goat starts today.',
      'the goat year starts today for most of the world.',
    ]) {
      const lny = seriesDraft(
        's-0206',
        '2027-02-06',
        hook,
        'the year of the goat starts today, sat feb 6.\nkorea celebrates seollal on sun feb 7.\ndumplings or rice cakes?'
      )
      expect(
        repeatsRecent(lny, [asRecent(ipchun, 'threads')], '2027-02-06', 'threads'),
        hook
      ).toBeNull()
    }
  })

  it('two holiday posts that open with the holiday name are not a first-three-words repeat', () => {
    expect(
      tooSimilar(
        "New Year's Day card: the Knight of Wands. Go.",
        "New Year's Day is a Metal-Dragon day: solid ground."
      )
    ).toBe(false)
    expect(
      tooSimilar(
        'Lunar New Year card: the Star.',
        'Lunar New Year is a Fire-Dragon day: warm start.'
      )
    ).toBe(false)
    // 공휴일 이름 뒤가 같으면 여전히 반복.
    expect(
      tooSimilar(
        'Merry Christmas, Ox-year people: slow wins.',
        'Merry Christmas, Ox-year people: say the warm thing.'
      )
    ).toBe(true)
  })
})

describe('repeatsRecent — 2026-12-16 verify review 4: short series hooks that differ only in filler words', () => {
  const rec = (x: SocialPostDraft): RecentPost => ({
    id: x.id,
    date: x.date,
    cardName: x.cardName,
    text: `${x.hook}\n${x.variants.find((v) => v.platform === 'threads')!.caption.split('\n')[0]}`,
    body: x.variants.find((v) => v.platform === 'threads')!.caption,
    series: x.series,
  })
  const y = (id: string, date: string, card: string, hook: string, th: string) =>
    d(id, { date, series: 'y2027', seriesSlug: 'x', cardName: card, hook, th, ig: th })

  it('N1: "… with one small yes" two days after "… with a small yes" is a repeat', () => {
    const prev = y(
      'ipchun',
      '2027-02-03',
      'Ipchun 2027: the Goat year begins',
      'Your Goat year starts with one small yes.',
      'korean astrology starts the year at ipchun.\nwed feb 3, 8:46pm et.'
    )
    const next = y(
      'snake',
      '2027-02-05',
      '2027 Fire Goat year for Snake-year people',
      'Your Goat year starts with a small yes.',
      'saju starts the goat year at ipchun.\nsnake-year people give more than they get in 2027.'
    )
    expect(hookCore(next.hook)).toBe('goat year starts small yes')
    expect(repeatsRecent(next, [rec(prev)], '2027-02-05', 'threads')).toBe('similar_text')
    // 내용어가 하나라도 다르면 짧은 머리끼리는 반복이 아니다.
    const other = y(
      'snake2',
      '2027-02-05',
      '2027 Fire Goat year for Snake-year people',
      'Your Goat year starts with one big step.',
      'saju starts the goat year at ipchun.\nsnake-year people give more than they get in 2027.'
    )
    expect(repeatsRecent(other, [rec(prev)], '2027-02-05', 'threads')).toBeNull()
  })

  it('I1: the Ipchun and Lunar New Year heads stay apart; too-short cores are not compared', () => {
    const ipchun = y(
      'ipchun',
      '2027-02-03',
      'Ipchun 2027: the Goat year begins',
      'The Fire Goat year starts tonight.',
      'korean astrology starts the year at ipchun, not jan 1.\nwed feb 3, 8:46pm et.'
    )
    const lny = y(
      'lny',
      '2027-02-06',
      'Lunar New Year 2027: the Year of the Goat',
      'Happy Lunar New Year: the Goat year starts today.',
      'happy lunar new year.\nthe goat year is officially here on every calendar.'
    )
    expect(repeatsRecent(lny, [rec(ipchun)], '2027-02-06', 'threads')).toBeNull()
    expect(hookCore('Your year, your call.')).toBe('')
  })
})

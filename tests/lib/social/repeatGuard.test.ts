/**
 * 반복 가드 (repeatGuard.ts) — 순수 함수. 합성 문구만.
 * 2026-12-16 리뷰: 후크·첫 줄만 보면 머리만 바꾼 같은 본문(엔진 문장 그대로)이 지나갔다 →
 * 캡션 전체 비교(같은 긴 문장 · 내용어 Jaccard)와 플랫폼별 비교를 더했다.
 */
import { describe, it, expect } from 'vitest'
import {
  SHARED_SENTENCE_MIN_WORDS,
  repeatsRecent,
  sharesSentence,
  tooSimilar,
  tooSimilarBody,
  type RecentPost,
} from '@/lib/social/repeatGuard'
import { seriesTopic } from '@/lib/social/series'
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

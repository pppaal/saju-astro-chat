/**
 * 소셜 영어 전용(미국 독자) — 공개 문구가 지나는 결정론 검사 전부가 한글을 거절하는지,
 * 엔진 소재의 영어 필드에 한글이 없는지, 자동 발행이 EN 만 고르는지.
 */
import { describe, it, expect, afterEach } from 'vitest'
import { validateCandidate, type DraftCandidate } from '@/lib/social/draftJudge'
import { validateReplyText } from '@/lib/social/replies/classify'
import { validatePlaybookBullets, type LearningRow } from '@/lib/social/learn'
import { autoPublishLocales, englishOnlyProblem } from '@/lib/social/publish'
import { HANGUL_RE } from '@/lib/social/publicTextRules'
import { subjectFor } from '@/lib/social/generateDrafts'
import { SOCIAL_CATEGORIES } from '@/lib/social/types'

const SUBJECT = { nameEn: 'Water-Snake day', keywordsEn: ['Water Snake', 'flow'] }

function candidate(over: Partial<DraftCandidate> = {}): DraftCandidate {
  return {
    hook: 'A Water-Snake day rewards slow, quiet moves',
    instagram: {
      caption: 'The Water Snake day favors patience. Give your next big decision one more night.',
      hashtags: ['#koreanastrology', '#saju', '#astrology', '#horoscope', '#dailyhoroscope'],
    },
    threads: { caption: 'Water Snake energy today: go slow, win anyway.', hashtags: [] },
    youtube: { caption: 'Water Snake day', script: 'Today is a Water Snake day.', hashtags: [] },
    ...over,
  }
}

describe('draft checks (generation + agent edit_draft share validateCandidate)', () => {
  it('a clean English candidate passes', () => {
    expect(validateCandidate(candidate(), SUBJECT, 'saju')).toEqual({ ok: true, problems: [] })
  })

  it('hanja in parentheses is allowed (day pillar naming rule)', () => {
    const c = candidate({ hook: 'A Water-Snake day (癸巳) rewards slow moves' })
    expect(validateCandidate(c, SUBJECT, 'saju').problems).not.toContain('not_english')
  })

  it.each([
    ['hook', candidate({ hook: '오늘은 천천히 가는 날' })],
    [
      'instagram caption',
      candidate({
        instagram: { ...candidate().instagram, caption: 'Water Snake day. 오늘은 쉬어가요.' },
      }),
    ],
    [
      'instagram hashtag',
      candidate({
        instagram: {
          ...candidate().instagram,
          hashtags: ['#koreanastrology', '#사주', '#astrology', '#horoscope', '#saju'],
        },
      }),
    ],
    ['threads hashtag', candidate({ threads: { ...candidate().threads, hashtags: ['#타로'] } })],
    [
      'youtube script',
      candidate({ youtube: { ...candidate().youtube, script: 'Water Snake day 입니다' } }),
    ],
  ])('Hangul in the %s fails with not_english', (_where, c) => {
    expect(validateCandidate(c, SUBJECT, 'saju').problems).toContain('not_english')
  })
})

describe('comment auto-replies (Threads + Instagram)', () => {
  it('a reply that is mostly English but carries a Hangul word is rejected', () => {
    // 80% ASCII 비율은 통과하던 문장 — 이제 한글 한 단어도 안 된다.
    const text = 'Thank you so much for sharing this, it really made our whole day 감사'
    expect(validateReplyText(text)).toEqual({ ok: false, problem: 'not_english' })
    expect(validateReplyText('Thank you so much for sharing this, it really made our day')).toEqual(
      { ok: true, text: 'Thank you so much for sharing this, it really made our day' }
    )
  })
})

describe('weekly learning playbook', () => {
  const row: LearningRow = {
    postId: '101',
    draftId: 'd101',
    platform: 'threads',
    date: '2026-12-01',
    category: 'saju',
    angle: 'A',
    format: 'classic',
    mediaKind: 'image',
    hoursLive: 30,
    hook: 'h',
    firstLine: 'f',
    views: 900,
    likes: 40,
    replies: 12,
    reposts: 3,
    reach: null,
    saves: null,
    profileLinkTaps: null,
    rateBase: 'views',
    sharesPer1k: 3.3,
    likesPer1k: 44.4,
  }
  const ev = [{ postId: '101', metric: 'replies', value: 12 }]

  it('drops a Korean bullet and keeps the English one', () => {
    const out = validatePlaybookBullets(
      {
        bullets: [
          { kind: 'do', text: '질문으로 끝나는 후크가 답글을 더 받았다', evidence: ev },
          { kind: 'do', text: 'End the post with one light question', evidence: ev },
        ],
      },
      [row]
    )
    expect(out?.map((b) => b.text)).toEqual(['End the post with one light question'])
  })
})

describe('auto-publish locales (SOCIAL_AUTO_PUBLISH)', () => {
  const saved = process.env.SOCIAL_AUTO_PUBLISH
  afterEach(() => {
    if (saved === undefined) delete process.env.SOCIAL_AUTO_PUBLISH
    else process.env.SOCIAL_AUTO_PUBLISH = saved
  })

  it.each([
    ['', []],
    ['en', ['en']],
    ['true', ['en']],
    ['1', ['en']],
    ['all', ['en']],
    ['ko,en', ['en']],
    ['ko', []],
    ['nope', []],
  ])('SOCIAL_AUTO_PUBLISH=%j → %j (never ko)', (raw, expected) => {
    process.env.SOCIAL_AUTO_PUBLISH = raw
    expect(autoPublishLocales()).toEqual(expected)
  })
})

describe('publish gate (every path: cron, admin button, agent card)', () => {
  const variant = { caption: 'Go slow today.', hashtags: ['#koreanastrology'] }
  it('passes an English en draft, blocks ko locale and Hangul anywhere public', () => {
    expect(
      englishOnlyProblem({ locale: 'en', hook: 'Go slow', cardName: 'The Star' }, variant)
    ).toBe(null)
    expect(englishOnlyProblem({ locale: 'ko', hook: 'Go slow', cardName: 'x' }, variant)).toBe(
      'not_english'
    )
    expect(
      englishOnlyProblem(
        { locale: 'en', hook: 'Go slow', cardName: 'x' },
        {
          ...variant,
          hashtags: ['#운세'],
        }
      )
    ).toBe('not_english')
    expect(englishOnlyProblem({ locale: 'en', hook: 'Go slow', cardName: '별' }, variant)).toBe(
      'not_english'
    )
  })
})

describe('engine subjects feed English-only fields to prompts, templates and cards', () => {
  it('nameEn / keywordsEn carry no Hangul for every category over a year of US days', () => {
    const start = Date.UTC(2026, 0, 1)
    const bad: string[] = []
    for (let i = 0; i < 366; i++) {
      const date = new Date(start + i * 86_400_000).toISOString().slice(0, 10)
      for (const category of SOCIAL_CATEGORIES) {
        const s = subjectFor(category, date)
        for (const t of [s.nameEn, ...s.keywordsEn]) {
          if (HANGUL_RE.test(t)) bad.push(`${date} ${category}: ${t}`)
        }
      }
    }
    expect(bad).toEqual([])
  })
})

describe('spend-up additions stay English-only (US readers)', () => {
  it('static prompts: draft system, deep direction, judge v2, learning v2, plan options, series carousel', async () => {
    const { buildDraftSystemPrompt, DEEP_DIRECTION_EN, candidateDirection } =
      await import('@/lib/social/generateDrafts')
    const { JUDGE_SYSTEM_PROMPT_V2 } = await import('@/lib/social/draftJudge')
    const { LEARN_SYSTEM_PROMPT, planOptionLines } = await import('@/lib/social/learn')
    const { SERIES_ALL_ANIMALS_CAROUSEL } = await import('@/lib/social/series')
    const texts = [
      buildDraftSystemPrompt(),
      DEEP_DIRECTION_EN,
      candidateDirection(1),
      candidateDirection(4),
      JUDGE_SYSTEM_PROMPT_V2,
      LEARN_SYSTEM_PROMPT,
      ...planOptionLines(),
      SERIES_ALL_ANIMALS_CAROUSEL,
    ]
    for (const t of texts) expect(HANGUL_RE.test(t), t.slice(0, 80)).toBe(false)
  })

  it('series self-link lines and series subjects carry no Hangul (countdown + week-ahead days)', async () => {
    const { SERIES_SELF_LINK_TEMPLATES, selfLinkTarget, selfLinkText } =
      await import('@/lib/social/selfLinkReply')
    const { seriesTopic } = await import('@/lib/social/series')
    for (const pair of Object.values(SERIES_SELF_LINK_TEMPLATES)) {
      for (const line of pair) expect(HANGUL_RE.test(line)).toBe(false)
    }
    for (const date of [
      '2026-12-20',
      '2026-12-26',
      '2027-01-15',
      '2027-02-03',
      '2027-02-07',
      '2027-02-08',
      '2027-03-01',
    ]) {
      const topic = seriesTopic(date)
      expect(topic, date).not.toBeNull()
      const s = topic!.subject
      for (const t of [s.nameEn, ...s.keywordsEn, topic!.angleEn]) {
        expect(HANGUL_RE.test(t), `${date}: ${t}`).toBe(false)
      }
      const line = selfLinkText(
        'zodiac',
        date,
        selfLinkTarget({ category: 'zodiac', series: topic!.series, seriesSlug: topic!.slug })
      )
      // y2027 ⇒ /2027 (무료 미리보기), week12 ⇒ /fortune.
      expect(line).toMatch(topic!.series === 'y2027' ? /\/2027\?/ : /\/fortune/)
      expect(HANGUL_RE.test(line)).toBe(false)
    }
  })
})

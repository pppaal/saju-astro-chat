// @vitest-environment node
// The strict reader of the model's answers and the rules for words, against the real ephemeris.
import { describe, expect, it, vi } from 'vitest'
import { STARTER } from '@/lib/social/toon/starter'
import { TOON_EXAMPLES } from '@/lib/social/toon/writer/examples'
import { exampleJson, toonSystemPrompt } from '@/lib/social/toon/writer/prompt'
import { readAloud, spokenLines } from '@/lib/social/toon/writer/readAloud'
import { textHits, dayMistakes, zodiacMistakes } from '@/lib/social/toon/writer/textRules'
import { parseCandidate, scriptsIn, tidy } from '@/lib/social/toon/writer/validate'
import type { ParsedCandidate } from '@/lib/social/toon/writer/validate'
import { toonProblems } from '@/lib/social/toon/writer'
import type { ToonPost } from '@/lib/social/toon/writer'
import type { ToonStrip } from '@/lib/social/toon/types'
import { strip } from './fixtures'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const parse = (raw: unknown, date = '2027-01-05') =>
  parseCandidate(raw, 'animals', 'strip', { date })
const captionHits = (t: string) => textHits(t, { house: true })
const problems = (r: ParsedCandidate): string[] => (r.ok ? [] : r.problems)
const panels = (...p: unknown[]) => strip({ panels: p })
const close = (actor: Record<string, unknown>, text = 'Oh.') => ({
  scene: 'close',
  ground: 'red',
  actor,
  lines: [{ who: actor.who, text }],
})

describe('the examples of the instruction', () => {
  it.each(TOON_EXAMPLES.map((e, i) => [e.script.hook, i] as const))(
    '%s passes every check exactly as printed',
    (_hook, i) => {
      const { script, fact, threads } = TOON_EXAMPLES[i]
      const r = parseCandidate(JSON.parse(exampleJson(i)), script.series, script.format, {
        date: '2027-01-05',
      })
      expect(problems(r)).toEqual([])
      // a new list of twelve opens with all twelve heads, whatever the model answers
      const asDrawn = script.format === 'twelve' ? { ...script, allTwelve: true } : script
      expect(r.ok && r.candidate).toEqual({ script: asDrawn, fact, threads })
      expect([...textHits(fact), ...textHits(threads), ...zodiacMistakes(threads)]).toEqual([])
    }
  )
  it('cover all four kinds and all three series', () => {
    expect(new Set(TOON_EXAMPLES.map((e) => e.script.format)).size).toBe(4)
    expect(new Set(TOON_EXAMPLES.map((e) => e.script.series)).size).toBe(3)
  })
})

describe('parseCandidate', () => {
  it('repairs harmless slips', () => {
    const r = parse(
      panels(
        close({ who: 'Tiger', face: 'ANGRY', prop: 'coffee' }, '  Who\u2019s   there\u2026 '),
        {
          scene: 'Stage',
          ground: 'Sand',
          place: 'sofa',
          actors: [{ who: 'the Goat', face: 'dead inside', arms: 'phone' }],
          lines: [{ who: 'ox', text: 'Rule 9 \u2014 no.' }],
        },
        close({ who: 'ox', face: 'neutral', arms: 'hold' })
      )
    )
    expect(problems(r)).toEqual([])
    const s = (r.ok && r.candidate.script) as ToonStrip
    expect(s.panels[0]).toMatchObject({
      actor: { who: 'tiger', face: 'angry', arms: 'drink', prop: 'mug' },
      lines: [{ text: "Who's there..." }],
    })
    // the ox is not in the picture: his line comes from outside
    expect(s.panels[1]).toMatchObject({
      place: 'couch',
      actors: [{ who: 'goat', face: 'dead_inside', arms: 'phone', prop: 'phone' }],
      lines: [{ who: 'off', text: 'Rule 9, no.' }],
    })
    // hands that hold nothing are at rest
    expect(s.panels[2]).toMatchObject({ actor: { who: 'ox', face: 'calm' } })
    expect((s.panels[2] as { actor: object }).actor).not.toHaveProperty('arms')
  })

  it.each([
    [
      'unknown animal',
      panels(...Array(3).fill(close({ who: 'cat', face: 'calm' }))),
      'unknown_who:cat',
    ],
    [
      'unknown face',
      panels(...Array(3).fill(close({ who: 'ox', face: 'jealous' }))),
      'unknown_face:jealous',
    ],
    [
      'unknown prop',
      panels(...Array(3).fill(close({ who: 'ox', face: 'calm', prop: 'sword' }))),
      'unknown_prop:sword',
    ],
    [
      'unknown scene',
      panels(...Array(3).fill({ scene: 'poster', ground: 'red' })),
      'unknown_scene:poster',
    ],
    [
      'a ground of its own',
      panels(...Array(3).fill({ ...close({ who: 'ox', face: 'calm' }), ground: 'purple' })),
      'unknown_ground:purple',
    ],
    [
      'two panels',
      panels(close({ who: 'ox', face: 'calm' }), close({ who: 'ox', face: 'calm' })),
      'too_few:panels',
    ],
    [
      'seven panels',
      panels(...Array(7).fill(close({ who: 'ox', face: 'calm' }))),
      'too_many:panels',
    ],
    [
      'a long line',
      panels(...Array(3).fill(close({ who: 'ox', face: 'calm' }, 'a'.repeat(65)))),
      'too_long:line',
    ],
    ['no text', strip({ fact: '  ' }), 'empty:fact'],
    ['another kind', strip({ format: 'spot' }), 'unknown_format:spot'],
    [
      'nobody of the series',
      panels(...Array(3).fill(close({ who: 'jess', face: 'calm' }))),
      'nobody_of_the_series',
    ],
    [
      'the same person twice',
      panels(
        ...Array(3).fill({
          scene: 'stage',
          ground: 'red',
          actors: [
            { who: 'ox', face: 'calm' },
            { who: 'ox', face: 'cry' },
          ],
          lines: [],
        })
      ),
      'twice_in_one_panel',
    ],
    ['Korean letters', strip({ hook: '\uc548\ub155' }), 'not_english'],
    ['not a script', 'hello', 'missing:script'],
  ])('refuses %s', (_name, raw, code) => {
    expect(problems(parse(raw))).toContain(code)
  })

  it('wants all twelve animals with twelve different lines', () => {
    const lines = Object.fromEntries(
      Object.entries(JSON.parse(exampleJson(4)).lines as Record<string, unknown>)
    )
    const twelve = (l: Record<string, unknown>) =>
      parseCandidate({ ...JSON.parse(exampleJson(4)), lines: l }, 'animals', 'twelve')
    const { pig: _pig, ...eleven } = lines
    expect(problems(twelve(eleven))).toEqual(['missing:lines.pig'])
    expect(problems(twelve({ ...lines, pig: lines.dog }))).toEqual(['same_line_twice'])
    expect(problems(twelve({ ...lines, cat: lines.dog }))).toEqual(['unknown_who:thirteenth'])
  })

  describe('pictures that would come twice', () => {
    const tiger = (face: string) => close({ who: 'tiger', face })
    const cover = (who: string, face: string) => ({ ground: 'red', actors: [{ who, face }] })
    const three = [tiger('angry'), tiger('shock'), close({ who: 'ox', face: 'calm' })]

    it('takes a cover of its own, but not the first panel once more', () => {
      const r = parse(strip({ panels: three, cover: cover('tiger', 'panic') }))
      expect(r.ok && r.candidate.script).toMatchObject({ cover: cover('tiger', 'panic') })
      expect(problems(parse(strip({ panels: three, cover: cover('tiger', 'angry') })))).toEqual([
        'cover_shown_twice',
      ])
      expect(
        problems(parse(strip({ panels: three, cover: { ground: 'red', actors: [] } })))
      ).toEqual(['too_few:actors'])
    })

    it('refuses one face alone twice, and a swipe with nothing but letters', () => {
      expect(problems(parse(panels(...three, tiger('shock'))))).toEqual(['same_face_twice'])
      const clock = { scene: 'title', ground: 'black', big: '3 HOURS LATER' }
      expect(problems(parse(panels(...three, clock)))).toEqual(['picture_without_a_picture'])
    })

    it('leaves one pair of hearts in the eyes and makes the others happy', () => {
      const r = parse(
        panels(
          close({ who: 'pig', face: 'love' }),
          close({ who: 'dog', face: 'love' }),
          close({ who: 'ox', face: 'calm' })
        )
      )
      const faces =
        r.ok && r.candidate.script.format === 'strip'
          ? r.candidate.script.panels.map((p) => (p.scene === 'close' ? p.actor.face : ''))
          : r
      expect(faces).toEqual(['love', 'happy', 'calm'])
    })
  })

  it('reads the words on a thing and the stamp on a photo', () => {
    const photo = (over: Record<string, unknown>) => ({
      scene: 'stage',
      ground: 'night',
      actors: [
        { who: 'tiger', face: 'shock', prop: 'thermostat', propText: '84' },
        { who: 'rat', face: 'smug' },
      ],
      photo: '3:12 AM',
      ...over,
    })
    const rest = [close({ who: 'ox', face: 'calm' }), close({ who: 'dog', face: 'cry' })]
    const r = parse(panels(photo({}), ...rest))
    expect(r.ok && r.candidate.script).toMatchObject({
      panels: [{ photo: '3:12 AM', actors: [{ arms: 'hold', propText: '84' }, {}] }, {}, {}],
    })
    if (r.ok) {
      expect(spokenLines(r.candidate.script)).toEqual(['3:12 AM', '84', 'Oh.', 'Oh.'])
      expect(readAloud(r.candidate.script)).toContain(
        'A photo, stamped "3:12 AM": The Tiger, shocked, with the thermostat that says "84"'
      )
    }
    const talking = photo({ lines: [{ who: 'rat', text: 'Ha.' }] })
    expect(problems(parse(panels(talking, ...rest)))).toEqual(['too_many:lines'])
    const mug = close({ who: 'ox', face: 'calm', prop: 'mug', propText: 'BOSS' })
    expect(problems(parse(panels(mug, ...rest)))).toEqual(['words_on_nothing'])
  })

  it('has one kind for all twelve', () => {
    const raw = JSON.parse(exampleJson(4))
    const kind = (k: unknown) => parseCandidate({ ...raw, kind: k }, 'animals', 'twelve')
    const got = kind('search')
    expect(got.ok && got.candidate.script).toMatchObject({ kind: 'search' })
    expect(got.ok && readAloud(got.candidate.script)).toContain('types into a search bar')
    expect(kind('say').ok && kind(undefined).ok).toBe(true)
    expect(problems(kind('sung'))).toEqual(['unknown_kind:sung'])
  })

  it('takes a second line for the star of the twelve, but not the same words again', () => {
    const raw = JSON.parse(exampleJson(4))
    const twelve = (over: Record<string, unknown>) =>
      parseCandidate({ ...raw, ...over }, 'animals', 'twelve')
    const said = (r: ParsedCandidate) =>
      r.ok && r.candidate.script.format === 'twelve' ? r.candidate.script.starLine : r
    expect(said(twelve({ starLine: 'I practiced that.' }))).toBe('I practiced that.')
    expect(said(twelve({ starLine: raw.lines[raw.star].text.toUpperCase() }))).toBeUndefined()
    expect(said(twelve({ starLine: undefined }))).toBeUndefined()
    expect(problems(twelve({ starLine: 'too long '.repeat(9) }))).toEqual(['too_long:star_line'])

    const { script } = TOON_EXAMPLES[4]
    expect(spokenLines(script)).toContain('I forgive you for noticing.')
    expect(readAloud(script)).toContain('Next picture: The Dragon')
  })

  it('wants three different cards', () => {
    const pick = JSON.parse(exampleJson(5))
    const with3 = (cards: unknown[]) =>
      problems(parseCandidate({ ...pick, cards }, 'tarot', 'pick'))
    expect(with3(pick.cards.slice(0, 2))).toEqual(['too_few:cards'])
    expect(with3([pick.cards[0], pick.cards[0], pick.cards[1]])).toEqual(['same_card_twice'])
    expect(with3([{ ...pick.cards[0], card: 22 }, ...pick.cards.slice(1)])).toEqual([
      'unknown_card',
    ])
    expect(problems(parseCandidate(pick, 'sky', 'pick'))).toContain('pick_is_for_tarot')
    const promise = { ...pick.cards[0], answer: 'You will meet somebody in March.' }
    expect(with3([promise, ...pick.cards.slice(1)])).toEqual(['prediction'])
  })

  it('keeps Death, the Tower and the Devil at home around a solemn day', () => {
    const death = JSON.parse(exampleJson(0))
    const on = (date: string) => problems(parseCandidate(death, 'tarot', 'strip', { date }))
    expect(on('2027-01-18')).toEqual(['not_on_a_solemn_day'])
    // it is shown again two days later
    expect(on('2027-01-16')).toEqual(['not_on_a_solemn_day'])
    expect(on('2027-01-19')).toEqual([])
  })

  it('finds the scripts in an answer', () => {
    expect(scriptsIn({ scripts: [1, 2] })).toEqual([1, 2])
    expect(scriptsIn({ hook: 'A' })).toEqual([{ hook: 'A' }])
    expect(scriptsIn({ comics: [] })).toBeNull()
    expect(scriptsIn(null)).toBeNull()
  })

  it('tidies text', () => {
    expect(tidy(' \u201cHi\u201d  \u2014 no\u00a0way \ud83d\ude02\n')).toBe('"Hi", no way')
    expect(tidy('9\u201311 PM')).toBe('9-11 PM')
    expect(tidy('wait \u2014')).toBe('wait...')
  })
})

describe('words that may never appear', () => {
  it.each([
    ['The stars say hi', 'stars_talk'],
    ['Good vibes only', 'mystic_word'],
    ["That's a sign.", 'sign_pun'],
    ['Tag a friend', 'bait'],
    ['He is so fat', 'body'],
    ['My therapist said no', 'illness'],
    ['One more beer', 'alcohol_drugs'],
    ['I will kill him', 'violence'],
    ['Grandpa died', 'death_of_people'],
    ['Thank God', 'faith_politics'],
    ["I'm broke", 'money_trouble'],
    ['Just watch Netflix', 'brand'],
    ['What the hell', 'swearing'],
    ['What an idiot.', 'insult'],
    ["Women can't drive.", 'insult'],
    ['You die alone.', 'self_harm'],
    ["I can't pay rent.", 'money_trouble'],
    ['Me: fine. Also me: not fine.', 'stale_joke'],
    ['Comment below!', 'bait'],
    ['The Rat is dating the Horse', 'animals_in_love'],
    ['The Snake and the Pig are a great match.', 'animals_in_love'],
    ['Plot twist: he was home.', 'stale_joke'],
    ['He understood the assignment.', 'stale_joke'],
    ["Tell me you're tired without telling me you're tired.", 'stale_joke'],
  ])('%s', (text, rule) => {
    expect(textHits(text, { drawn: true })).toContain(rule)
  })

  it.each([
    'The Tiger and the Monkey, in the same house.',
    'I have a system.',
    'He signed it. In pen.',
    'Death would like a word.',
    'My phone died.',
    'The sign says PUSH.',
    'I love soup.',
    'We are out of milk.',
    'It fell. Again. Sorry!',
    'The French toast is mine.',
    'You dropped this. In March.',
    'That was the last slice.',
    'HE STARTED IT.',
    'No comment.',
    'There is a sign on the door. It says no.',
    'Chinese takeout again?',
    "What's the worst that could happen?",
    'Every ending has paperwork.',
    'RIP my weekend.',
    "I'm dead inside but the kitchen is clean.",
    'It was an emergency. I found a hat.',
  ])('lets "%s" through', (text) => {
    expect(textHits(text, { drawn: true })).toEqual([])
  })

  it('lets the roommates share a sentence under the picture too, but no match, no birth years', () => {
    for (const t of [
      'On the old zodiac wheel the Tiger and the Monkey sit exactly across from each other. At dinner, too.',
      'The Dog and the Dragon clash about the trash.',
    ]) {
      expect(captionHits(t), t).toEqual([])
    }
    expect(captionHits('Rat and Ox: a perfect match.')).toContain('animals_in_love')
    // years and plurals speak of readers, not of the people in the house
    for (const t of ['Tigers and Monkeys clash.', 'Tiger years and Monkey years clash.']) {
      expect(captionHits(t), t).toContain('unsafe:animal_pair')
    }
  })

  it('never says which weekday it is where we speak: a comic is seen on two days', () => {
    const ours = (t: string) => dayMistakes(t, '2027-01-12', 'animals', { ours: true })
    for (const t of ['Happy Friday from the Ox.', "It's only Tuesday.", 'Good luck this Monday.']) {
      expect(ours(t), t).toContain('weekday')
    }
    expect(ours('Rule 12 is about Mondays.')).toEqual([])
    expect(ours('She said the opposite on Tuesday.')).toEqual([])
    expect(dayMistakes("It's Tuesday.", '2027-01-12', 'animals')).toEqual([])
  })

  it('checks years, pairs, dates, the Moon and Mercury against our tables', () => {
    expect(zodiacMistakes('Born in 1995? You are the Pig.')).toEqual([])
    expect(zodiacMistakes('Born in 1996? You are the Pig.')).toEqual(['wrong_year_animal'])
    expect(zodiacMistakes('The Rat and the Horse are opposites.')).toEqual([])
    expect(zodiacMistakes('The Rat and the Ox are opposites.')).toEqual(['wrong_opposites'])
    expect(zodiacMistakes('The Rat and the Ox are secret best friends.')).toEqual([])
    expect(zodiacMistakes('The Rat and the Horse are best friends.')).toEqual(['wrong_friends'])
    const sky = (t: string, date = '2027-01-05') => dayMistakes(t, date, 'sky', { ours: true })
    expect(sky('New Moon on January 7.')).toEqual([])
    expect(sky('New Moon on January 9.')).toEqual(['unknown_date'])
    expect(sky('Full moon tonight.')).toEqual(['sky_today'])
    expect(sky('The Moon is in Sagittarius until January 6.')).toEqual([])
    expect(sky('The Moon is in Leo.')).toEqual(['wrong_moon'])
    expect(sky('Mercury is retrograde.')).toEqual(['mercury_is_innocent'])
    expect(sky('Mercury is retrograde.', '2027-02-15')).toEqual([])
  })
})

describe('toonProblems', () => {
  const post = (over: Partial<ToonPost> = {}): ToonPost => ({
    script: TOON_EXAMPLES[1].script,
    igCaption: 'Rule 12 is about the milk.\n\nYour own month, free: destinypal.com/calendar',
    threadsText: 'nobody bought milk.',
    tags: ['a1b', 'webcomic', 'comics'],
    altText: 'Comic.',
    ...over,
  })
  it('accepts a finished post of ours', () => expect(toonProblems(post())).toEqual([]))
  it.each([
    [{ igCaption: 'Rule 12.\n\nFree: example.com/x' }, 'foreign_address'],
    [{ tags: ['one', 'two'] }, 'tags'],
    [{ tags: ['#one', 'two', 'three'] }, 'tags'],
    [{ altText: '' }, 'alt_text'],
    [{ threadsText: 'a'.repeat(221) }, 'too_long:threads'],
    [{ threadsText: 'follow us for more' }, 'caption_bait'],
  ])('%o', (over, code) => expect(toonProblems(post(over))).toContain(code))
})

describe('what a comic may not say, wherever it stands', () => {
  const BAD = [
    ['bait', 'Like and share if this is you!'],
    ['bait', 'Share this if your desk looks like that.'],
    ['promise', 'Guaranteed: your ex comes back.'],
    ['promise', 'Your soulmate arrives on Friday.'],
    ['price', 'Only $4.99 today.'],
    ['price', 'Only 5 dollars today.'],
    ['money_trouble', 'You are going to lose money in May.'],
    ['insult', 'Leos are stupid.'],
    ['insult', 'Scorpios are so toxic.'],
  ] as const
  const hitsOf = (p: ToonPost): string[] => toonProblems(p).map((h) => h.replace(/^caption_/, ''))
  const good = STARTER.find((s) => s.post.script.format === 'strip')!.post
  const script = good.script as ToonStrip

  it.each(BAD)('%s: %s', (rule, said) => {
    const [first, ...rest] = script.panels
    const places: Record<string, ToonPost> = {
      caption: { ...good, igCaption: `${said}\n\n${good.igCaption}` },
      threads: { ...good, threadsText: said },
      hook: { ...good, script: { ...script, hook: said } },
      title: { ...good, script: { ...script, title: said } },
      bubble: {
        ...good,
        script: {
          ...script,
          panels: [
            {
              scene: 'close',
              ground: 'red',
              actor: { who: 'tiger', face: 'grin' },
              lines: [{ who: 'tiger', text: said }],
            },
            ...[first, ...rest],
          ],
        } as ToonStrip,
      },
    }
    for (const [place, post] of Object.entries(places)) {
      const all = hitsOf(post)
      // a hook or a title that is too long is refused before it is read
      expect(
        all.includes(rule) || all.some((h) => /hook|title|long/.test(h)),
        `${place}: ${all}`
      ).toBe(true)
    }
    expect(textHits(said, { drawn: true })).toContain(rule)
  })

  it('everyday sentences stay', () => {
    for (const said of [
      'I like fries and share them.',
      'You like this one? I like it.',
      'He lost his keys, not the car.',
      'Leos are in charge of the speaker.',
      'Two dogs are in the kitchen.',
      'I guard the last cookie.',
      'It is 5 a.m. and he has 12 lists.',
    ]) {
      expect(textHits(said, { house: true }), said).toEqual([])
    }
  })

  it('a new comic has no medal: its number stands backwards in a left hand', () => {
    const raw = panels(
      close({ who: 'tiger', face: 'grin', arms: 'hold', prop: 'medal' }, 'Mine.'),
      close({ who: 'ox', face: 'deadpan' }, 'No.'),
      close({ who: 'tiger', face: 'shock' })
    )
    expect(problems(parse(raw))).toContain('prop_backwards')
    expect(toonSystemPrompt()).not.toMatch(/\bmedal\b/)
  })
})

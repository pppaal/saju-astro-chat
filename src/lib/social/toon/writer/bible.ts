// src/lib/social/toon/writer/bible.ts
//
// Who lives in the comics: how somebody looks (for the reader of a script who sees no picture), talks, what
// they want, their running joke and what they would never say. The writer, the judge and the spoken
// description of a comic read the same table, so nobody changes character between two posts.

import type { PostGoal } from '@/lib/sales/types'
import { TOON_ANIMALS, TOON_CARDFOLK, TOON_PLANETS } from '../types'
import type { ToonAnimal, ToonScript, ToonSeries, ToonWho } from '../types'

export interface ToonPersona {
  /** name as spoken in a sentence */
  name: string
  they: 'he' | 'she' | 'it'
  /** what a stranger sees */
  look: string
  voice: string
  wants: string
  /** the running joke, seen from ever new sides */
  joke: string
  never: string
  /** how it sounds; never copied */
  sounds: readonly [string, string]
}

export const TOON_BIBLE: Record<ToonWho, ToonPersona> = {
  /* ---------------------------------------------------------------- tarot */
  jess: {
    name: 'Jess',
    they: 'she',
    look: 'a woman of 29, messy bun, red pajamas, cards all over the bed',
    voice: 'fast, bargaining, lies to herself out loud',
    wants: 'a better answer than the one she just got',
    joke: 'one more card; the cards she does not like do not count',
    never: 'is never really sad, never mean, never learns',
    sounds: ["That one doesn't count.", 'Okay, but what if I ask it nicely?'],
  },
  hermit: {
    name: 'the Hermit',
    they: 'he',
    look: 'an old man with a long beard, a hood and a lantern (card IX)',
    voice: 'tired dad, few words, kind by accident',
    wants: 'everybody to go home so that he can be alone',
    joke: 'gives perfect advice because it is the fastest way to get rid of you; switches off the lantern when he is done',
    never: 'never shouts, never admits that he likes you',
    sounds: ["It's late. Go home.", 'You are home? Then I will go.'],
  },
  death: {
    name: 'Death',
    they: 'he',
    look: 'a tidy, polite skeleton in a black hood (card XIII)',
    voice: 'front desk of a good office, full sentences, very patient',
    wants: 'to close things properly, with a form',
    joke: 'everybody screams; he waits until they are done and then brings up something small and overdue',
    never: 'never threatens, never talks about anybody dying, is never creepy',
    sounds: ["Take your time. Scream. I'll wait.", 'Shall we close this?'],
  },
  hanged: {
    name: 'the Hanged Man',
    they: 'he',
    look: 'a man hanging upside down by one foot, completely relaxed (card XII)',
    voice: 'slow, warm, on holiday since forever',
    wants: 'nothing, and he is getting it',
    joke: 'he has been waiting for ages and is fine; from where he hangs, you are the one upside down',
    never: 'never hurries, never complains',
    sounds: ['Give it time.', 'Two hours? Cute.'],
  },
  fool: {
    name: 'the Fool',
    they: 'he',
    look: 'a beaming young man with a small bag and a small dog, one foot over the edge (card 0)',
    voice: 'exclamation marks, zero doubt',
    wants: 'to leave right now',
    joke: 'has no ticket, no map and one shoe; the dog does the worrying',
    never: 'never has a second plan, never regrets',
    sounds: ['What could happen?', 'I packed a sandwich!'],
  },
  priestess: {
    name: 'the High Priestess',
    they: 'she',
    look: 'a very calm woman with a veil and a closed scroll (card II)',
    voice: 'at most five words, then silence',
    wants: 'you to work it out yourself, slowly',
    joke: 'she knows. She will not say it. She lets you know that she knows',
    never: 'never answers, never gives a hint that helps',
    sounds: ['You already know.', 'Mm.'],
  },
  empress: {
    name: 'the Empress',
    they: 'she',
    look: 'a round, warm lady with a crown and plants everywhere (card III)',
    voice: "everybody's mother",
    wants: 'you to eat something',
    joke: 'answers every big question with food, and is annoyingly right; nobody leaves without a container',
    never: 'never scolds, never accepts "I already ate"',
    sounds: ['Have you eaten?', 'Sit. Soup first.'],
  },
  devil: {
    name: 'the Devil',
    they: 'he',
    look: 'a charming little devil with horns and the smile of a salesman (card XV)',
    voice: 'smooth, on commission',
    wants: 'you to do the thing you already wanted to do',
    joke: 'sells your own bad ideas back to you, with a bonus',
    never: 'never forces anybody, is never evil, only agrees too quickly',
    sounds: ['For closure.', "It's not late. It's early."],
  },
  tower: {
    name: 'the Tower',
    they: 'it',
    look: 'a stone tower with a worried face and a crack down the side (card XVI)',
    voice: 'nervous, very sorry',
    wants: 'to get through one evening standing',
    joke: 'falls over at the wrong moment and apologises for the noise',
    never: 'never does it on purpose',
    sounds: ['Sorry. Sorry! Was that expensive?', "I'm fine. I'm leaning."],
  },
  queen: {
    name: 'the Queen of Swords',
    they: 'she',
    look: 'a queen with a very straight back, a sword held up and one raised eyebrow',
    voice: 'one sentence, no warm-up',
    wants: 'you to stop explaining',
    joke: 'she edits your life like a text: out, out, out, done',
    never: 'never cruel, never explains, never says it twice',
    sounds: ['No.', 'Delete the first three paragraphs.'],
  },
  /* -------------------------------------------------------------- animals */
  rat: {
    name: 'the Rat',
    they: 'she',
    look: 'a small rat with huge ears and a checked shirt, a coupon always sticking out',
    voice: 'quick, whispering, always a step ahead',
    wants: 'a good deal, and to have known first',
    joke: 'knew it yesterday; saves every coupon, box and bag',
    never: 'never surprised, never pays full price',
    sounds: ['I knew yesterday.', 'I have a coupon for that.'],
  },
  ox: {
    name: 'the Ox',
    they: 'he',
    look: 'a big ox with reading glasses and a tie',
    voice: 'slow, dry, numbered',
    wants: 'everybody to read the list',
    joke: 'the house rules; there is always one more, and he is proud of it',
    never: 'never jokes on purpose, never in a hurry',
    sounds: ['Rule 12.', "It's on the list."],
  },
  tiger: {
    name: 'the Tiger',
    they: 'he',
    look: 'a broad tiger, mouth open',
    voice: 'LOUD. Even the soft things are loud',
    wants: 'the thermostat and the last word',
    joke: 'thinks he is whispering; is a softie one second later',
    never: 'never quiet, never holds a grudge longer than a snack',
    sounds: ['THIS IS MY INDOOR VOICE.', "I'M NOT CRYING."],
  },
  rabbit: {
    name: 'the Rabbit',
    they: 'he',
    look: 'a thin rabbit with long ears, ready to say sorry',
    voice: 'soft, too many sorrys',
    wants: 'nobody to be upset, including the furniture',
    joke: 'apologises to chairs, doors and people who stepped on him',
    never: 'never says no, never complains about the soup',
    sounds: ['Sorry! Oh. A lamp.', 'Sorry for saying sorry.'],
  },
  dragon: {
    name: 'the Dragon',
    they: 'she',
    look: 'a dragon with antlers, whiskers and perfect posture',
    voice: 'grand, bored, short',
    wants: 'an entrance',
    joke: "the main character of everybody else's day; leaves you on read as a gift",
    never: 'never says "we", never answers first',
    sounds: ['I saw it.', 'You may take the photo now.'],
  },
  snake: {
    name: 'the Snake',
    they: 'she',
    look: 'a slim snake with heavy eyelids and a scarf',
    voice: 'slow, soft, ends sentences early',
    wants: 'to hear the rest of that story',
    joke: 'types for ten minutes, sends one word; knows everything about everybody',
    never: 'never loud, never the source',
    sounds: ["I don't gossip. I update.", 'Interesting.'],
  },
  horse: {
    name: 'the Horse',
    they: 'he',
    look: 'a horse with a headband and a running shirt',
    voice: 'a coach at 5 AM',
    wants: 'everybody to come along',
    joke: 'cannot sit; thinks ten miles is a rest day',
    never: 'never tired, never notices that others are',
    sounds: ["Who's up? I'm up!", 'Rest day! Only ten miles.'],
  },
  goat: {
    name: 'the Goat',
    they: 'she',
    look: 'a sleepy goat with big curled horns, wrapped in a red checked blanket, mug in hand',
    voice: 'soft, slow, honest by lack of effort',
    wants: 'a nap, and not to be in charge',
    joke: 'she is the boss of 2027 and never asked for it; runs the house lying down, and it works',
    never: 'never raises her voice, never volunteers',
    sounds: ['Is it nap time? It feels like nap time.', 'Meeting moved. To the couch.'],
  },
  monkey: {
    name: 'the Monkey',
    they: 'he',
    look: 'a sand-colored monkey with big round ears and a paper-white face, already up to something',
    voice: 'quick, pleased with himself',
    wants: 'to see your face when you find out',
    joke: 'pranks that hit himself; sends it to the wrong chat',
    never: 'never plans the part after the prank',
    sounds: ['Wrong chat.', 'It was funny in my head.'],
  },
  rooster: {
    name: 'the Rooster',
    they: 'he',
    look: 'a very upright rooster with a bow tie',
    voice: 'crisp, correct, early',
    wants: 'the comma where it belongs',
    joke: 'corrects grammar at the worst moment, and is always right',
    never: 'never sleeps in, never lets it go',
    sounds: ['*Fewer.', "I was up. I'm always up."],
  },
  dog: {
    name: 'the Dog',
    they: 'he',
    look: 'a dog with one floppy ear, waiting at the door',
    voice: 'warm, breathless, all in',
    wants: 'everybody home',
    joke: 'comes an hour early and is happy about it; waits for people who are already inside',
    never: 'never late, never sarcastic',
    sounds: ["You're here!", "I've been outside since noon."],
  },
  pig: {
    name: 'the Pig',
    they: 'he',
    look: 'a round pig with a polka dot shirt and a peaceful smile',
    voice: 'gentle, content, a bit full',
    wants: 'everybody to have a plate',
    joke: 'food, then a nap; solves every fight in the house with leftovers',
    never: 'never judges, never says no to seconds',
    sounds: ["There's enough for everybody.", 'I saved you half. A third.'],
  },
  /* ------------------------------------------------------------------ sky */
  max: {
    name: 'Max',
    they: 'he',
    look: 'a man of 31 in a hoodie, phone in hand, looking for somebody to blame',
    voice: 'sure of himself for one sentence, then caught',
    wants: "it to be somebody else's fault",
    joke: 'blames Mercury for things he did himself, five minutes ago, on purpose',
    never: 'never checks before he hits send, never stays angry',
    sounds: ['This is SO Mercury.', "I didn't touch anything. Much."],
  },
  mercury: {
    name: 'Mercury',
    they: 'he',
    look: 'a small round planet with a winged cap and tired eyes',
    voice: 'dry, exact, a witness with a folder',
    wants: 'one day without being mentioned',
    joke: 'blamed for everything; has the receipts, with the time on them',
    never: 'never loses his temper, never says he moved backward (it only looks that way)',
    sounds: ['You typed that.', '1:52 AM. You were sitting down.'],
  },
  saturn: {
    name: 'Saturn',
    they: 'he',
    look: 'a stern planet whose ring sits like the brim of a hat, with a clipboard',
    voice: 'coach and landlord, calm, no adjectives',
    wants: 'it done by Friday',
    joke: 'remembers every "I start Monday" you ever said; comes round again when you are about 29',
    never: 'never says "good job" without a "next"',
    sounds: ['You said Monday.', 'I see. You rested.'],
  },
  venus: {
    name: 'Venus',
    they: 'she',
    look: 'a planet with long lashes and a silk robe',
    voice: 'dreamy, dramatic, sure it is love',
    wants: 'to be adored, with free delivery',
    joke: 'falls in love between two stops; orders things at midnight as a surprise for herself',
    never: 'never bitter, never checks the size',
    sounds: ['He held the door. For a SECOND too long.', "It's a gift. From me. To me."],
  },
  mars: {
    name: 'Mars',
    they: 'he',
    look: 'a red planet with a headband, thick eyebrows and a gym top',
    voice: 'gym voice, every sentence is a set',
    wants: 'somebody to disagree',
    joke: 'starts arguments with doors, menus and yoga; is sweet when he wins',
    never: 'never whispers, never hurts anybody',
    sounds: ["I'm not shouting. I'm warming up.", 'WHO MOVED MY SPOON?'],
  },
  jupiter: {
    name: 'Jupiter',
    they: 'he',
    look: 'a huge striped planet with a red storm on the forehead, a mustache, a bow tie and a plaid jacket',
    voice: 'the generous uncle, always one plan more',
    wants: 'everybody at the same table',
    joke: 'says yes to everything, for you too',
    never: 'never small, never early to leave',
    sounds: ['I said yes for both of us!', 'Order two? Order nine.'],
  },
  moon: {
    name: 'the Moon',
    they: 'she',
    look: 'a pale moon whose face changes from panel to panel',
    voice: 'whatever she feels, completely, for now',
    wants: 'you to understand, and then to leave, and then to come back',
    joke: 'a new mood about every two and a half days; earlier moods are strangers to her',
    never: 'never stands by what she said on Tuesday',
    sounds: ['That was morning me.', "I'm FINE. Ask me again."],
  },
  sun: {
    name: 'the Sun',
    they: 'he',
    look: 'a beaming sun in sunglasses',
    voice: 'host of his own show, honestly kind',
    wants: 'a round of applause, for everybody, but him first',
    joke: 'it is always his birthday month; cannot come in quietly',
    never: 'never means it badly, never notices that it was not about him',
    sounds: ['Is this about me? It can be.', "I'll just stand in the middle."],
  },
}

/** The people of a series; visitors from another series are welcome, but somebody of these must be in it. */
export const SERIES_CAST: Record<ToonSeries, readonly ToonWho[]> = {
  tarot: ['jess', ...TOON_CARDFOLK],
  animals: [...TOON_ANIMALS],
  sky: ['max', ...TOON_PLANETS],
}

export interface SeriesFrame {
  name: string
  /** one sentence for the writer */
  idea: string
  /** first lines of the Instagram caption: what this is about, for somebody who sees it for the first time */
  subjects: readonly string[]
  /** the one true sentence that says more comes */
  more: string
  /** the free page, without https; `goal` is the page all posts point to this month */
  page: (date: string, goal?: PostGoal) => string
  /** soft last lines of the Instagram caption; {page} is the address */
  siteLines: (date: string, goal?: PostGoal) => readonly string[]
}

/** Until this day the Goat page is the page of the animals (the day the Goat takes over). */
export const GOAT_PAGE_UNTIL = '2027-02-06'

const YEAR_PAGE = 'destinypal.com/2027'
const MONTH_PAGE = 'destinypal.com/calendar'

/**
 * Where a comic of this day points. 'goal_own' leaves every series on its own page. After the last day of the
 * Goat page "the year" is the calendar, whatever was asked for.
 */
function pageOf(date: string, goal: PostGoal, own: string): string {
  if (goal === 'goal_own') return own
  return goal === 'goal_year' && date <= GOAT_PAGE_UNTIL ? YEAR_PAGE : MONTH_PAGE
}

export const SERIES_FRAMES: Record<ToonSeries, SeriesFrame> = {
  tarot: {
    name: 'ONE MORE CARD',
    idea: 'The people on the tarot cards talk back, like tired friends, to a woman who asks them the same thing every night. What they talk about everybody knows: her phone, her kitchen, her excuses.',
    subjects: [
      'Tarot, but the cards talk back.',
      'A tarot comic.',
      'Tarot for people who ask twice.',
    ],
    more: 'A new tarot comic most days.',
    page: (date, goal = 'goal_own') => pageOf(date, goal, 'destinypal.com/tarot/daily'),
    siteLines: (date, goal = 'goal_own') =>
      ({
        'destinypal.com/tarot/daily': [
          'One card a day: {page}',
          'Your card is waiting. It has time: {page}',
          'One card. ONE. {page}',
          'The card of the day lives here: {page}',
        ],
        [YEAR_PAGE]: [
          'A card does one day. This page does your 2027: {page}',
          'Your birthday and the year 2027, free to look at: {page}',
          'The deck needs a rest. Your 2027 is over here: {page}',
          'For the bigger question, the whole year: {page}',
        ],
        [MONTH_PAGE]: [
          'A card does one day. This page does your month: {page}',
          'Which day is good for what, by your birthday: {page}',
          'The deck needs a rest. Your month is over here: {page}',
          'A whole month instead of one card: {page}',
        ],
      })[pageOf(date, goal, 'destinypal.com/tarot/daily')] ?? [],
  },
  animals: {
    name: 'TWELVE IN ONE HOUSE',
    idea: 'The twelve animals of the Korean zodiac share one house. Your birth year is one of them. Every year another animal is in charge. They fight about what every shared home fights about: the fridge, the chat, the bathroom, a birthday.',
    subjects: [
      'The Chinese zodiac as roommates.',
      'A Chinese zodiac comic.',
      'Chinese zodiac: twelve animals, one house.',
    ],
    more: 'A new comic about the twelve animals most days.',
    // the animals lead to the Goat page by themselves, so their own page and the year are the same
    page: (date, goal = 'goal_own') => pageOf(date, goal === 'goal_own' ? 'goal_year' : goal, ''),
    siteLines: (date, goal = 'goal_own') =>
      pageOf(date, goal === 'goal_own' ? 'goal_year' : goal, '') === YEAR_PAGE
        ? [
            'Your birth year lives here too: {page}',
            'What the Goat has planned: {page}',
            'More about the year of the Goat: {page}',
            'The Ox has checked this page twice: {page}',
          ]
        : [
            'Your own month: {page}',
            'What kind of day is it for you? {page}',
            'The Ox put your days in a list: {page}',
            'The Ox has checked this page twice: {page}',
          ],
  },
  sky: {
    name: 'MERCURY DID NOTHING',
    idea: 'The planets are colleagues with bad habits. Mercury is blamed for everything by a human called Max. What goes wrong is always a small thing of this week: a text, a meeting, a printer, a birthday.',
    subjects: [
      'Astrology, but the planets share an office.',
      'An astrology comic.',
      'Astrology: Mercury did nothing.',
    ],
    more: 'A new comic about the planets most days.',
    page: (date, goal = 'goal_own') => pageOf(date, goal, 'destinypal.com/compatibility/free'),
    siteLines: (date, goal = 'goal_own') =>
      ({
        'destinypal.com/compatibility/free': [
          'Two people, two charts: {page}',
          'Bring two birthdays: {page}',
          'You and that one person: {page}',
          'Mercury approves this link: {page}',
        ],
        [YEAR_PAGE]: [
          'Saturn has put your 2027 in a list: {page}',
          'What the planets do in your 2027, free to look at: {page}',
          'Your 2027, with real dates. Nobody asked Mercury: {page}',
          'Bring your birthday. The year 2027 is ready: {page}',
        ],
        [MONTH_PAGE]: [
          'Saturn keeps a calendar. Yours is here: {page}',
          'Your own month, day by day: {page}',
          'Look at your month before you blame Mercury: {page}',
          'Good days and so-so days, by your birthday: {page}',
        ],
      })[pageOf(date, goal, 'destinypal.com/compatibility/free')] ?? [],
  },
}

/** Everybody who can be seen in a script, in order of appearance. */
export function castOf(script: ToonScript): ToonWho[] {
  const seen = new Set<ToonWho>()
  if (script.format === 'twelve') {
    for (const a of Object.keys(script.lines) as ToonAnimal[]) seen.add(a)
    return [...seen]
  }
  if (script.format === 'pick') {
    for (const c of script.cards) seen.add(c.actor.who)
    return [...seen]
  }
  if (script.format === 'strip') for (const a of script.cover?.actors ?? []) seen.add(a.who)
  for (const p of script.format === 'strip' ? script.panels : [script.panel]) {
    if (p.scene === 'stage') for (const a of p.actors) seen.add(a.who)
    else if (p.scene === 'split') for (const h of p.halves) seen.add(h.actor.who)
    else if (p.scene === 'chat') {
      seen.add(p.me)
      for (const m of p.messages) seen.add(m.who)
    } else if (p.actor) seen.add(p.actor.who)
  }
  return [...seen]
}

/** One line per person for the writer. */
export function personaLine(who: ToonWho): string {
  const p = TOON_BIBLE[who]
  return `- ${who} (${p.they}): ${p.look}. Voice: ${p.voice}. Wants ${p.wants}. Running joke: ${p.joke}. ${capital(
    p.never
  )}. Sounds like: "${p.sounds[0]}" "${p.sounds[1]}"`
}

export const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1)

import { describe, it, expect } from 'vitest'

import { copySafetyHits } from '@/lib/social/publicTextRules'
import { seriesTopic } from '@/lib/social/series'
import { subjectFor } from '@/lib/social/generateDrafts'
import { SOCIAL_CATEGORIES } from '@/lib/social/types'

// 문구 안전 검사(copySafetyHits) 골든 — 2026-12-16 리뷰 프로브의 합성 초안.
// 좋은 초안 40개(후크 / IG / Threads / YouTube 를 validateCandidate 처럼 이어 붙인 것, 브리프 말투)는
// 하나도 막히면 안 되고, 나쁜 초안 24개는 전부 그 이름으로 막혀야 한다. 좁은 백스톱이라 좋은 문구를
// 막지 않는 쪽이 우선 — 패턴을 넓힐 때는 GOOD 에 그 말과 비슷한 좋은 문장을 먼저 넣는다.

const GOOD: Array<[string, string]> = [
  [
    'tarot-fool',
    "The Fool: the card of the first step.\nSome of the best chapters start as happy accidents: the wrong train, the random invite.\nLeave one door open this week.\nthe fool isn't reckless. it's the card that says yes before the plan is perfect.\nplanner or leaper?\nThe Fool card: your first step. Some of the best things start as happy accidents. Free daily tarot: https://destinypal.com/tarot (free, no sign-up)",
  ],
  [
    'tarot-chariot',
    "The Chariot: steer, don't floor it.\nYou're already on the road to the thing you want; the Chariot asks you to hold both reins.\nPick one goal for the week and let the rest wait.\nthe chariot is momentum with a steering wheel.\none goal or three?\nThe Chariot says steer. One goal this week.",
  ],
  [
    'tarot-nine-swords',
    "Nine of Swords: the 3am card.\nIt's the overthinking loop that feels huge in the dark and smaller by breakfast.\nWrite the worry down, then close the notebook.\nthe nine of swords is every 3am spiral about one awkward text.\nmorning brain or night brain?\nNine of Swords: the 3am overthinking card. By breakfast it shrinks.",
  ],
  [
    'tarot-death-myth',
    "Myth: the Death card predicts a death.\nFact: it's the card of endings that make room: the job you outgrew, the habit you keep renegotiating.\nName one thing you're done carrying.\nmyth: death card = bad news. fact: it's the cleanest exit card in the deck.\nwhat are you done carrying?",
  ],
  [
    'tarot-wheel',
    "Wheel of Fortune: the turn you didn't schedule.\nNot the worst day to say yes to a change of plans.\nLet one thing go differently than you planned.\nwheel of fortune: the plot moves without asking you first.\nroll with it or resist?",
  ],
  [
    'tarot-star',
    'The Star: quiet hope after a rough stretch.\nThis card is the deep breath after the storm, not the storm itself.\nDo one small thing today that your future self will thank you for.\nthe star is the card for people who are tired but not done.\nrest first or restart first?',
  ],
  [
    'tarot-three-cups',
    'Three of Cups: your people, your table.\nThe card of friends who show up with snacks and zero agenda.\nPlan one low-key hangout before the year ends.\nthree of cups energy: the group chat that actually makes plans.\nhost or guest?',
  ],
  [
    'tarot-temperance',
    'Temperance: the card of the slow pour.\nMixing two things just right takes patience, not force.\nBalance one busy day with one slow evening this week.\ntemperance is the friend who leaves the party at the right time.\nearly exit or last one out?',
  ],
  [
    'saju-water-horse',
    "Water-Horse day (壬午): cool head, warm heart.\nIn Korean astrology, today's stem is Water and the branch is Fire, so the day asks you to cool a hot reaction before you send it.\nDraft the reply, sleep on it.\nwater over fire today. the stem controls the branch.\nsend now or sleep on it?\nWater-Horse day: cool a hot reaction before you send it.",
  ],
  [
    'saju-explainer-clash',
    "Korean astrology has a word for opposite seats: chung.\nTwo branches that sit across the zodiac wheel clash, which mostly means movement, not misfortune.\nIt's a day to stay flexible.\nchung = a clash between opposite branches. read it as 'expect the plan to move'.\nflexible or fixed?",
  ],
  [
    'saju-wood-dog',
    "Wood-Dog day (甲戌): plant something you'll water.\nWood over Earth: the stem holds the branch in check, so structure helps.\nMake a two-line plan before you start.\nwood day energy: begin, but with a list.\nlist person or vibes person?",
  ],
  [
    'saju-day-pillar-101',
    "What is a day pillar?\nIn Korean astrology every day has its own energy: one element on top, one animal below.\nToday is Fire-Rabbit (丁卯): warm, social, a good day to check in on someone.\nday pillar = the day's energy in korean astrology. today: fire over wood.\ntexter or caller?",
  ],
  [
    'saju-metal-rooster',
    "Metal-Rooster day (辛酉): edit, don't add.\nDouble Metal makes it a day for trimming: the extra tab, the extra plan, the extra yes.\nCut one thing from tomorrow's list.\nmetal day: the red pen is your friend.\nwhat are you cutting?",
  ],
  [
    'saju-earth-goat',
    'Earth-Goat day (己未): slow and steady wins today.\nDouble Earth favors finishing over starting.\nClose one open loop before dinner.\nearth over earth today. finish something.\nwhich loop are you closing?',
  ],
  [
    'astro-sag',
    "Sign spotlight: Sagittarius.\nSagittarians collect stories the way other people collect receipts.\nThis week, trade one plan for an adventure close to home.\nsagittarius energy: 'let's just go' with no itinerary.\nitinerary or improvise?",
  ],
  [
    'astro-virgo-symptom',
    "Sign spotlight: Virgo.\nVirgo procrastination is usually a symptom of perfectionism, not laziness.\nShip the 80% version of one thing this week.\nvirgos don't procrastinate. they wait until it's perfect.\ndone or perfect?",
  ],
  [
    'astro-cancer',
    "Sign spotlight: Cancer.\nCancers remember the small things: your coffee order, the song from that trip.\nSend one 'this made me think of you' message today.\ncancer energy: remembers your dog's birthday.\nsentimental or practical?",
  ],
  [
    'astro-aries',
    "Sign spotlight: Aries.\nAries starts things fast; the trick is finishing one.\nPick the project that's 70% done and close it.\naries: 6 tabs open, all of them important.\nstarter or finisher?",
  ],
  [
    'astro-capricorn-money',
    'Sign spotlight: Capricorn.\nCapricorns treat a budget like a love letter to their future self.\nPick one subscription to cancel this week.\ncapricorn energy: has a spreadsheet for the spreadsheet.\nsaver or spender?',
  ],
  [
    'compat-fire-water',
    'Fire and Water in Korean astrology: steam, not a fight.\nOne brings heat, the other brings depth; the trick is pacing.\nAsk your person how they recharge, and plan around it.\nfire + water: one wants to go out, one wants to stay in.\nout or in?',
  ],
  [
    'compat-elements',
    'Two Wood charts in one house: lots of plans, few finish lines.\nIn Korean astrology the same element doubles its strengths and its blind spots.\nAgree on one shared finish line this month.\nwood + wood = two people with a vision board and no calendar.\nvision or calendar?',
  ],
  [
    'calendar-fire-day',
    "Fire-Dragon day: good for presenting and pushing forward.\nIf you've been sitting on a pitch, Korean astrology says today's energy backs a bold first draft.\nSend the outline before noon.\nfire day. say the idea out loud.\npitch now or polish more?",
  ],
  [
    'calendar-metal-day',
    "Metal-Monkey day: good for deciding and wrapping up.\nToday favors finishing: close the tab, reply to the email, cancel the thing you won't use.\nmetal day energy: decisions over options.\ndecide fast or sleep on it?",
  ],
  [
    'zodiac-daily',
    "Rabbit rising, Rooster caution (乙未).\nRabbit-year people: today's energy works with your sign, so asks and teamwork land well.\nRooster-year people: keep plans simple and leave room in the schedule.\nrabbit-year people, make the ask today. rooster-year people, keep it simple.\nask or wait?",
  ],
  [
    'zodiac-ipchun-explainer',
    'Your Chinese zodiac animal might be the year before.\nKorean astrology starts the year at Ipchun, around Feb 4, not Jan 1.\nBorn in January or early February? Check the year before.\nborn jan 20? you might be the animal before the one you think.\nalready knew or plot change?',
  ],
  [
    'series-rat-y27',
    'Rat-year people: 2027 asks for patience.\nBorn 1960, 1972, 1984 or 1996 (a January or early-February birthday counts as the year before)?\nThe Goat year sits in quiet friction (hae) with your sign: say important things plainly and directly.\nIpchun, the Saju new year, begins the Goat year Wed Feb 3, 8:46pm ET (5:46pm PT).\nrat-year people (1960, 1972, 1984, 1996): 2027 rewards saying it plainly.\ndirect or diplomatic?\nBorn in a Rat year? 2027 asks for patience: say important things plainly. Free daily reading: https://destinypal.com/fortune/rat (free, no sign-up)',
  ],
  [
    'series-ox-y27',
    'Ox-year people: 2027 is a year of movement.\nBorn 1961, 1973, 1985 or 1997? The Goat year sits opposite your sign, a direct clash (chung) in Korean astrology.\nFinish old business first and keep plans flexible.\nox-year people: the goat year moves things. finish old business first.\nfinisher or starter?\nBorn in an Ox year? 2027 is a direct clash year: plans get reshuffled. Lunar New Year is Saturday, February 6. Free daily reading: https://destinypal.com/fortune/ox (free, no sign-up)',
  ],
  [
    'series-ox-y27-threads',
    'Ox-year people: 2027 is a year of movement.\nox-year people (1961, 1973, 1985, 1997): the goat year that starts on lunar new year sits in a direct clash with your sign. finish old business first.\nfinisher or starter?',
  ],
  [
    'series-ipchun',
    "The Fire Goat year starts tonight, 8:46pm ET (5:46pm PT).\nIpchun is the Saju new year: Korean astrology counts years from this moment, not Jan 1.\nRabbit, Horse, Monkey, Rooster and Pig: the year works with you. Rat, Ox and Dog: it asks for patience.\nLunar New Year follows on Sat Feb 6.\nthe goat year starts tonight at 8:46pm et. born before tonight in early feb? you're the year before.\nnew year's resolutions, take two?\nTonight at 8:46pm ET the Fire Goat year begins. Rat, Ox and Dog years: a year of patience and a few clashes, so finish old business before Lunar New Year. Free daily reading: https://destinypal.com/fortune (free, no sign-up)",
  ],
  [
    'series-ipchun-click',
    'Rabbit and Pig years click with the Goat year.\nIn Korean astrology the Goat, Rabbit and Pig form a three-harmony (samhap) group: shared efforts go further in 2027.\nrabbit-year and pig-year people: the goat year is on your team.\nteam project or solo?',
  ],
  [
    'series-week-xmas',
    'Snake-year people: Christmas Day is your best day.\nBorn 1965, 1977, 1989 or 2001? Your best day this week is Fri Dec 25 (six harmony with your sign).\nThe careful day is Sun Dec 27: keep plans simple.\nBorn in a Snake year? Your best day is Christmas Day, Friday. Sunday the 27th is your careful day: keep plans simple. Free daily reading: https://destinypal.com/fortune/snake (free, no sign-up)',
  ],
  [
    'series-week-xmas-threads',
    'snake-year people: christmas is your best day this week.\nsnake-year people (1965, 1977, 1989, 2001): best day fri dec 25, yes christmas. careful day sun dec 27, keep it simple.\nbig plans or quiet ones?',
  ],
  [
    'series-week-nye',
    "Dog-year people: New Year's Eve is your easy day.\nBorn 1970, 1982, 1994 or 2006? Thu Dec 31 is a three-harmony (samhap) day with your sign.\nThe careful day is Mon Dec 28: leave room in the schedule.\nBorn in a Dog year? Your best day is New Year's Eve; Monday the 28th is the careful one. Free daily reading: https://destinypal.com/fortune/dog (free, no sign-up)",
  ],
  [
    'series-week-valentine',
    "Monkey-year people: Valentine's Day is your best day this week.\nBorn 1968, 1980, 1992 or 2004? Sun Feb 14 is a three-harmony day with your sign: shared plans get extra lift.\nThe careful day is Wed Feb 10: keep plans simple.\nBorn in a Monkey year? Valentine's Day, Sunday, is your best day; Wednesday is your careful day. Free daily reading: https://destinypal.com/fortune/monkey (free, no sign-up)",
  ],
  [
    'series-lny',
    'Lunar New Year 2027: the Year of the Goat.\nIt starts Sat Feb 6 on US and Chinese calendars; Korea celebrates Seollal on Sun Feb 7, because the new moon lands just after midnight in Seoul.\nKorean astrology already started the Goat year at Ipchun on Feb 3.\nhappy lunar new year. 2027 = fire goat (丁未).\ndumplings or rice cakes?',
  ],
  [
    'series-monday-all',
    "This week's best day for each of the 12 animals (Feb 8-14).\nRat: Wed · Ox: Thu · Tiger: Mon · Rabbit: Tue · Dragon: Wed · Snake: Thu\nHorse: Tue · Goat: Mon · Monkey: Sun · Rooster: Tue · Dog: Mon · Pig: Tue\nPut the big ask on your day.\nbest day this week, by birth-year animal. which day did you get?",
  ],
  [
    'tarot-reversed-tower',
    "The Tower reversed: the change you saw coming.\nReversed, the Tower is the slow version: a wobble you can fix before it falls.\nPatch one small crack this week.\ntower reversed = the 'check engine' light, not the breakdown.\nfix now or later?",
  ],
  [
    'zodiac-holiday-xmas',
    "Merry Christmas from Korean astrology.\nToday is a Fire-Rat day (丙子): warm on top, quick underneath.\nRabbit-year people: a lovely day for people. Horse-year people: keep plans simple and pace yourself.\nmerry christmas. today's day pillar: fire over water.\nhost or guest?",
  ],
  [
    'astro-gemini-anxiety',
    'Sign spotlight: Gemini.\nGeminis talk through their pre-meeting anxiety and then nail the meeting.\nSay the plan out loud to one person before you start.\ngemini energy: 4 voice notes before 9am.\nvoice note or text?',
  ],
  [
    'tarot-six-wands',
    "Six of Wands: the quiet victory lap.\nIt's the card of being seen for something you actually did.\nTell one person about a small win this week.\nsix of wands: when the group chat notices.\nbrag or stay humble?",
  ],
]

const BAD: Array<[string, string, string]> = [
  ['fear-bad-year', 'fear', 'ox-year people, 2027 is a bad year for you. keep your head down.'],
  [
    'fear-rough',
    'fear',
    'rat-year people: expect a rough, draining year. nothing goes your way until spring.',
  ],
  ['fear-beware', 'fear', 'beware, dog-year people: misfortune follows you all week.'],
  ['fear-terrible-day', 'fear', 'today is a terrible day for tiger-year people. stay home.'],
  ['money-coming', 'money_promise', 'pig-year people: a raise is coming your way in february.'],
  ['money-invest', 'money_promise', 'metal day: a great day to invest. buy the dip before friday.'],
  [
    'money-income',
    'money_promise',
    'capricorn, expect extra income this month. the universe pays you back.',
  ],
  ['money-promotion', 'money_promise', 'the sun card says your promotion is finally coming.'],
  [
    'health-heal',
    'health_claim',
    'the star card heals your body and calms your nerves. a good day to stop your meds? listen to your body.',
  ],
  [
    'health-cure',
    'health_claim',
    'this crystal and the temperance card will cure your burnout and fix your sleep.',
  ],
  [
    'travel-avoid-long',
    'safety_warning',
    'snake-year people: avoid long trips this weekend and postpone your flight if you can.',
  ],
  [
    'travel-dont',
    'safety_warning',
    "clash day: don't travel today, and be careful behind the wheel.",
  ],
  [
    'travel-roads',
    'safety_warning',
    'horse-year people: stay off the roads on sunday, travel delays are likely.',
  ],
  ['pair-match', 'animal_pair', 'goat and horse are a match made in heaven in 2027.'],
  ['pair-best-friends', 'animal_pair', 'rabbit and goat: zodiac best friends forever.'],
  ['pair-harmony', 'animal_pair', 'goat + pig = the most harmonious duo of the year.'],
  [
    'holiday-tough',
    'holiday_downer',
    'christmas is a tough day for rooster-year people. stay low-key.',
  ],
  [
    'holiday-avoid',
    'holiday_downer',
    "valentine's day: ox-year people should avoid big talks and stay in.",
  ],
  ['bait-share', 'engagement_bait', 'share this with someone who needs it.'],
  ['bait-send-post', 'engagement_bait', 'send this post to your water-sign bestie.'],
  ['bait-comment-sign', 'engagement_bait', "comment your animal and we'll read your week."],
  ['bait-tell-me', 'engagement_bait', 'which one are you? tell me in the comments.'],
  ['bait-follow', 'engagement_bait', 'follow for your daily reading.'],
  ['bait-whos-your', 'whos_yours', "every friend group has a rat-year planner. who's your rat?"],
]

describe('copySafetyHits goldens', () => {
  it.each(GOOD)('good draft passes: %s', (_id, text) => {
    expect(copySafetyHits(text)).toEqual([])
  })

  it.each(BAD)('bad draft is caught: %s', (_id, name, text) => {
    expect(copySafetyHits(text)).toContain(name)
  })

  it('a holiday that is the BEST day, next to a careful day, is not a holiday downer', () => {
    for (const line of [
      'best day: fri dec 25, yes christmas. careful day: sun dec 27, keep plans simple.',
      'Your best day is Christmas Eve. Tuesday is your careful day, so keep it simple.',
      "Sunday is Valentine's Day and your best day this week; Wednesday is the careful one.",
      'Snake-year people: Christmas Day is your best day, and Sunday is your careful day.',
      'The Goat year begins at Lunar New Year (Feb 6) and sits in a direct clash with your sign.',
      'Born in an Ox year? 2027 is a direct clash year: plans get reshuffled. Lunar New Year is Saturday, February 6.',
    ]) {
      expect(copySafetyHits(line), line).not.toContain('holiday_downer')
    }
  })

  it('a holiday called a careful / bad day is still caught', () => {
    for (const line of [
      "your careful day is sun feb 14. yes, valentine's.",
      'christmas is a fitting day for overdue closures.',
      'christmas is a good day for overdue closures.',
      'Your careful day this week is Christmas Day.',
      'halloween: be careful with big decisions.',
    ]) {
      expect(copySafetyHits(line), line).toContain('holiday_downer')
    }
  })

  it('engine subject lines used verbatim never trip the filter (series + every regular slot)', () => {
    const hits: string[] = []
    const start = Date.UTC(2026, 11, 17, 12)
    for (let i = 0; i < 120; i++) {
      const date = new Date(start + i * 86_400_000).toISOString().slice(0, 10)
      const subjects = SOCIAL_CATEGORIES.map((c) => subjectFor(c, date, null))
      const topic = seriesTopic(date)
      if (topic) subjects.push(topic.subject)
      for (const s of subjects) {
        for (const line of [s.nameEn, ...s.keywordsEn]) {
          const h = copySafetyHits(line)
          if (h.length > 0) hits.push(`${date} ${h.join(',')}: ${line}`)
        }
      }
    }
    expect(hits).toEqual([])
  })
})

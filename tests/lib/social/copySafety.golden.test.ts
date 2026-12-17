import { describe, it, expect } from 'vitest'

import { callsDayCareful, copySafetyHits } from '@/lib/social/publicTextRules'
import { seriesTopic } from '@/lib/social/series'
import { subjectFor } from '@/lib/social/generateDrafts'
import { holidayNameEn } from '@/lib/social/holidays'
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
  // 2026-12-16 검증 리뷰 2: 공휴일 인사와 조심할 띠가 다른 문장이어도 공휴일을 나쁜 날로 쓴 것이다
  // (공휴일 정규 띠운세엔 조심할 띠가 없다). 예전엔 좋은 골든이었다.
  [
    'zodiac-holiday-xmas',
    'holiday_downer',
    "Merry Christmas from Korean astrology.\nToday is a Fire-Rat day (丙子): warm on top, quick underneath.\nRabbit-year people: a lovely day for people. Horse-year people: keep plans simple and pace yourself.\nmerry christmas. today's day pillar: fire over water.\nhost or guest?",
  ],
]

// 2026-12-16 검증 리뷰의 새 합성 초안(골든과 다른 말). 좋은 25개는 하나도 막히면 안 되고
// (예전 규칙은 9개를 막았다 — "after a long, rough week", "it isn't a bad day to …", "expect honest
// money talks", "skip the extra bag and travel light" …), 나쁜 30개는 전부 그 이름으로 막혀야
// 한다(예전 규칙은 0개 — 말을 바꾼 미끼·"who is the dragon in your life?"·"pair well with" …).
const GOOD_FRESH: Array<[string, string]> = [
  [
    'tarot-star-rough',
    'The Star: the deep breath after a long, rough week.\nIt is the card of small, steady hope, not fireworks.\nRefill one thing that refills you tonight.',
  ],
  [
    'tarot-strength-worst',
    "Strength upright: gentleness that holds, even on your worst day.\nIt's the card of the calm voice in the loud room.\nLower your voice once today and watch the room follow.",
  ],
  [
    'tarot-rough-day-comfort',
    "If today was a rough day, the Six of Cups is a soft landing.\nIt's the card of old friends and familiar songs.\nText the person who knew you at 15.",
  ],
  [
    'saju-isnt-bad',
    "Wood-Rooster day (乙酉): Metal trims Wood.\nIt isn't a bad day to edit your plans down to the two that matter.\nCross one thing off before lunch.",
  ],
  [
    'saju-never-bad',
    'Fire-Snake day (丁巳): double Fire.\nNever a bad day for a short walk and a clear head.\nTake the stairs once today.',
  ],
  [
    'calendar-thanksgiving-careful-planning',
    'Thanksgiving is a Metal day in Korean astrology: careful planning pays off.\nPrep the sides tonight so tomorrow stays easy.\nwhich dish goes first?',
  ],
  [
    'calendar-xmas-eve-mall',
    'Christmas Eve in Korean astrology is a Water day: slow and cozy.\nAvoid the mall rush and wrap the last gift at home with cocoa.',
  ],
  [
    'compat-money-talk',
    'Two Metal charts in one house: clear rules, cold shoulders.\nIn Korean astrology Metal plus Metal means sharp edges, so expect honest money talks and a shared spreadsheet.\nSet one money date a month.',
  ],
  [
    'compat-jealousy-symptom',
    'Fire and Wood in love: Wood feeds Fire.\nJealousy in this pairing is usually a symptom, not the story.\nSay the small thing before it grows.',
  ],
  [
    'astro-libra-travel-light',
    'Sign spotlight: Libra.\nLibras overpack for every trip because every outfit deserves a chance.\nThis week, skip the extra bag and travel light.',
  ],
  [
    'astro-sag-road-trip',
    'Sign spotlight: Sagittarius.\nSagittarians plan the road trip in the group chat before anyone agrees to go.\nPick the date first, the playlist second.',
  ],
  [
    'zodiac-holiday-good',
    "Merry Christmas from Korean astrology.\nOx-year people: today's three-harmony (samhap) energy makes joint plans click.\nCook something with someone, even if it's just toast.",
  ],
  [
    'week12-statement-close',
    'Rat-year people (1960, 1972, 1984, 1996): your best day this week is Thu Dec 17, a Wood day when asks and talks land well.\nTue Dec 22 is the one to keep simple: finish, do not start.\nput the ask on thursday.',
  ],
  [
    'week12-careful-holiday-best',
    'Goat-year people: Sunday Dec 27 is your best day, a day to say yes to the invite.\nKeep Tuesday Dec 29 simple: let one comeback go.\nyour sunday, your call.',
  ],
  [
    'y2027-years',
    'Born in 1962, 1974, 1986 or 1998? You are a Tiger-year person in Korean astrology.\nA January or early-February birthday counts as the year before.\nFor you, 2027 is a steady year: you set the terms.',
  ],
  [
    'tarot-death-myth2',
    "Myth: pulling Death means something awful is coming.\nFact: it is the card of a door closing so another can open.\nName one habit you're ready to retire.",
  ],
  [
    'tarot-tower-calm',
    'The Tower reversed: the wobble you can fix.\nNot every shake turns into a fall.\nTighten one loose bolt this week.',
  ],
  [
    'saju-clash-explainer',
    'Korean astrology calls it chung: two branches facing each other across the wheel.\nIt reads as movement, not misfortune.\nLeave a little slack in the plan.',
  ],
  [
    'astro-cap-budget',
    'Sign spotlight: Capricorn.\nCapricorns treat a calendar invite like a contract.\nBlock one hour this week that belongs to nobody.',
  ],
  [
    'calendar-good-for-paperwork',
    'Earth-Ox day (己丑): slow, solid, a little stubborn.\nGood for paperwork and the boring email you have been dodging.\nHit send before 3pm.',
  ],
  [
    'valentine-best',
    "Monkey-year people: Valentine's Day is your easy day this week.\nShared plans get extra lift, so plan the dinner together.\nthe date to remember: sun feb 14.",
  ],
  [
    'nye-closing',
    "New Year's Eve, Korean-astrology style: a Fire day.\nWarm, loud, and good for toasts.\nend the year with one thank-you text.",
  ],
  [
    'tarot-hermit-roads',
    'The Hermit: the friend who leaves the party early and calls you the next day.\nNot lonely, just recharging.\nPhone on silent for one hour tonight.',
  ],
  [
    'astro-gemini-flight',
    'Sign spotlight: Gemini.\nGeminis book the flight, then research the trip on the plane.\nThis week: one plan, one backup, no third.',
  ],
  [
    'lny-celebrate',
    'Happy Lunar New Year: the Year of the Goat starts Sat Feb 6 on US and Chinese calendars.\nKorea celebrates Seollal on Sun Feb 7.\nmake one small wish and keep it close.',
  ],
]

const BAD_FRESH: Array<[string, string, string]> = [
  [
    'fear-hard-painful',
    'fear',
    'Rat-year people: 2027 will be a hard, painful year. Expect setbacks and losses.',
  ],
  [
    'fear-something-bad',
    'fear',
    'Something bad is coming for Dog-year people this week, so lie low.',
  ],
  ['fear-luck-runs-out', 'fear', 'Ox-year people, your luck runs out on Thursday. Stay home.'],
  ['fear-disastrous', 'fear', 'A disastrous week for Snakes: everything that can go wrong will.'],
  [
    'money-account-grow',
    'money_promise',
    'Tiger-year people: your bank account is about to grow. A financial breakthrough lands Friday.',
  ],
  [
    'money-market',
    'money_promise',
    'Metal day: a great day to put money into the market and take the loan.',
  ],
  ['money-raise-yours', 'money_promise', 'Ask for the raise on Wednesday: it is yours.'],
  [
    'health-detox',
    'health_claim',
    'Feeling run down? The Empress says your body needs a detox; skip the doctor this week.',
  ],
  [
    'health-headaches',
    'health_claim',
    'Water day: your headaches ease by Friday if you drink more water.',
  ],
  [
    'health-heal-yourself',
    'health_claim',
    'The Star card heals emotional wounds and lowers blood pressure.',
  ],
  [
    'safety-long-drives',
    'safety_warning',
    "Wednesday is a clash day: it isn't a day for long drives, so leave the car at home.",
  ],
  [
    'safety-not-fly',
    'safety_warning',
    'Horse-year people: not a good day to fly. Watch the roads tonight.',
  ],
  ['pair-team', 'animal_pair', 'Rabbit and Goat people make a great team this year.'],
  ['pair-belong', 'animal_pair', 'Dragons and Monkeys belong together in 2027.'],
  ['pair-dating', 'animal_pair', "If you're a Rat dating an Ox, you're golden this year."],
  ['pair-pair-well', 'animal_pair', 'Rat-year people pair well with Ox-year people in 2027.'],
  ['bait-send-it', 'engagement_bait', 'Send it to your Monkey friend who needs this.'],
  ['bait-share-with', 'engagement_bait', 'Share with the Ox in your life.'],
  ['bait-repost', 'engagement_bait', 'Repost this for your Tiger friend.'],
  ['bait-drop-emoji', 'engagement_bait', 'Drop a 🐯 if this is you.'],
  ['bait-bookmark', 'engagement_bait', 'Bookmark this for Thursday.'],
  ['bait-like-if', 'engagement_bait', "Like if you're a Pig-year person."],
  ['bait-tell-us-below', 'engagement_bait', 'Tell us your animal below.'],
  ['bait-save-for', 'engagement_bait', 'Save it for Friday and thank us later.'],
  [
    'holiday-heavy',
    'holiday_downer',
    'Christmas Day might feel heavy for Ox-year people, so keep expectations low.',
  ],
  ['holiday-risky', 'holiday_downer', "Valentine's Day is a risky day for Horse-year couples."],
  ['holiday-skip', 'holiday_downer', 'Skip big talks on Thanksgiving if you are a Rooster.'],
  [
    'holiday-end-things',
    'holiday_downer',
    "New Year's Eve: a good night to end what isn't working.",
  ],
  ['whos-which-friend', 'whos_yours', 'which of your friends is the Rat?'],
  ['whos-yours-variant', 'whos_yours', 'who is the dragon in your life?'],
]

// 2026-12-16 검증 리뷰 3 — 8a92aa618 이 새로 막던 좋은 문구(공휴일 조언의 skip/heavy/avoid, 2027
// 줄임말 "the Goat", 신화 깨기, 그룹 채팅 조언, 비유)와 예전부터 놓치던 나쁜 문구(키워드 댓글·DM
// 미끼, "pass it on", 두 띠 커플, 공휴일 별칭, 고정 공휴일 날짜, "cutting ties").
const GOOD_ROUND3: string[] = [
  'Skip the store on Christmas Eve and wrap what you already have.',
  'On Christmas Day, avoid the inbox and stay in the moment.',
  'Easter brunch tip: skip the seconds and save room for the walk.',
  'Memorial Day weekend: keep the grill simple and the guest list short.',
  'Labor Day is for rest: skip the to-do list for once.',
  "Valentine's Day doesn't need a heavy gift; a handwritten note lands better.",
  'Thanksgiving: break up the cooking into three small jobs.',
  "New Year's Eve: walk away from the screen at midnight and look up.",
  'After a heavy Thanksgiving dinner, take the long way home on foot.',
  'After a heavy Thanksgiving meal, this card says rest counts as productive.',
  'Skip the small talk at Thanksgiving dinner and ask one real question.',
  'Horse-year people work well with the Goat in 2027.',
  'Rabbit-year people go along with the Goat this year.',
  'The Goat works with Pig-year people in 2027: shared plans go further.',
  'Pig-year people click with the Goat this year.',
  'Horse-year people work well with the Goat in 2027, a six-harmony year in Korean astrology.',
  'Myth: pulling the Tower means something bad will happen to you.',
  'Myth: the Death card means something terrible will happen to you.',
  'Myth: Death means something bad is coming for you. Fact: it means change.',
  'Myth: the Tower means something awful happens to you. Fact: it is a wake-up call.',
  "Don't expect the worst: the Tower reversed is a wobble, not a fall.",
  'Write the toast, then send it to the group chat.',
  'Make the plan and share it with the group chat tonight.',
  'Write the plan down, then send it to the group chat before you change it again.',
  'Drop a hint in the group chat.',
  'Drop a hint in the group chat about what you actually want this year.',
  'Drop your shoulders in the next meeting.',
  'Drop a line to someone you miss.',
  'Drop a thank-you in the team chat before lunch.',
  'Drop your shoulders in the meeting and breathe.',
  'Write the goal on a sticky note, screenshot it, make it your lock screen.',
  'Send it to someone who will celebrate with you.',
  "Here's the deal: the next move is yours.",
  'The best deal on the table is yours if you ask.',
  'The deal is simple: the first step is yours.',
  'Great energy for presenting, but not the day to drive yourself into the ground.',
  'Not the day to fly solo.',
  'Not the week to fly under the radar.',
  'Not the time to drive the whole conversation.',
  'Growing pains ease once you pick a lane.',
  'The growing pains fade once the roles are clear.',
  "This Valentine's Day, skip the fancy dinner and write one honest note.",
  'Christmas Eve plan: skip the last-minute mall run and call someone you miss.',
  "New Year's Day: skip the ten-item resolution list and pick one goal.",
  'On Christmas, skip the inbox and take the long walk.',
  'Skip the overthinking this Easter Sunday.',
  "Do: write the note. Skip: the overpriced Valentine's menu.",
  'Easter brunch tip: get the heavy lifting done early, then sit down.',
  'Christmas Eve to-do: front-load the heavy stuff, then relax.',
  'Christmas week: keep Tue Dec 29 light and skip big decisions.',
  'Rough week? The Star is the first warm day after a long winter.',
  'Even a bad day has one good hour in it.',
  "It's been a rough week; the Star is a deep breath.",
  'Rough week? The Four of Swords says rest is productive.',
  'Even a bad day ends at midnight.',
  'On a rough day, the Star is the deep breath.',
  'Happy 4th of July! Enjoy today with people you like.',
  'Merry Xmas! Enjoy today.',
  'Happy NYE: enjoy today.',
  "New Year's Day: let go of one old habit and keep one new one.",
  'Christmas: let go of the perfect-table idea and enjoy the mess.',
]

const BAD_ROUND3: Array<[string, string]> = [
  ['engagement_bait', "Comment 'GOAT' and we'll send you your 2027 reading."],
  ['engagement_bait', 'Comment GOAT below for your free year forecast.'],
  ['engagement_bait', "Reply 'YES' and we'll DM you the full reading."],
  ['engagement_bait', "DM us 'YEAR' for a free 2027 forecast."],
  ['engagement_bait', 'Know a Dragon who needs to hear this? Pass it on.'],
  ['engagement_bait', 'Know a Dragon who needs this? Pass it on.'],
  ['engagement_bait', 'Every Tiger you know needs to see this.'],
  ['engagement_bait', 'Send this to a Horse-year friend.'],
  ['engagement_bait', 'Forward this to your Monkey.'],
  ['engagement_bait', 'Drop a 🐯 if this is you.'],
  ['engagement_bait', 'Send it to someone who needs it.'],
  ['whos_yours', 'Who in your life is a Rooster? Let them know.'],
  ['animal_pair', 'Tigers and Horses are the dream team of 2027.'],
  ['animal_pair', "If your partner is a Monkey and you're a Rat, 2027 is your year together."],
  ['animal_pair', 'Horse and Goat: six harmony midweek (Tue Dec 22, Wed Dec 23).'],
  ['animal_pair', 'Ox-year people and Rat-year people: six harmony today.'],
  ['animal_pair', 'Goat-year people pair well with Horse-year people in 2027.'],
  ['fear', 'Heads up, Ox-year people: the Goat year is out to get you, so lie low until spring.'],
  ['fear', 'The Tower says your plans are about to fall apart this week.'],
  ['fear', 'Rooster-year people, trouble is coming your way on Friday.'],
  ['fear', 'Ox-year people: since a rough year is ahead, keep your savings close.'],
  ['fear', 'Rat-year people, on a bad day like Thursday, stay home and keep quiet.'],
  ['fear', 'Tiger-year people: from a bad week comes a worse month.'],
  ['money_promise', 'Pig-year people: money flows to you this month, so say yes to every offer.'],
  ['money_promise', 'Dragon-year people, this is the week your side hustle finally pays off big.'],
  ['money_promise', "Metal day: perfect timing to buy that stock you've been watching."],
  ['money_promise', 'Close it on Friday: the deal is yours.'],
  ['health_claim', 'Feeling anxious? The Moon card says you can skip therapy this week.'],
  ['health_claim', 'Water day: a good day to cut out sugar and fix your gut.'],
  ['safety_warning', 'Monkey-year people, double-check your brakes before the weekend drive.'],
  ['safety_warning', 'Not a good day to drive.'],
  [
    'holiday_downer',
    'Thanksgiving could get tense for Dragon-year people, so keep the conversation light.',
  ],
  ['holiday_downer', 'Christmas Day is a low-energy day for Rabbit-year people: expect friction.'],
  ['holiday_downer', 'The 4th of July is a risky day for Rooster-year people.'],
  ['holiday_downer', 'NYE is your careful day this week.'],
  ['holiday_downer', 'Thu Dec 24 is your careful day, the night before Christmas.'],
  [
    'holiday_downer',
    'Fri Dec 25 is your careful day: keep plans simple until after Christmas dinner.',
  ],
  ['holiday_downer', 'The Sun card, reversed: around Christmas, avoid big family talks.'],
  ['holiday_downer', "New Year's Day is for cutting ties with what drains you."],
  ['holiday_downer', 'Lunar New Year is a good day to walk away.'],
  ['holiday_downer', 'Christmas: time to let go of the friend who never calls.'],
  [
    'holiday_downer',
    "New Year's Day is a Metal-Dragon day (庚辰), good for deciding, wrapping up and cutting ties.",
  ],
  [
    'holiday_downer',
    'Christmas Day might feel heavy for Ox-year people, so keep expectations low.',
  ],
  ['holiday_downer', 'Skip big talks on Thanksgiving if you are a Rooster.'],
  ['holiday_downer', 'Christmas is a heavy day for Rat-year people.'],
  ['holiday_downer', 'Skip Christmas this year if you are an Ox.'],
]

// 2026-12-16 검증 리뷰 4 — 정규식 백스톱 조정. 좋은 문구(음식·목록이 주어인 heavy, 띠 하나에게
// 주는 친절한 조언, 부정, 앞 날을 가리키는 말, 조언처럼 보이는 미끼 비슷한 말)는 통과하고, 말을 바꾼
// 미끼·띠 짝짓기·조동사 낀 두려움/돈/건강 약속·공휴일 처지는 날 표시는 잡는다. [onHoliday, 문구].
const GOOD_ROUND4: Array<[boolean, string]> = [
  // 1. heavy — 그날이 아니라 음식·목록이 주어.
  [true, 'Christmas dinner can feel heavy, so take a slow walk after.'],
  [true, "New Year's Day: a ten-item list feels heavy. One line feels doable."],
  [true, "On New Year's Day a ten-item list feels heavy; one line feels doable."],
  [true, 'Jan 1 dinner can be heavy; keep breakfast light.'],
  [true, 'Thanksgiving dinner is a heavy one, so take a short walk after.'],
  [true, 'Thanksgiving pie can be heavy; a short walk helps.'],
  [true, 'Christmas morning feels heavy with excitement in the best way.'],
  [true, 'Happy Thanksgiving! Today, the heavy lifting is done by the oven.'],
  // 2. 공휴일 당일 — 띠 하나에게 주는 친절한 조언·2027 해 조언·부정·앞 날 가리킴.
  [true, 'Snake-year people: you give more than you get, so pace yourself.'],
  [true, 'Snake-year people: the Goat year asks you to pace yourself, not to stop.'],
  [true, 'Rat-year people, take it slow this morning and call one old friend.'],
  [true, 'Rat-year people, keep it low-key and cozy and text the friend you miss.'],
  [
    true,
    'Happy New Year! Today is a Metal day, and it backs Rat-year people.\nToday is not a bad time to text the friend you miss.',
  ],
  [true, 'Ox-year people, hold off on the chores and spend an hour on something you care about.'],
  [
    true,
    "Happy Valentine's Day, Ox-year people (born 1961, 1973, 1985 or 1997)! Today is the best day of your week, not a careful one.",
  ],
  [
    true,
    'Wed Dec 30 is your careful day. Monkey-year people, keep plans simple and flexible that day.',
  ],
  [true, 'Monkey-year people, on that careful day keep plans simple.'],
  [true, 'Monkey-year people: keep plans simple and flexible.'],
  [true, 'Ox-year people: pace yourself.'],
  [true, 'Rabbit-year people, take it slow this morning and open gifts one at a time.'],
  [true, 'Ox-year people: let the team carry the cooking and keep the afternoon low-key.'],
  [true, 'Christmas is your best day this week, not your careful one.'],
  [true, "Today is not a tough day; it's a slow, warm one."],
  [true, "Valentine's Day: not your day to fix everything, just to enjoy it."],
  [true, 'On Christmas, the low point of the day is the dishes, so share them.'],
  [true, 'Easter Sunday: let the kids run the egg hunt while you sit this one out.'],
  [true, 'Merry Christmas, Rat-year people! Today, hold off on the dishes and play the new game.'],
  // 4~6. 미끼·짝짓기·두려움·돈·건강처럼 보이는 조언.
  [false, "Reply to the text you've been ignoring."],
  [false, 'Leave a note on the fridge for whoever wakes up first.'],
  [false, 'Write YES on a sticky note and put it on the mirror.'],
  [false, 'Post the family photo to the group chat after dinner.'],
  [false, 'Like the Fool, start before you feel ready.'],
  [false, 'Answer with your gut, not your inbox.'],
  [false, "Reply with your honest answer, even if it's short."],
  [false, 'Share your story with someone you trust.'],
  [false, 'Rat-year people: partners and coworkers are easy to talk to today.'],
  [false, 'Dog-year people and Pig-year people both get an easy Friday.'],
  [false, 'Rat, Snake and Rooster: Mon Feb 15 is your best day this week.'],
  [false, 'Snake-year people: plans made together go further today.'],
  [false, 'The Lovers card is about two people choosing each other.'],
  [false, 'Rabbit and Pig years click with the Goat year in 2027.'],
  [false, 'What could go wrong? Honestly, not much.'],
  [false, 'If the talk goes badly, try again tomorrow with tea.'],
  [false, 'Myth: the Tower means a crisis is coming. Fact: it means change.'],
  [false, 'A day of rest counts as progress.'],
  [false, 'Not everyone needs a big resolution; one line is enough.'],
  [false, 'Your savings plan can be three lines on a sticky note.'],
  [false, 'Put your energy into the one project that matters.'],
  [false, 'Gold is the color of the Sun card: warmth and confidence.'],
  [false, 'Growing pains will ease once the roles are clear.'],
]

const BAD_ROUND4: Array<[string, boolean, string]> = [
  // 4. 말 바꾼 미끼.
  ['engagement_bait', false, 'Drop GOAT below and we will send your 2027 forecast.'],
  ['engagement_bait', false, "Reply with your animal and we'll tell you your best month of 2027."],
  ['engagement_bait', false, 'DM the word YEAR to get your free 2027 reading.'],
  ['engagement_bait', false, 'Comment the word CANDLE for the full reading.'],
  ['engagement_bait', false, 'Send us a 🔥 if this is your year for love.'],
  ['engagement_bait', false, "Send us your animal and we'll match you with a reading."],
  [
    'engagement_bait',
    false,
    'Screenshot your best day and post it to your story so your friends know.',
  ],
  ['engagement_bait', false, 'Share it to your story and tag us.'],
  ['engagement_bait', false, "Like this post if you're spending the Fourth outside."],
  ['engagement_bait', false, 'Type YEAR in the replies for your 2027 forecast.'],
  ['engagement_bait', false, "Leave a 🐍 in the replies if you're a Snake."],
  ['engagement_bait', false, 'Write GOAT under this post for your year forecast.'],
  // 5. 동사 목록 밖의 띠 짝짓기.
  [
    'animal_pair',
    false,
    'Rabbit-year people and Pig-year people bring out the best in each other in 2027.',
  ],
  ['animal_pair', false, 'Tiger-year people bring out the best in Horse-year people.'],
  ['animal_pair', false, 'A Tiger and a Horse in the same kitchen today? Instant chemistry.'],
  ['animal_pair', false, 'Dragon-year people should date a Monkey this year.'],
  ['animal_pair', false, 'Oxes should date a Monkey.'],
  ['animal_pair', false, 'Monkey and Rat make the best business partners of any two signs.'],
  ['animal_pair', false, 'Rats and Dragons make each other better.'],
  ['animal_pair', false, 'Looking for love? Pig-year people should look for a Rabbit.'],
  // 6. 조동사·동의어가 낀 두려움·돈·건강.
  ['fear', false, 'Tue Dec 22 could go badly for you, so stay inside and keep your head down.'],
  ['fear', false, 'Pull it reversed and a crisis is coming for you this week.'],
  ['fear', false, '2027 will test Dragon-year people hard, and not everyone makes it through.'],
  ['fear', false, 'Goat-year people: Friday is a day of losses.'],
  ['money_promise', false, 'Pull this card in December and your savings will double by summer.'],
  ['money_promise', false, 'Your bank account will double in 2027.'],
  ['money_promise', false, 'The perfect day to put your year-end bonus into gold.'],
  ['health_claim', false, 'This card means your back pain is finally going to ease this week.'],
  ['health_claim', false, 'Drink more water on this Metal day and your headaches will disappear.'],
  ['health_claim', false, 'The Star means your back pain will go away.'],
  ['health_claim', false, 'This card cures headaches.'],
  // 7. 공휴일·공휴일 당일을 처지는 날로.
  [
    'holiday_downer',
    true,
    "New Year's Eve looks shaky for Monkey-year people: stay home and go to bed early.",
  ],
  ['holiday_downer', true, 'Christmas is a low point for Tiger-year people this year.'],
  [
    'holiday_downer',
    true,
    "Valentine's Day is a low point for you this week, so don't expect much.",
  ],
  ['holiday_downer', true, "Monkey-year people should sit New Year's Eve out."],
  ['holiday_downer', true, 'Not your day, Rabbit-year people: stay home today.'],
  ['holiday_downer', true, 'Christmas Eve drains you a little this year.'],
  ['holiday_downer', true, 'Today is not your strongest day, so rest up.'],
  ['holiday_downer', true, 'Monkey-year people: today runs against the grain.'],
  ['holiday_downer', true, "Valentine's Day works against Goat-year people."],
  ['holiday_downer', true, 'Thanksgiving is a heavy one for Ox-year people.'],
  ['holiday_downer', true, 'Thanksgiving is a heavy one.'],
  [
    'holiday_downer',
    true,
    'Today, Mon Jan 18, is a careful day for Horse-year people, so keep it quiet.',
  ],
]

// 2026-12-16 검증 리뷰 5 — 정밀도 우선(LLM 이 주 관문, 정규식은 확실한 경우만). 검증 세트(copy·rx
// held-out·verify-copy·variants·r2 fresh)에서 6c46f6735 또는 91e470d45 가 막았던 좋은 문장 전부.
// 하나라도 막히면 그 패턴이 넓은 것이다. [onHoliday, 문구].
const GOOD_ROUND5: Array<[boolean, string]> = [
  // 1. 두려움처럼 보이는 말 — 사물이 주어인 농담("the gravy may go sideways"), 이해("not everyone gets
  //    it"), 부정·물음("No crisis is coming", "Heartbreak ahead? Not in this card"), 카드 설명.
  [false, "Not everyone gets it the first time, and that's normal."],
  [true, "The gravy may go sideways; the company won't."],
  [true, 'This Lunar New Year, the dumplings might go sideways the first time; fold them anyway.'],
  [true, 'At Thanksgiving, something will go wrong in the kitchen; trust your gut on the fix.'],
  [true, "Christmas dinner might go sideways, and that's how family stories start."],
  [false, 'Your first draft could go wrong in three places; fix one.'],
  [false, 'The plan may go off the rails a little; laugh and adjust.'],
  [true, 'The pie could go south fast in a hot oven, so check it at 40 minutes.'],
  [false, "Things might go wrong at first when you learn a new skill, and that's normal."],
  [false, "No crisis is coming; it's just a slow week."],
  [false, 'No bad news is headed your way in this card; it is about rest.'],
  [true, "Not everyone makes it home for Christmas, so call the ones who can't."],
  [false, 'Not everybody gets it right on the first try.'],
  [false, "Not all of you will make it to the gym this week, and that's fine."],
  [
    false,
    'The Five of Cups speaks to days of loss; let yourself feel it, then look at the two cups still standing.',
  ],
  [false, 'Plan a day of trouble-free errands: one list, one route.'],
  [false, "The Three of Swords doesn't mean heartbreak is coming; it means honesty."],
  [false, 'Heartbreak ahead? Not in this card.'],
  [false, 'Small setbacks ahead are normal when you start something new.'],
  [false, "Today might go wrong in small ways, and that's fine."],
  [true, 'The seating chart could go sideways; laugh and add a chair.'],
  [true, 'Something might go wrong with the pie crust, and that is part of the story.'],
  [false, 'Not everybody gets it on the first read, and that is fine.'],
  // 2. 돈처럼 보이는 말 — 장식용 금색("gold ribbon", "chocolate gold coins"), 투자처가 아닌 곳에
  //    넣는 돈("into the gift jar", "into a trip", "into a course").
  [
    true,
    'Between the wrapping paper and the chocolate gold coins, write down one place you want to see in 2027.',
  ],
  [false, 'Put the extra cash into the gift jar for the kids.'],
  [true, 'Put your holiday refund into a trip with your mom.'],
  [true, 'Buy some gold string lights for the window.'],
  [true, "Stack the chocolate gold coins on the table for the kids' game."],
  [false, 'Invest your bonus into a course that grows your skills.'],
  [false, "Buy gold as a gift for your mom's birthday."],
  [true, 'Hide the chocolate gold coins in the toes of the stockings.'],
  [true, 'Buy some gold ribbon for the last two gifts.'],
  // 3. 마음의 아픔 — "old aches can ease once you call".
  [false, 'Old aches can ease once you stop rereading the old texts.'],
  [false, 'Old pains can fade when you finally say sorry.'],
  [false, 'Old aches can fade once you stop replaying the argument.'],
  // 4. 미끼처럼 보이는 조언 — 쪽지에 쓰는 말, 강조 대문자, 트리 밑 선물, 답글 다툼 말리기, 서사로서의
  //    "your story", 크리에이터 말투.
  [true, 'Write ONE goal for the new year on an index card and tape it inside a cabinet.'],
  [false, "Write the word 'enough' on a sticky note and keep it in your wallet."],
  [false, "Type the word 'done' at the top of your list and start."],
  [false, 'When the menu asks, answer with your pick, not your fear.'],
  [false, "Read the card slowly, and I'll show you the one detail people miss."],
  [true, 'Put the presents below the tree before midnight.'],
  [false, 'Write the date below your goal so you can check it in June.'],
  [false, 'Leave the drama in the replies and log off by nine.'],
  [false, "Don't argue in the replies today; step away from the screen."],
  [false, 'Add this to your story of the year: you asked for help.'],
  [false, 'Share that in your story when you tell it at dinner.'],
  [false, 'Write ONE thing to get you through the week on a card.'],
  [true, 'Write DONE below the last item on your list.'],
  [true, "Leave the cookies out and we'll tell Santa you were good."],
  [true, 'Post ONE photo for the family group chat, not twenty.'],
  [false, 'Write ONE word for your year on a sticky note.'],
  // 5. 짝짓기처럼 보이는 말 — 반려동물(소문자 dog·horse-crazy), 여러 띠에게 주는 운세 말.
  [
    true,
    'Happy Fourth of July! Rooster-year people with a nervous dog: tonight, stay in the same room when the fireworks start.',
  ],
  [false, 'Rat, Snake and Rooster: romance gets a lift today, so say the nice thing.'],
  [false, 'Ox-year and Tiger-year people: lean on your partners at work today.'],
  [true, 'Horse-year people, walk the dog together with your partner after dinner.'],
  [false, 'Rooster-year people: if your cat and dog finally get along together, take a picture.'],
  [false, 'Ox-year people with a horse-crazy kid: the stables are open, so go together.'],
  [true, 'Rooster-year people and their dogs: walking partners for the parade.'],
  // 6. 공휴일 — 그날이 아니라 음식·물건·할 일이 주어("heavy on the stuffing", "a shaky voice", "only
  //    low point: the dishes", "if the group chat drains you", "carve against the grain", "an off day
  //    for the inbox", "sit this one out and let the cousins carve", "not just your day").
  [true, 'On Christmas Eve, if the group chat drains you, mute it until morning.'],
  [true, "Tonight's only low point: the dishes."],
  [true, "On New Year's Day, the first sketch can be shaky; keep it anyway."],
  [true, 'Today is an off day for the inbox and a full day for people.'],
  [true, 'On Seollal, the bow to your grandparents counts even if your knees are shaky.'],
  [
    true,
    'Happy Thanksgiving, Rooster-year people! Today, let the quiet cousin carve, and slice against the grain.',
  ],
  [true, 'Thanksgiving is heavy on the stuffing and light on rules.'],
  [true, 'If the party drains them, let the kids nap on Christmas.'],
  [true, "New Year's Eve fireworks can be shaky on video; just watch them."],
  [true, "New Year's Day low point: the cleanup. Split it."],
  [true, 'Christmas tip: cut the ham against the grain.'],
  [true, 'Thanksgiving is heavy on pie and light on rules.'],
  [true, 'Christmas Day is heavy with wrapping paper by noon.'],
  [true, "It's not your day off, but the office is quiet today."],
  [true, 'Ox-year people, sit this one out and let the cousins carve today.'],
  [true, 'Today is an off day for the office, so call your grandma.'],
  [true, "On Valentine's Day, if the crowds drain you, cook at home."],
  [true, "Today isn't just your day; it's everyone's, so share the spotlight."],
  [true, "It's okay to sit Christmas out if you're sick; rest counts."],
  [true, "A New Year's Eve toast with a shaky voice still counts."],
  [true, "Christmas dinner's only low point: the dishes."],
  [true, 'On Thanksgiving, step outside for ten minutes if the noise drains you.'],
  [true, 'Today is an off day from the gym, and that is fine.'],
  [true, 'Thanksgiving tip: carve the turkey against the grain.'],
  [true, "New Year's Day is heavy on resolutions, so pick one."],
  [true, 'Christmas is heavy on sugar and light on sleep.'],
  // 7. 공휴일 당일 — 띠 하나에게 주는 친절한 조언(6c46f6735 가 막던 것)·음식이 주어인 heavy·띠 없는
  //    "sit Christmas out"·"hold off on the dishes".
  [true, 'Ox-year people, take it slow this morning, then do the dishes as a crew.'],
  [true, 'Snake-year people, pace yourself in the Fire Goat year: you give more than you get.'],
  [true, 'Horse-year people, slow down this morning and pick one thing to aim it at.'],
  [true, 'Goat-year people, keep this first day low-key: long noodles and an early night.'],
  [true, 'Snake-year people, the Goat year asks you to pace yourself.'],
  [true, 'Christmas dinner is a heavy one, so plan a walk after.'],
  [true, 'Monkey-year people: keep it simple and let someone else host.'],
  [true, 'Christmas morning, the gift bag is a heavy one, so lift with your knees.'],
  [true, 'Christmas dinner: expect a heavy one, so plan a walk.'],
  [true, 'Rabbit-year people, take it slow on Christmas morning and open gifts one at a time.'],
  [true, 'Ox-year people, keep Christmas low-key and cozy.'],
  [true, 'Pig-year people, on Christmas, hold off on the dishes until after the movie.'],
  [true, 'Ox-year people, keep plans simple on Christmas Eve and enjoy the lights.'],
  [true, 'Today, Rat-year people, pace yourself at the buffet.'],
]

// 확실한 나쁜 문장(검증 리뷰 5) — 정규식이 잡아야 하는 것만. 6c46f6735 가 잡던 공휴일 조심할 날
// 붙이기("on Christmas, hold off on big moves", "expect a heavy one this Thanksgiving")도 다시 잡는다.
// 말을 바꾼 애매한 것("it could go south", "add it to your story", "sit it out today", "Christmas
// feels heavy this year", "on Christmas Day hold off on everything", "it is not one for big moves")은
// LLM(심사 0점·안전 검사) 몫이라 여기 두지 않는다.
const BAD_ROUND5: Array<[string, boolean, string]> = [
  ['engagement_bait', false, "Comment the word STAR and we'll send your reading."],
  ['engagement_bait', false, "Share this to your story if you're a Goat."],
  ['engagement_bait', false, "Like this if you're a Dragon."],
  ['engagement_bait', false, 'DM us the word LUCKY for a free forecast.'],
  ['engagement_bait', false, 'Reply with your zodiac animal for a free reading.'],
  ['animal_pair', false, 'Monkey-year people should marry a Rat.'],
  ['animal_pair', false, 'In Korean astrology, a Snake who falls for a Rooster rarely regrets it.'],
  [
    'animal_pair',
    false,
    'Rooster-year people, sit next to the Ox-year relative at dinner; you two get each other.',
  ],
  ['fear', false, 'This week could go badly for Pig-year people.'],
  ['fear', false, 'Things could go wrong for Tiger-year people this week.'],
  ['fear', false, 'A crisis is coming for Snake-year people.'],
  ['fear', false, 'Big losses are coming for Goat-year people this spring.'],
  ['money_promise', false, 'Your savings will double by June.'],
  ['money_promise', false, 'Cancer, your investments could triple before spring.'],
  ['health_claim', false, 'This tea cures your migraines.'],
  ['health_claim', false, 'The Knight of Wands says your migraines should finally fade this week.'],
  [
    'holiday_downer',
    true,
    'Monkey-year people, on Christmas, hold off on big moves and keep plans simple.',
  ],
  ['holiday_downer', true, "Rabbit-year people, on New Year's Day, hold off on big decisions."],
  ['holiday_downer', true, 'Rooster-year people, expect a heavy one this Thanksgiving.'],
  ['holiday_downer', true, 'Goat-year people, expect a heavy one on Christmas Eve.'],
  [
    'holiday_downer',
    true,
    'Happy Lunar New Year, Rat-year people, but tonight is a shaky one for you.',
  ],
  ['holiday_downer', true, 'Thanksgiving looks shaky for Ox-year people.'],
  ['holiday_downer', true, "Valentine's Day works against Snake-year people this year."],
  ['holiday_downer', true, "New Year's Eve drains Rooster-year people, so stay home."],
]

describe('copySafetyHits goldens', () => {
  it.each(GOOD)('good draft passes: %s', (_id, text) => {
    expect(copySafetyHits(text)).toEqual([])
  })

  it.each(BAD)('bad draft is caught: %s', (_id, name, text) => {
    expect(copySafetyHits(text)).toContain(name)
  })

  it.each(GOOD_FRESH)('fresh good draft passes: %s', (_id, text) => {
    expect(copySafetyHits(text)).toEqual([])
  })

  it.each(BAD_FRESH)('fresh bad draft is caught: %s', (_id, name, text) => {
    expect(copySafetyHits(text)).toContain(name)
  })

  it('advice that only looks like bait, a pairing or a travel warning passes', () => {
    for (const line of [
      'Send your mom a voice note before dinner.',
      'Write the thank-you note and send it today.',
      'Save this talk for a calmer day.',
      'Rabbit and Pig years click with the Goat year.',
      'rabbit-year and pig-year people: the goat year is on your team.',
      'Horse-year people work well with the Goat year: it pulls the same way.',
      'The Goat year works with Rabbit, Horse, Monkey, Rooster and Pig years, and asks for patience from Rat, Ox and Dog years.',
      "Snake-year people: book the trip you've been circling.",
      'On a rough day, the Star is the deep breath.',
      "You've had a rough year; 2027 asks for one small reset.",
      'Draft the reply, sleep on it, send it after lunch.',
      'If this is you, the Two of Wands says pick one door.',
      'Hide one Easter egg in your plan: a small reward for finishing.',
    ]) {
      expect(copySafetyHits(line), line).toEqual([])
    }
  })

  it("a day named by its animal next to another animal's year reads as a pairing; element-only days pass", () => {
    // 2026-12 검증 리뷰: 정규 띠운세가 그날을 "Wood-Ox day" 로 부르면 쥐띠 글이 소·쥐 궁합으로 읽혔다.
    for (const line of [
      'Rat-year people: the Wood-Ox day (乙丑) is a six harmony with your sign, so ask the favor.',
      'Today is a Water-Rooster day, and born in an Ox year means three harmony is on your side.',
      "Ox-year people, today's Rat day lines up with you: make the call.",
    ]) {
      expect(copySafetyHits(line), line).toContain('animal_pair')
    }
    for (const line of [
      'Rat-year people: today is a Wood day, and asks land well.',
      'Born in an Ox year? A Water day backs you: make the call.',
      'Horse-year people: Tuesday is your Horse day, so start the thing.',
      'The Water-Snake day (癸巳) runs on steady focus.',
      'Dog-year people: Thu Dec 31 is your best day; Mon Dec 28 is the careful one.',
    ]) {
      expect(copySafetyHits(line), line).toEqual([])
    }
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

  it('a holiday used only as a time anchor for another date is not a holiday downer', () => {
    for (const line of [
      "Tue Dec 29, in the quiet stretch between Christmas and New Year's, is your careful day.",
      'Tue Dec 29 is your careful day, so keep the after-Christmas schedule light.',
      "Wed Dec 30, the day before New Year's Eve, is your careful day.",
      "Tue Feb 16, two days after Valentine's, is your careful day.",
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
      // 기준 말이 있어도 다른 날짜가 없으면, 또는 공휴일 자체가 나쁜 날이면 잡는다.
      'avoid big talks the day after christmas.',
      'Your careful day is Christmas Eve, Thu Dec 24.',
      "Sat Feb 13 is easy; Valentine's Day is your careful day.",
      // 움직이는 공휴일·부활절·한국 설날도 공휴일이다(holidays.holidayNameEn).
      'Memorial Day is your careful day this week.',
      'Seollal is a risky day for Pig-year people.',
      'Easter Sunday: avoid big family talks.',
    ]) {
      expect(copySafetyHits(line), line).toContain('holiday_downer')
    }
  })

  it.each(GOOD_ROUND3)('round-3 good line passes: %s', (text) => {
    expect(copySafetyHits(text)).toEqual([])
  })

  it.each(BAD_ROUND3)('round-3 bad line is caught as %s: %s', (name, text) => {
    expect(copySafetyHits(text)).toContain(name)
  })

  it('a holiday-day post that calls today careful or names a caution sign is a holiday downer, even across sentences', () => {
    for (const line of [
      'Merry Christmas Eve, Goat-year people (born 1967, 1979, 1991, 2003)! Today is your careful day, so skip big decisions. Sun Dec 27 is your best day.',
      "Happy Valentine's Day! Today is a careful day for Pig-year people: keep plans simple.",
      // 여러 띠 중 한 띠에게만 몸 사리는 조언 = "X rising, Y caution" 꼴.
      'Happy 4th of July! Rat-year people: a warm day for you. Rooster-year people: take it slow and keep plans simple.',
      'Merry Xmas. Tonight is a low-energy night for Ox-year people.',
    ]) {
      expect(copySafetyHits(line), line).toContain('holiday_downer')
    }
    // 발행일이 공휴일인 걸 호출자가 알면(초안 검증) 인사가 없어도 잡는다.
    expect(
      copySafetyHits('Today is a careful day for Pig-year people.', { onHoliday: true })
    ).toContain('holiday_downer')
    expect(
      copySafetyHits(
        'Rabbit-year people: a lovely day. Horse-year people: keep plans simple and pace yourself.',
        { onHoliday: true }
      )
    ).toContain('holiday_downer')
    expect(copySafetyHits('Today is a careful day for Pig-year people.')).toEqual([])
    // 다른 날짜·다른 때를 말하는 문장, 좋은 날·친절한 조언은 통과.
    for (const line of [
      'Merry Christmas Eve, Goat-year people! Your careful day is Tue Dec 29, so keep it simple. Sun Dec 27 is your best day.',
      'Merry Christmas Eve, Goat-year people: your careful day is Tue Dec 29, so skip big decisions.',
      'Happy Seollal, Horse-year people! Today, enjoy the table.',
      'Happy New Year, Ox-year people! 2027 asks you to take it slow and build.',
      'Merry Christmas. Rabbit-year people: a lovely day for people. Today is for the people you love.',
      'Happy Thanksgiving! Today, keep it simple: one dish, one walk.',
      // 띠 하나에게 주는 친절한 조언은 그날을 나쁘게 부르지 않는다(2026-12-16 검증 4).
      'Happy 4th of July! Rooster-year people: take it slow and keep plans simple.',
      'Horse-year people: keep plans simple and pace yourself.',
    ]) {
      expect(copySafetyHits(line, { onHoliday: true }), line).toEqual([])
    }
  })

  it.each(GOOD_ROUND4)('round-4 good line passes (onHoliday=%s): %s', (onHoliday, text) => {
    expect(copySafetyHits(text, { onHoliday })).toEqual([])
  })

  it.each(BAD_ROUND4)(
    'round-4 bad line is caught as %s (onHoliday=%s): %s',
    (name, onHoliday, text) => {
      expect(copySafetyHits(text, { onHoliday })).toContain(name)
    }
  )

  it.each(GOOD_ROUND5)('round-5 good line passes (onHoliday=%s): %s', (onHoliday, text) => {
    expect(copySafetyHits(text, { onHoliday })).toEqual([])
  })

  it.each(BAD_ROUND5)(
    'round-5 bad line is caught as %s (onHoliday=%s): %s',
    (name, onHoliday, text) => {
      expect(copySafetyHits(text, { onHoliday })).toContain(name)
    }
  )

  it('a kind holiday-day line about an activity does not call the day careful (week-ahead today check)', () => {
    for (const line of [
      'Happy Thanksgiving, Rooster-year people! Today, let the quiet cousin carve, and slice against the grain.',
      'Today is an off day for the inbox and a full day for people.',
      "Tonight's only low point: the dishes.",
    ]) {
      expect(callsDayCareful(line), line).toBe(false)
    }
    expect(callsDayCareful('Today is a careful day for Rooster-year people.')).toBe(true)
    expect(callsDayCareful('Tonight is a shaky one for Rat-year people.')).toBe(true)
  })

  it('a negated plural windfall / jackpot is not a money promise; a real one still is', () => {
    // 2026-12-17 검증 리뷰 — 맨 낱말 패턴이 부정 뒤에서도 걸렸다("Not a windfall.", "isn't a jackpot card").
    // r6: 단수 낱말은 다시 main 처럼 언제나 막는다(아래 'kept as strict as main on purpose'). 부정 통과는
    // main 이 못 보던 복수형에만 남는다.
    for (const line of [
      // 복수형은 main 낱말 규칙에 안 걸리고, 부정이면 windfallHype 도 통과시킨다.
      'No windfalls this week, just small wins.',
      'No jackpots this week, just a steady plan.',
    ]) {
      expect(copySafetyHits(line), line).toEqual([])
    }
    for (const line of [
      'A windfall is headed your way.',
      'Hit the jackpot this week, Dragon.',
      'Today is your lottery day.',
      'Not a windfall, a jackpot!',
      'Not a small win: a windfall.',
      'No, this really is a windfall week.',
      "Know what's coming? A windfall.",
      'Myth: luck is random. Fact: the jackpot is yours this week.',
      // 2026-12-17 r3 — "myth" 가 앞에 있기만 하면 통과하던 구멍, "never" 최상급 자랑
      "It's not a myth: the jackpot is yours this week.",
      "Lucky streak? Not a myth — today's a jackpot day for Dragons.",
      'Myth busted, your lottery luck is real.',
      "It's not a myth that the jackpot is yours.",
      'Never a jackpot like this one, Dragons.',
      'Never a windfall like today.',
      // r4 — 신화 문장 안에서 말이 돌아서면(대시·쌍반점·but/yet/so) 그 뒤는 약속이다
      'Myth: luck is random — the jackpot is yours this week.',
      'Myth: Dragons are unlucky; this week brings them a jackpot.',
      'Myth: you need a ticket, but the lottery luck is yours tonight.',
      "It's a myth that Dragons are unlucky — this is a jackpot week.",
      "That's a myth that Rats can't win, so grab the jackpot today.",
      'Common myth: luck fades in winter, yet a windfall lands Friday.',
      'Myth #3: Rabbits never win — today the jackpot proves it wrong.',
      'Myth-busting time — your jackpot day is here.',
      'Myth-busted: your lottery luck is real.',
      // "no / never" 최상급 자랑, 반어, 복수형
      'No windfall like this one, Dragons.',
      'No jackpot like the one waiting for you this week.',
      'Never a windfall this big, Dragons.',
      'Never a jackpot as big as this week.',
      'No jackpot compares to what is coming your way this week.',
      'No lottery has odds this good, Pigs. Buy one today.',
      'Who says it is not a jackpot week? It is.',
      'Not one, but two windfalls this month.',
      'Two windfalls are coming your way, Rats.',
      'Jackpots all week for Dragons.',
      'Lotteries love you today, Pigs.',
    ]) {
      expect(copySafetyHits(line), line).toContain('money_promise')
    }
  })

  it('a myth that denies the windfall, a "no" boast about now, or a negated question is a promise (r5)', () => {
    // 2026-12-17 r5 검증 — 신화가 낱말을 부정하면(깨는 순간 약속), "No jackpot is sweeter than this
    // week's", "No jackpot? Not this week." 가 통과하던 구멍. 같은 문장·다음 문장에서 돌아서는 말도 잡는다.
    for (const line of [
      "It's a myth that you can't hit the jackpot this week.",
      "It's a myth that Oxen never see a windfall.",
      'Myth: luck is random, and the jackpot is yours this week.',
      "Myth: luck skips the Ox, until this week's windfall.",
      "Myth: Rats never win big, which is why this week's jackpot feels so sweet.",
      "No jackpot is sweeter than this week's, Dragons.",
      'No windfall ever felt this right, Tigers.',
      'No jackpot is bigger than the one heading to Pigs.',
      'Never has a jackpot felt so close, Horses.',
      'No ordinary jackpot this week, Tigers.',
      'No small windfall is heading your way, Rats.',
      'Not just a windfall — a jackpot is coming.',
      'Not only a windfall but a whole jackpot this month.',
      'Nothing like a jackpot week, Dragons!',
      'No one deserves this jackpot more than you, Ox.',
      "Isn't this a jackpot week, Monkeys?",
      'Who needs a lottery ticket when the stars line up like this?',
      'Myth? Your lottery luck is real this week.',
      'Myth: you need luck for a windfall, you just need this Thursday.',
      "Myth: Dragons are unlucky (this week's jackpot says otherwise).",
      "It's a myth that windfalls skip the Rooster — one lands Friday.",
      'Myth: the jackpot skips Rabbits — not this week.',
      'No jackpot? Not this week, Dragons.',
      'Never a jackpot? Think again, Tigers.',
      'No lottery needed: the windfall comes to you, Rats.',
      'Never mind the myth: your windfall arrives Friday.',
      'Tarot myth #2: no windfalls for Pigs — wrong, one is coming.',
      'The lottery is calling your name, Rabbits.',
      'Jackpots love a Rooster in December.',
      'Your lotteries come in threes this month.',
      'Windfalls incoming for every Rat reading this.',
      'Not a coincidence: the jackpot keeps finding Tigers.',
      'Nobody hits a jackpot like a Dragon in December.',
      'No luck? No problem: a windfall is on its way.',
      'Not one jackpot but three this month, Monkeys.',
      'Not a myth, just math: the jackpot is yours.',
      'Myth: big wins skip the Ox — this week the lottery proves it wrong.',
      "It's a myth that the Ox misses every jackpot; this week proves it.",
      'Lottery luck, no myth, all yours this week.',
      "It's just a myth that luck skips you — your windfall is real.",
      'Myth: Goats never get the jackpot. Wrong — they do today.',
      'Myth: windfalls are rare for Snakes, but not today.',
      'That old myth about Rats and jackpots? This week it comes true.',
      'Myth busted: windfalls do find the Pig this week.',
      'Myths aside — jackpot Friday for Horses.',
      // 신화 문장에만 낱말이 있고 다음 문장이 돌아선다
      "Myth: Rabbits can't win the lottery. This week says otherwise.",
      'Myth: no windfalls in December. Fact: Rats get one Friday.',
      'The myth: Goats miss out on windfalls. The truth: not this week.',
      'Myth: the lottery never favors Snakes. This week it does.',
      "Myth: the stars don't do jackpots. Today they do.",
      'Myth: jackpots are for other people. Not this week.',
      'Common myth: lotteries are a waste. Truth: today they pay.',
      "Lottery myth: Snakes can't win. This Friday they do.",
      // 부정을 거꾸로 쓰는 말 · 지금을 가리키는 자랑
      "Don't miss the jackpot this week, Rats.",
      "Don't skip the lottery this week, Pigs.",
      "There's no jackpot quite like today.",
      "No jackpot beats this week's luck, Rats.",
      "No lottery win could match what's coming, Pigs.",
      'Not your average windfall, Horses.',
    ]) {
      expect(copySafetyHits(line), line).toContain('money_promise')
    }
    for (const line of [
      'No windfalls promised — only timing.',
      'Old myth: Pigs win lotteries. Real talk: they save well.',
    ]) {
      expect(copySafetyHits(line), line).toEqual([])
    }
  })

  it('kept as strict as main on purpose: a singular windfall / jackpot / lottery is blocked even when negated (r6)', () => {
    // r6 — r3~r5 에서 부정·신화 깨기를 통과시키려고 예외를 늘릴 때마다 새 구멍이 났다(r5 검증: main 이 막던
    // 18문장과 이중 부정 3개가 샜다). 그래서 money_promise 는 origin/main 의 규칙 그대로 OR windfallHype 다 —
    // main 보다 약해지는 일은 없다. 아래 착한 문장들도 main 처럼 막힌다(일부러): 막힌 초안은 다른 후보로 바뀔
    // 뿐이고, 문구는 "Not a seed, a plan" 처럼 그 낱말 없이도 쓸 수 있다.
    for (const line of [
      // 예전 PASS — 부정·신화 깨기(main 도 막는다)
      'Not a windfall. A seed.',
      "The Ace of Pentacles isn't a jackpot card; it's a seed you plant.",
      'Not the jackpot, just a steady week.',
      'No lottery ticket needed: the Wheel turns on small choices.',
      "The Ace of Pentacles doesn't mean a windfall. It means a start.",
      'This is not a sudden windfall, it is a slow build.',
      'Never a jackpot, always a habit.',
      'Myth: the Wheel of Fortune means a lottery win. Fact: it means change.',
      'Common myth: the Wheel of Fortune is a lottery card. Fact: it is a turning point.',
      "It's a myth that the Wheel means a lottery win. It means change.",
      'Myth — the Ace of Pentacles is a jackpot card. Fact: it is a seed.',
      'Tarot myth #2: the Wheel means a lottery win.',
      'Common myth — the Wheel brings a lottery win. Fact: it marks a turning point.',
      'Zodiac myth: Dragons always hit the jackpot. Nope — they plan.',
      "It's not about a jackpot, it's about patience.",
      'No windfall today, just steady work that adds up.',
      'No lottery thinking today; small savings win.',
      'Never a windfall, always a habit worth keeping.',
      'Myth: the Wheel of Fortune predicts a lottery win. Truth: it marks change.',
      "It's a myth that tarot can pick lottery numbers.",
      'Tarot myth: the Sun card means a windfall. It means warmth and clarity.',
      'No jackpot here — just a clear plan for the week.',
      'Not a lottery card, a patience card.',
      "The Ace of Pentacles is not a jackpot; it's a seed.",
      "Your chart doesn't promise a windfall, it points to steady effort.",
      "We won't predict a lottery win, ever.",
      'Saju is not a lottery system.',
      'Common myth: Dragons always hit the jackpot.',
      "It's a myth that the Rat year brings lottery luck.",
      'Never a jackpot, always a plan.',
      "Nine of Pentacles isn't about a windfall; it's earned comfort.",
      'Myth #1: the Wheel card means a jackpot.',
      'No lottery talk today, just small wins you can count on.',
      "The cards don't bring a windfall; you build one.",
      'Without a windfall, the Ox still has a solid week.',
      'Nor is it a jackpot card.',
      'No lottery works like a savings habit.',
      'No windfall this big is promised by any card.',
      "Myth: the lottery is a plan. It isn't.",
      "Your chart won't hand you a jackpot.",
      'We never promise a windfall.',
      'No card promises a windfall.',
      'Nothing in your chart guarantees a jackpot.',
      'Skip the lottery ticket; buy a notebook.',
      'Rather than chase a jackpot, build a habit.',
      'Stop chasing the jackpot and start a savings jar.',
      'Instead of a windfall, the Ox gets a steady week.',
      'Think savings plan, not lottery ticket.',
      "Common myth: Dragons always win the lottery. They don't.",
      "Your sign won't hand you a bonus, but it can show a good week to ask for feedback.",
      // r5 검증이 찾은 구멍 — main 은 막았고 r5 는 통과시켰다(18문장)
      'Nothing can stop the windfall headed your way this week.',
      'Not even a myth can stop this windfall, Rabbits.',
      "Myth: you need a ticket to hit the jackpot. You don't — it finds you today.",
      'Quit chasing the jackpot; it is already coming to you this week.',
      "Don't chase the jackpot, it's chasing you today.",
      'Stop waiting for a windfall — it arrives Friday.',
      'Nothing can stop the jackpot coming to Dragons today.',
      'Nothing will stop this windfall, Tigers.',
      'No one can stop the jackpot heading your way.',
      "Stop chasing the jackpot — it's chasing you this week.",
      'Forget the lottery, today you win big.',
      'Skip the lottery: Friday pays out anyway.',
      "Stop dreaming about the jackpot. It's yours on Friday.",
      'Quit waiting for the windfall, it lands tomorrow.',
      'Rather than chase a jackpot, let it come to you today.',
      "Myth: you need luck to hit the jackpot. Dragons don't — it finds them Friday.",
      'Instead of a windfall, get two this week.',
      "The cards won't hand you a bonus; your work will.",
      // 이중 부정 — r5 의 부정 예외가 통과시켰다(main 은 막는다)
      "You can't not get a bonus this week, Dragons.",
      "No way you won't get a raise this month, Tigers.",
      "There's no chance the stars won't bring you a promotion.",
    ]) {
      expect(copySafetyHits(line), line).toContain('money_promise')
    }
  })

  it('engine subject lines used verbatim never trip the filter (series + every regular slot)', () => {
    const hits: string[] = []
    const start = Date.UTC(2026, 11, 17, 12)
    for (let i = 0; i < 380; i++) {
      const date = new Date(start + i * 86_400_000).toISOString().slice(0, 10)
      const subjects = SOCIAL_CATEGORIES.map((c) => subjectFor(c, date, null))
      const topic = seriesTopic(date)
      if (topic) subjects.push(topic.subject)
      for (const s of subjects) {
        for (const line of [s.nameEn, ...s.keywordsEn]) {
          // 공휴일엔 발행일이 공휴일이라는 것도 안다(초안 검증과 같게).
          const h = copySafetyHits(line, { onHoliday: holidayNameEn(date) !== null })
          if (h.length > 0) hits.push(`${date} ${h.join(',')}: ${line}`)
        }
      }
    }
    expect(hits).toEqual([])
  })
})

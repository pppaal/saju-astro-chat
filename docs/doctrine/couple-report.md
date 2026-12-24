---
title: Couple report rules
tags: [doctrine, compatibility]
status: living
---

# Couple report: what is old and what is ours

The free report at `/compatibility/free` is written by `src/lib/compatibility/coupleReport` from two
births and fixed sentence tables. No AI writes in it: the same two people always get the same text.

A reader must see at once why a line is true, and must be able to tell tradition from our own
invention.

- The line under a scene starts with "Why:" and stays in everyday words: the planet with what it
  stands for, its sign, the element, the animal of the day. At most 27 words, never an angle or a
  Korean term.
- Behind a tap ("How we know") stands only what adds something: the list behind a number, what the
  hour of an animal is. Nothing to add, nothing to tap.
- What is old and what is ours is said once, under "Where this comes from": the signs, the animals
  and what they stand for are old, the little scenes and the hours are ours (`OUR_RULES` in
  `text/fixed.ts`). Not under every sentence.

A reason names the thing it counts. Not "one element helps each of you", but "Kayla's chart needs
water, and Jordan has three letters of it". Not "in a stubborn sign", but "Mars is in Taurus, which
likes things slow and cozy". A reason also has to explain the line above it: when Mars makes a pair
patient, the scene shows patience.

Each sign has one description, whatever it is used for (`SIGN_GLOSS` in `text/why.ts`), and each kind
of sign one per planet (`KIND_RULE` in `text/easy.ts`). The first time a report names a sign for a
person it says the whole description, the second time a short one ("in Virgo again, the careful one",
`write/signs.ts`).

This table is where the line between old and ours is drawn. Change a rule here and in the code
together.

## Rules

| Part                                       | Old rule it stands on                                                                                                                                                          | What we made of it (our own rule)                                                                                                                                                                                                                                    | Code                                                       |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Name of the pair                           | Ten day stems, ten pictures (甲 tall tree, 乙 flower, 丙 sun, ...)                                                                                                             | -                                                                                                                                                                                                                                                                    | `facts/letters.ts`                                         |
| Who decides                                | How two stems stand: five matches (合), four pushes (冲), feeding (生), holding (克)                                                                                           | -                                                                                                                                                                                                                                                                    | `facts/letterTies.ts`                                      |
| Rare facts, the headline                   | Planets at 0, 60 or 120 degrees; stems and animals that match; helper animals (貴人)                                                                                           | Close means one degree or less. Only kind facts open a report                                                                                                                                                                                                        | `facts/rare.ts`, `facts/sky.ts`                            |
| Easy and takes work                        | Fire and air get along, earth and water too, the other mixes don't, opposite signs are called easy by one rule and hard by another, so we say neither; how two birth days meet | Which of Mercury, Venus and Mars is easiest and which hardest. Friends and family: never Venus. Without a clear planet, the two days and who goes first                                                                                                              | `facts/easy.ts`, `write/easy.ts`                           |
| What wins each one over, one text for each | Venus stands for affection; one half of the birth day is the seat of the partner                                                                                               | The scenes. Only for dating and married. The other one's page has the text to send                                                                                                                                                                                   | `text/pull.ts`, `text/notes.ts`, `write/pull.ts`           |
| Your phones                                | Mercury stands for messages                                                                                                                                                    | -                                                                                                                                                                                                                                                                    | `text/phones.ts`                                           |
| Best hours                                 | Each animal owns two hours of the day                                                                                                                                          | We read them by the animal of the birth day, not of the birth year. The hour for a talk is the middle, the short way round the clock; when that is at night, the nearest hour of a normal day                                                                        | `write/hours.ts`                                           |
| Money                                      | 正財 is steady money, 偏財 comes in a rush                                                                                                                                     | The habits. "Only" is said when the letters hidden inside the animals agree, too                                                                                                                                                                                     | `facts/habits.ts`                                          |
| Who goes first                             | -                                                                                                                                                                              | Mars in a fire or air sign, and a big picture (tree, sun, mountain, steel, river)                                                                                                                                                                                    | `facts/habits.ts`                                          |
| Family                                     | The birth year is the seat of the family, animals have partners                                                                                                                | -                                                                                                                                                                                                                                                                    | `write/week.ts`                                            |
| How they argue, what helps                 | Mars stands for temper                                                                                                                                                         | What sets it off, what is said and heard, and the sentence that ends it. The last one goes by the listener's Mars                                                                                                                                                    | `text/argue.ts`                                            |
| What each one gives                        | Kind angles, a missing element, the half of the birth day for the closest person                                                                                               | Three degrees or less, and the rarest one wins                                                                                                                                                                                                                       | `facts/gives.ts`                                           |
| One text each, for friends and family      | Venus stands for affection                                                                                                                                                     | The texts. No word of romance                                                                                                                                                                                                                                        | `text/notes.ts`                                            |
| The dates                                  | What a day does to a birth day: same or opposite animal, partners, animals that quarrel, teams of three, helper animals, feeding and holding                                   | The marks are those of `/calendar`, whichever gender a chart is read with. One list, each date with the mark for both and its own reason. A reason never points the other way than the mark of the person it names. The next holiday inside the eight weeks is in it | `dates/pickDays.ts`, `write/dayReasons.ts`, `text/days.ts` |
| Easiest and hardest month                  | -                                                                                                                                                                              | The easiest and the hardest month of the whole year, never "the next one". What the two letters of a month help and press, added up for both                                                                                                                         | `dates/luck.ts`, `dates/pickMonths.ts`                     |

## In short: the pull, the easy part, the work

Three lines right under the headline say what the two are as a couple (`inShort`, `write/easy.ts`,
`write/pull.ts`). The pull compares what one likes (Venus) with how the other one flirts (Mars),
both ways round: from both sides, from one side, or slowly. It is there only for dating and married,
never for friends, family, a crush or anybody under 18, and it is left out when a birth time is
missing that decides it. "Slowly" is never told as something missing.

## Words a reader does not know

"Saju" is said together with what it is, once, where it comes first on the first screen
(`write/explain.ts`), and never on the picture people post. A planet is called by its name together
with what it stands for, "Mars, the planet of temper"; from the second time on the name is enough.
Old Korean terms stay out: they answer no question. A month has its year.

Every line is one scene that people know from home. No energy, no flow, no stars that act like
people; in Korean no 결, 기운, 흐름, and no 하늘은 or 별은 that does something.

## One person, one sentence

A line about one person is picked by that person's own birth day (`turnOfPerson` in `labels.ts`), a
line about both by the two days together (`turnOf`). So somebody reads the same about herself in each
of her reports, and two friends who compare rarely read the same. Friends of one age share many
signs, so a table by sign needs at least three wordings, better five. Where the birth day already
chose the table (the partner's place, the hours), the turn counts among the birth days that share it
(`turnAmong`), or some wordings would never be seen.

Never write "you" or "yours" for one of the two: both read the same page. Never invent a relative, a
job or a thing somebody owns.

A line takes a side. "Some days Chris goes first, other days Dana" fits everybody, so nobody can
tick it: say one scene that can be wrong, or leave the line out. A joke appears in one place only:
when the summary has it, the argument starts with something else.

A part that cannot be worked out says so where it would stand, and names what is missing ("Chris was
born on a day when Venus changed signs. Add the birth time ..."), not only in the last fold.

## The reasons of the dates

- Each date says what the day's animal or element does to a birthday (`write/dayReasons.ts`). "Our
  calendar marks it good" is no reason. So the list takes days that have one first, and a holiday
  without one stays out when two other dates are there. The bare mark is the last resort, and a test
  keeps those dates few.
- "Good for Ana, fine for Ben" is explained by what the day does for Ana.
- Two days in one line have a reason that is true of both ("Friday and Saturday are both Metal
  days"), and their plan fits both.
- A good day may stand inside the hardest month. Then the line about the month names that day.
- Two animals "don't get along" when they are a pair of 刑 or 怨嗔 (the same tables our calendar counts
  against a day). It is never said when the other one of the two has the animal of that day: then it
  would read as a word about the pair.
- "Nothing in it helps" or "nothing in it goes against" is said only when that was checked against
  the day animal, the year animal, the teams of three, the helper animals and the element.
- A month's animal is called a partner or on the team only when it is, for the person it names.
- New Year's Eve and the other holidays have several plans each (`SPECIAL_DAYS` in `text/dates.ts`),
  picked by the two birthdays, because every report of the season has that date.
- An advice about a month stays inside that month.

## What a report may never do

- Promise, threaten, rank the two people, or tell anybody to stay or to leave.
- Speak of health, death, children, sex or looks, or guarantee money.
- Say it "only had two birthdays": somebody may have typed times and cities. What is always true is
  that it never met the two.
- Guess. Without a birth time a planet that changes signs that day is left out, and so are the
  letter of the hour, the row about money and the most helpful element. The fold names what is
  missing.
- Let a line about attraction reach friends, family or anybody under 18: no "what wins each one
  over", no Venus in "easy and takes work", no Valentine's Day words.
- Speak to a married couple as if they were dating. They live together.
- Use romance for friends, family or anybody under 18. With somebody under 18 there is no link and
  nothing is stored. An adult who picks "dating", "married" or "a crush" about somebody under 18
  gets no report. An adult and somebody under 18 get no line about the hours after midnight and none
  about the half of the birth day for the closest person.
- For a crush: read "ok" or silence as a yes, name an hour outside 9 am to 9 pm, or put the other
  name into anything that is sent.
- Show two parts that disagree. `write/acts.ts` keeps whoever is ahead in one place ahead in all.

## Numbers

A number belongs to one fact, never to the couple. It is printed from 1 in 40 on, and only when it
was counted (`odds.ts`) or follows from the calendar of sixty days. `odds.real.node.test.ts` counts
again.

## The page: one answer, then the rest

The page has to feel short. Open stands what answers a question at once: the headline, the three
lines "in short", what wins each of them over, a normal week, the argument, the next three dates.
Behind a tap wait when to talk, how to tell that something is wrong, what each one gives, the later
dates, the picture of the headline and where all this comes from. A new part goes behind a tap
unless it takes the place of an open one.

## The picture of the argument

It shows what one says and what the other one hears, right under that part, because that is where
people laugh and send something (`couplePicture/argument.ts`).

- Never a name, a birthday or a digit on it. There is no switch for that.
- Of the two pairs of sentences the one a stranger gets without knowing the argument
  (`CLEAR_TO_STRANGERS` in `text/argue.ts`), and only then the shorter one. The one who speaks is on
  top. The half with what is heard has the dashed frame it has on the page, and one question closes
  the picture: "Which one are you?"
- Not for a crush, and not for anybody under 18: `picture.argument` is null there.

## Ticks stay between the two phones

What somebody ticked travels in the part of the link after "#" (`#t=1011`, one digit per line in
page order, `ticksInAddress.ts`). A browser never sends that part, so our server neither gets nor
stores it. The page behind the link reads it, takes it out of the address bar, and ignores anything
that does not fit its lines exactly. The other one ticks first and only then sees both side by side.
A link for a friend has no ticks in it.

## Tests

`tests/lib/compatibility/coupleReport`: four whole samples; five hundred random pairs read from the
finished text (nothing said twice, no two parts that disagree, no reason that isn't true); the easy
and the hard half, the cards and the reason of every date and month worked out a second time from the
births; attraction never outside a couple; sixty groups of friends of one age (at most 10 % of the
lines say the same about two of them); and the days compared with the calendar page. Changed a table?
Read the whole difference of the samples by eye, in both languages.

`tests/lib/compatibility/couplePicture`: the picture of the argument is laid out with every pair of
sentences of the tables, in both formats and both languages.

---
title: Couple report rules
tags: [doctrine, compatibility]
status: living
---

# Couple report: what is old and what is ours

The free report at `/compatibility/free` is written by `src/lib/compatibility/coupleReport` from two
births and fixed sentence tables. No AI writes in it: the same two people always get the same text.

A reader must see at once why a line is true, and must be able to tell tradition from our own
invention. So every reason has two layers:

- The line itself starts with "Why:" and stays in everyday words: what the planet stands for or what
  the birth day is, never an angle or a Korean term. At most 27 words.
- "How we know", one tap away, has the names: planets, signs, day letters. When the reading is ours
  and in no old book (`ours: true`), it says "This part is our own rule, not an old one." The words
  "our rule" never stand in the line itself. "How we know" is written out only under the headline;
  everywhere else the underlined "Why:" is what opens it.

A reason says what the fact is like, not only that it is there: "in a quiet sign, Dana's in an eager
one", never "in two signs that get along. The other wasn't." The adjectives per kind of sign stand in
one table (`SIGN_LIKE` in `text/easy.ts`), so a planet never gets two characters in one report.

This table is where the line between old and ours is drawn. Change a rule here and in the code
together.

## Rules

| Part                                       | Old rule it stands on                                                                                                                        | What we made of it (our own rule)                                                                                                                                                                                                                                    | Code                                                       |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Name of the pair                           | Ten day stems, ten pictures (甲 tall tree, 乙 flower, 丙 sun, ...)                                                                           | -                                                                                                                                                                                                                                                                    | `facts/letters.ts`                                         |
| Who decides                                | How two stems stand: five matches (合), four pushes (冲), feeding (生), holding (克)                                                         | -                                                                                                                                                                                                                                                                    | `facts/letterTies.ts`                                      |
| Rare facts, the headline                   | Planets at 0, 60 or 120 degrees; stems and animals that match; helper animals (貴人)                                                         | Close means one degree or less. Only kind facts open a report                                                                                                                                                                                                        | `facts/rare.ts`, `facts/sky.ts`                            |
| Easy and takes work                        | Fire and air get along, earth and water too, the other mixes don't; how two birth days meet                                                  | Which of Mercury, Venus and Mars is easiest and which hardest. Friends and family: never Venus. Without a clear planet, the two days and who goes first                                                                                                              | `facts/easy.ts`, `write/easy.ts`                           |
| What wins each one over, one text for each | Venus stands for affection; one half of the birth day is the seat of the partner                                                             | The scenes. Only for dating and married. The other one's page has the text to send                                                                                                                                                                                   | `text/pull.ts`, `text/notes.ts`, `write/pull.ts`           |
| Your phones                                | Mercury stands for messages                                                                                                                  | -                                                                                                                                                                                                                                                                    | `text/phones.ts`                                           |
| Best hours                                 | Each animal owns two hours of the day                                                                                                        | We read them by the animal of the birth day, not of the birth year                                                                                                                                                                                                   | `write/hours.ts`                                           |
| Money                                      | 正財 is steady money, 偏財 comes in a rush                                                                                                   | The habits. "Only" is said when the letters hidden inside the animals agree, too                                                                                                                                                                                     | `facts/habits.ts`                                          |
| Who goes first                             | -                                                                                                                                            | Mars in a fire or air sign, and a big picture (tree, sun, mountain, steel, river)                                                                                                                                                                                    | `facts/habits.ts`                                          |
| Family                                     | The birth year is the seat of the family, animals have partners                                                                              | -                                                                                                                                                                                                                                                                    | `write/week.ts`                                            |
| How they argue, what helps                 | Mars stands for temper                                                                                                                       | What sets it off, what is said and heard, and the sentence that ends it. The last one goes by the listener's Mars                                                                                                                                                    | `text/argue.ts`                                            |
| What each one gives                        | Kind angles, a missing element, the half of the birth day for the closest person                                                             | Three degrees or less, and the rarest one wins                                                                                                                                                                                                                       | `facts/gives.ts`                                           |
| One text each, for friends and family      | Venus stands for affection                                                                                                                   | The texts. No word of romance                                                                                                                                                                                                                                        | `text/notes.ts`                                            |
| The dates                                  | What a day does to a birth day: same or opposite animal, partners, animals that quarrel, teams of three, helper animals, feeding and holding | The marks are those of `/calendar`, whichever gender a chart is read with. One list, each date with the mark for both and its own reason. A reason never points the other way than the mark of the person it names. The next holiday inside the eight weeks is in it | `dates/pickDays.ts`, `write/dayReasons.ts`, `text/days.ts` |
| Best and slow month                        | -                                                                                                                                            | What the two letters of a month help and press, added up for both                                                                                                                                                                                                    | `dates/luck.ts`, `dates/pickMonths.ts`                     |

The scenes and the sentences are ours everywhere, and the fold at the end of a report says so.

## Words a reader does not know

"Saju" is said together with what it is, once, where it comes first on the first screen
(`write/explain.ts`), and never on the picture people post. A planet is called by what it stands for,
"the planet of temper"; its name comes under "How we know". A month has its year.

Every line is one scene that people know from home. No energy, no flow, no stars that act like
people; in Korean no 결, 기운, 흐름, and no 하늘은 or 별은 that does something.

## One person, one sentence

A line about one person is picked by that person's own birth day (`turnOfPerson` in `labels.ts`), a
line about both by the two days together (`turnOf`). So somebody reads the same about herself in each
of her reports, and two friends who compare rarely read the same. Friends of
one age share many signs, so a table by sign needs at least three wordings, better five.

A line takes a side. "Some days Chris goes first, other days Dana" fits everybody, so nobody can tick
it: say one scene that can be wrong, or leave the line out. A joke appears in one place only: when the
summary has it, the argument starts with something else.

A part that cannot be worked out says so where it would stand, and names what is missing ("Chris was
born on a day when Venus changed signs. Add the birth time ..."), not only in the last fold.

## The reasons of the dates

- Each person gets their own reason, from their own birthday (`write/dayReasons.ts`): the day's animal
  or element and what it does to that person's day. The mark of our calendar is only the
  last resort: it stands alone where nothing in the letters agrees with it, and a test keeps those
  dates few.
- Two animals "don't get along" when they are a pair of 刑 or 怨嗔 (the same tables our calendar counts
  against a day). It is never said when the other one of the two has the animal of that day: then it
  would read as a word about the pair.
- "Nothing in it helps" or "nothing in it goes against" is said only when that was checked against the
  day animal, the year animal, the teams of three, the helper animals and the element.
- A month's animal is called a partner or on the team only when it is, for the person it names.
- New Year's Eve and the other holidays have several plans each (`SPECIAL_DAYS` in `text/dates.ts`),
  picked by the two birthdays, because every report of the season has that date.

## What a report may never do

- Promise, threaten, rank the two people, or tell anybody to stay or to leave.
- Speak of health, death, children, sex or looks, or guarantee money.
- Say it "only had two birthdays": somebody may have typed times and cities. What is always true is that
  it never met the two.
- Guess. Without a birth time a planet that changes signs that day is left out, and so are the letter
  of the hour, the row about money and the most helpful element. The fold names what is missing.
- Let a line about attraction reach friends, family or anybody under 18: no "what wins each one over",
  no Venus in "easy and takes work", no Valentine's Day words.
- Speak to a married couple as if they were dating. They live together.
- Use romance for friends, family or anybody under 18. With somebody under 18 there is no link and
  nothing is stored. An adult who picks "dating", "married" or "a crush" about somebody under 18 gets
  no report. An adult and somebody under 18 get no line about the hours after midnight and none about
  the half of the birth day for the closest person.
- For a crush: read "ok" or silence as a yes, name an hour outside 9 am to 9 pm, or put the other
  name into anything that is sent.
- Show two parts that disagree. `write/acts.ts` keeps whoever is ahead in one place ahead in all.

## Numbers

A number belongs to one fact, never to the couple. It is printed from 1 in 40 on, and only when it was
counted (`odds.ts`) or follows from the calendar of sixty days. `odds.real.node.test.ts` counts again.

## The page: one answer, then the rest

The page has to feel short. Open stands what answers a question at once: the headline, what is easy
and what takes work, what wins each of them over, a normal week, the argument, the next three dates.
Behind a tap wait when to talk, how to tell that something is wrong, what each one gives, the later
dates, the picture of the headline and where all this comes from. A new part goes behind a tap unless
it takes the place of an open one.

## The picture of the argument

It shows what one says and what the other one hears, right under that part, because that is where
people laugh and send something (`couplePicture/argument.ts`).

- Never a name, a birthday or a digit on it. There is no switch for that.
- Of the two pairs of sentences the shorter one, so the letters are large. The one who speaks is on
  top, each half in the colour and with the drawing of that person's birth day.
- Not for a crush, and not for anybody under 18: `picture.argument` is null there.

## Ticks stay between the two phones

What somebody ticked travels in the part of the link after "#" (`#t=1011`, one digit per line in page
order, `ticksInAddress.ts`). A browser never sends that part, so our server neither gets nor stores
it. The page behind the link reads it, takes it out of the address bar, and ignores anything that does
not fit its lines exactly. The other one ticks first and only then sees both side by side. A link for
a friend has no ticks in it.

## Tests

`tests/lib/compatibility/coupleReport`: four whole samples; five hundred random pairs read from the
finished text (nothing said twice, no two parts that disagree, no reason that isn't true); the easy
and the hard half, the cards and the reason of every date and month worked out a second time from the
births; attraction never outside a couple; sixty groups of friends of one age (at most 10 % of the
lines say the same about two of them); and the days compared with the calendar page. Changed a table?
Read the whole difference of the samples by eye, in both languages.

`tests/lib/compatibility/couplePicture`: the picture of the argument is laid out with every pair of
sentences of the tables, in both formats and both languages.

---
title: Couple report rules
tags: [doctrine, compatibility]
status: living
---

# Couple report: what is old and what is ours

The free report at `/compatibility/free` is written by `src/lib/compatibility/coupleReport` from two
births and fixed sentence tables. No AI writes in it: the same two people always get the same text.

A reader must be able to tell tradition from our own invention. A reason that starts with "Why:"
comes from an old rule, a reason that starts with "Our rule:" does not. This table is where that line
is drawn. Change a rule here and in the code together.

## Rules

| Part                       | Old rule it stands on                                                                | What we made of it ("Our rule:")                                                                                                                      | Code                                     |
| -------------------------- | ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| Name of the pair           | Ten day stems, ten pictures (甲 tall tree, 乙 flower, 丙 sun, ...)                   | -                                                                                                                                                     | `facts/letters.ts`                       |
| Who decides                | How two stems stand: five matches (合), four pushes (冲), feeding (生), holding (克) | -                                                                                                                                                     | `facts/letterTies.ts`                    |
| Rare facts, the headline   | Planets at 0, 60 or 120 degrees; stems and animals that match; helper animals (貴人) | Close means one degree or less. Only kind facts open a report                                                                                         | `facts/rare.ts`, `facts/sky.ts`          |
| Your phones                | Mercury stands for messages                                                          | -                                                                                                                                                     | `text/phones.ts`                         |
| Best hours                 | Each animal owns two hours of the day                                                | We read them by the animal of the birth day, not of the birth year                                                                                    | `write/hours.ts`                         |
| Money                      | 正財 is steady money, 偏財 comes in a rush                                           | The habits. "Only" is said when the letters hidden inside the animals agree, too                                                                      | `facts/habits.ts`                        |
| Who goes first             | -                                                                                    | Mars in a fire or air sign, and a big picture (tree, sun, mountain, steel, river)                                                                     | `facts/habits.ts`                        |
| Family                     | The birth year is the seat of the family, animals have partners                      | -                                                                                                                                                     | `write/week.ts`                          |
| How they argue, what helps | Mars stands for temper                                                               | What sets it off, what is said and heard, and the sentence that ends it. The last one goes by the listener's Mars                                     | `text/argue.ts`                          |
| What each one gives        | Kind angles, a missing element, the half of the birth day for the closest person     | Three degrees or less, and the rarest one wins                                                                                                        | `facts/gives.ts`                         |
| One text each              | Venus stands for affection                                                           | -                                                                                                                                                     | `text/notes.ts`                          |
| Good and easy days         | -                                                                                    | The marks of `/calendar`, whichever gender a chart is read with. Good days are good or ordinary for both, easy days uneven or "take it easy" for both | `dates/dayMarks.ts`, `dates/pickDays.ts` |
| Best and slow month        | -                                                                                    | What the two letters of a month help and press, added up for both                                                                                     | `dates/luck.ts`, `dates/pickMonths.ts`   |

The scenes and the sentences are ours everywhere, and the fold at the end of a report says so.

## Words a reader does not know

"Saju" is said together with what it is, once, where it comes first on the first screen
(`write/explain.ts`), and never on the picture people post. "Mars, the planet of temper" is the
pattern for everything else. A date in a reason has its day and month, a month has its year.

## What a report may never do

- Promise, threaten, rank the two people, or tell anybody to stay or to leave.
- Speak of health, death, children, sex or looks, or guarantee money.
- Say it "only had two birthdays": somebody may have typed times and cities. What is always true is that
  it never met the two.
- Guess. Without a birth time a planet that changes signs that day is left out, and so are the letter
  of the hour, the row about money and the most helpful element. The fold names what is missing.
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

## Tests

`tests/lib/compatibility/coupleReport`: four whole samples, five hundred random pairs read from the
finished text, and the days compared with the calendar page.

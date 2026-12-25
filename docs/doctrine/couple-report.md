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
  and what they stand for are old, the little scenes, the hours and the sums are ours (`OUR_RULES` in
  `text/fixed.ts`), in one sentence and not under every line.
- A reason that only says "again" or "see above" is no reason. Then the line stands without one.

A reason names the thing it counts. Not "one element helps each of you", but "Kayla's chart needs
water, and Jordan has three letters of it". Not "in a stubborn sign", but "Mars is in Taurus, which
likes things slow and cozy". A reason also has to explain the line above it: when Mars makes a pair
patient, the scene shows patience.

A sign is described by what the planet above it is about, so there is one table for Mercury, one for
Venus and one for Mars (`text/why.ts`, `write/signs.ts`), and each kind of sign has one rule per
planet (`KIND_RULE` in `text/easy.ts`). Two planets of one person in one sign never read the same.

This table is where the line between old and ours is drawn. Change a rule here and in the code
together.

## Rules

| Part                                                   | Old rule it stands on                                                                                                                                                                                        | What we made of it (our own rule)                                                                                                                                                                                                                                                                                     | Code                                                                           |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Name of the pair                                       | Ten day stems, ten pictures (甲 tall tree, 乙 flower, 丙 sun, ...)                                                                                                                                           | -                                                                                                                                                                                                                                                                                                                     | `facts/letters.ts`                                                             |
| Who decides                                            | How two stems stand: five matches (合), four pushes (冲), feeding (生), holding (克)                                                                                                                         | -                                                                                                                                                                                                                                                                                                                     | `facts/letterTies.ts`                                                          |
| Rare facts, the headline                               | Planets at 0, 60 or 120 degrees; stems and animals that match; helper animals (貴人)                                                                                                                         | Close means one degree or less. A rare kind fact opens the report. Without one the headline is the thing the two do in opposite ways, as a scene, and "in short" does not say it again                                                                                                                                | `facts/rare.ts`, `facts/sky.ts`, `write/lead.ts`                               |
| Easy and takes work, and the answer under the headline | Fire and air get along, earth and water too, signs of one element as well, the other mixes don't, opposite signs are called easy by one rule and hard by another, so we say neither; how two birth days meet | Which of Mercury, Venus and Mars is easiest and which hardest. Friends and family: never Venus. Without a clear planet, the two days and who goes first. The answer says the same findings in one line, never a score                                                                                                 | `facts/easy.ts`, `write/easy.ts`, `write/verdict.ts`                           |
| What wins each one over, one text for each             | Venus stands for affection; one half of the birth day is the seat of the partner                                                                                                                             | The scenes. Only for dating and married. The other one's page has the text to send                                                                                                                                                                                                                                    | `text/pull.ts`, `text/notes.ts`, `write/pull.ts`                               |
| Your phones                                            | Mercury stands for messages                                                                                                                                                                                  | -                                                                                                                                                                                                                                                                                                                     | `text/phones.ts`                                                               |
| Best hours                                             | Each animal owns two hours of the day                                                                                                                                                                        | We read them by the animal of the birth day, not of the birth year. No hour for a talk: the middle of two best hours is nobody's best hour                                                                                                                                                                            | `write/hours.ts`                                                               |
| Money                                                  | 正財 is steady money, 偏財 comes in a rush                                                                                                                                                                   | The habits. "Only" is said when the letters hidden inside the animals agree, too                                                                                                                                                                                                                                      | `facts/habits.ts`                                                              |
| Who goes first                                         | -                                                                                                                                                                                                            | Mars in a fire or air sign, and a big picture (tree, sun, mountain, steel, river)                                                                                                                                                                                                                                     | `facts/habits.ts`                                                              |
| Family                                                 | The birth year is the seat of the family, animals have partners                                                                                                                                              | -                                                                                                                                                                                                                                                                                                                     | `write/week.ts`                                                                |
| How they argue                                         | Mars stands for temper                                                                                                                                                                                       | One scene by the Mars sign of the one it sets off, from the first word to the last (`ARGUE_SCENES`). What the other one hears and answers goes by that one's Mars: quick (fire, air) or slow (earth, water). It ends with one sentence from each of the two. The two birthdays choose the scene                       | `text/argue.ts`, `write/argue.ts`                                              |
| One text each, for friends and family                  | Venus stands for affection                                                                                                                                                                                   | The texts. No word of romance                                                                                                                                                                                                                                                                                         | `text/notes.ts`                                                                |
| The dates                                              | What a day does to a birth day: same or opposite animal, partners, animals that quarrel, teams of three, helper animals, feeding and holding, and the elements our calendar counts for or against a chart    | The marks are those of `/calendar`, whichever gender a chart is read with. Days that are good for both come first, then one that is good for one and fine for the other, then one day to keep small. A reason never points the other way than the mark of the person it names                                         | `dates/pickDays.ts`, `write/dayList.ts`, `write/dayReasons.ts`, `text/days.ts` |
| Easiest month                                          | The same ties between animals                                                                                                                                                                                | Of the whole year, never "the next one". What the two letters of a month help and press is added up for both. The highest sum wins among the months that are hard on neither; without such a month the part stays out. When another month does just as well it is "one of the easiest". The hardest month is not told | `dates/luck.ts`, `dates/pickMonths.ts`                                         |
| Your days added up                                     | -                                                                                                                                                                                                            | The day on which the days of both lives together reach the next full thousand, or the next five hundred when that is more than a year away                                                                                                                                                                            | `write/together.ts`                                                            |

## In short: the pull, the easy part, the work

The first line under the headline answers the question everybody comes with, in plain words: "There's
a spark thanks to Nora, and a short text is all you need. The hard part: Nora shows love out loud, Eli
keeps it private." (`underLead`, `write/verdict.ts`). It is made of the same findings as the three
lines that follow, so it can never say something else, and it has no score. When the headline has just
shown the hard part as a scene, the line only gives it a name: "Arguing is the hard part."

Which scene and which wording two people read comes from their signs, not from a counter: of two pairs
that differ in one of the signs that count, no two begin with the same one.

Those three lines say what the two are as a couple (`inShort`, `write/easy.ts`, `write/pull.ts`).
The pull compares what one likes (Venus) with how the other one flirts (Mars),
both ways round: from both sides, from one side, or slowly. It is there only for dating and married,
never for friends, family, a crush or anybody under 18, and it is left out when a birth time is
missing that decides it. "Slowly" is never told as something missing, and no past is made up for it. When
one birthday feeds the other, the line says who looks after whom, not "each other".

## Words a reader does not know

"Saju" is said together with what it is, once, where it comes first on the first screen
(`write/explain.ts`), and never on the picture people post. A planet is called by its name together
with what it stands for, "Mars, the planet of temper"; from the second time on the name is enough.
Old Korean terms stay out: they answer no question. A month has its year.

Every line is one scene that people know from home. No energy, no flow, no stars that act like
people; in Korean no 결, 기운, 흐름, and no 하늘은 or 별은 that does something.

What wins somebody over is a moment, "Said on Monday, done on Tuesday.", never "somebody who ...":
most of the two have found that somebody.

A placement is said once with the sign and its rule. Where the same planet of the same person comes
back, the reason names only the sign and what it is like about this ("Aries hates to wait.").

## How an argument ends

- Every "hears" is what the other one makes of the words just said, and it is about the one who hears
  or about the words, never something the reader has to guess.
- It ends with both of them. The one it set off says plainly what it was about, the other one says
  what happens now. Nobody gives in, and least of all the hurt or the quiet one to the loud one. A
  sentence that only calms the loud one does not belong in the table.
- The first two sentences may stand on a picture without the scene, so they must work alone.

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
what stands in quotation marks anywhere in a report is not said again in it.

Everybody stays the same person from the first line to the last. A table row says what it claims
about somebody: who goes ahead (`ahead`), who overlooks something (`careless`), who sees everything.
`write/acts.ts` compares these before a row is taken, so nobody forgets the dentist in one part and
keeps the calendar in another. Somebody of whom the page says "hates to wait" (`hatesToWait` in
`write/signs.ts`) is never the one who waits, and a slow answer on the phone gets the words that join
the two: "wants an answer right away, but gives one tomorrow." An argument
names the signs that would never do what sets it off (`unlike` in `text/argue.ts`): whoever "takes a
plan seriously" in the reason does not change the plan an hour before in the scene. What "in short"
says about getting up first is not told a second time in the week, and nobody is asleep yet at eight,
in the hours of the Dog.

A part that cannot be worked out says so where it would stand, and names what is missing ("Chris was
born on a day when Venus changed signs. Add the birth time ..."), not only in the last fold.

## The reasons of the dates

- Each date says what the day's animal or element does to a birthday (`write/dayReasons.ts`). "Our
  calendar marks it good" is no reason. A day without a true one for everybody its mark is about is
  not in the list, holidays included. Rather no date than an empty reason: then one line says that no
  day stands out.
- "Good for Ana, fine for Ben" is explained by what the day does for Ana. What would be just as true
  of Ben is not told, or he would ask why it isn't good for him. For the same reason one report never says
  that a Rabbit day helps Ben and that another Rabbit day is only fine for him. When both dates of a
  pair would be better for Ana, one of them makes room for one that is better for Ben.
- What speaks against a day that is still good always stands one tap away, by name
  (`DAY_AGAINST`), and an easiest month names its days to take easy. A day
  to keep small has nothing kind in it for either of the two.
- An element counts for somebody only when our calendar counts it for that chart, and that takes a
  birth time. Being born on a Fire day does not make a Fire day good. A tie between two animals is not
  told as a help where it brings an element that our calendar counts against that birthday, or
  against the other one with the same animal.
- A tie with the month of birth is told only with a birth time.
- The second date with the same thing to say has a short sentence ("it's another Water day, and that
  helps both of you again"). A date that would only repeat a whole sentence is left out.
- A day that is mixed for somebody (some for, some against) has no mark on our calendar, so it is
  never called a day to take it easy for the two.
- Two animals "don't get along" when they are a pair of 刑 or 怨嗔 (the same tables our calendar counts
  against a day). It is never said when the other one of the two has the animal of that day: then it
  would read as a word about the pair.
- A month's animal is called a partner or on the team only when it is, for the person it names. "The
  only one that's hard on neither of you" is said only when it is the only one. An easiest month with
  no reason of its own is left out.

## What the two do on a date

- Something together, that can be done in any season and in any town. No errands, no chores.
- A couple gets Valentine's dinner a night early when the 13th is good for both. Then the 14th itself
  has no plan.
- New Year's Eve and the other holidays have several plans each (`SPECIAL_DAYS` in `text/dates.ts`),
  picked by the two birthdays, because every report of the season has that date.
- An advice about a month stays inside that month, and never speaks of money.
- The plan of a slow day is a small one. Nothing is celebrated twice there.
- A crush gets a Friday first and one other day at least three days away from it.

## The example on the form page

`example.ts` is written by hand about two made-up people. Its facts are the ones the code computes for
their births, its sentences are its own: none of them stands in a table, so nobody meets a line of the
example again in the own report. A test compares it with hundreds of reports.

## What a report may never do

- Promise, threaten, rank the two people, or tell anybody to stay or to leave.
- Tell a past the two never told us ("you met, and nothing happened"), or call an argument the one
  they keep having.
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
was counted (`odds.ts`). Never under the name of the pair: every pair of pictures is about as rare as
the next one. `odds.real.node.test.ts` counts again.

## The page: one answer, then the rest

The page has to feel short. Open stands what answers a question at once: the headline with the answer,
the lines "in short", what wins each of them over, a normal week, the argument with one picture, the
first two dates. Behind a tap wait the other dates, the month and where all this comes from. A new part takes the place of an old one, or it stays out.

There is one button to send the report and one picture to post. The picture shows the argument, and a
tap changes it to the headline. Under the button one line says who can read the link and for how
long; that somebody could work out the signs from the text is said behind the question "Can somebody
work out our birthdays?" right below it.

## The picture of the argument

It shows what one says and what the other one hears, right under that part, because that is where
people laugh and send something (`couplePicture/argument.ts`).

- Never a name, a birthday or a digit on it. There is no switch for that.
- It is always the first thing that is said and what the other one hears. The one who speaks is on top. The half with what is heard has the dashed frame it has on the page, and
  one question closes the picture: "Which one are you?"
- Not for a crush, and not for anybody under 18: `picture.argument` is null there.

## Ticks stay between the two phones

What somebody ticked travels in the part of the link after "#" (`#t=1011`, one digit per line in
page order, `ticksInAddress.ts`). A browser never sends that part, so our server neither gets nor
stores it. The page behind the link reads it, takes it out of the address bar, and ignores anything
that does not fit its lines exactly. The other one ticks first and only then sees both side by side,
with the whole lines as they were ticked. Half a line means nothing alone ("Dana asks."). The answer
that goes back names one line the two don't agree on. A link for a friend has no ticks in it.

## Tests

`tests/lib/compatibility/coupleReport`: four whole samples; five hundred random pairs read from the
finished text (nothing said twice, no two parts that disagree, no reason that isn't true); the easy
and the hard half and the reason of every date and month worked out a second time from the
births; attraction never outside a couple; sixty groups of friends of one age (at most 10 % of the
lines say the same about two of them); and the days compared with the calendar page. Changed a table?
Read the whole difference of the samples by eye, in both languages.

`tests/lib/compatibility/couplePicture`: the picture of the argument is laid out with every pair of
sentences of the tables, in both formats and both languages.

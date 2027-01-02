// src/lib/social/toon/pipeline/look.ts
//
// The AI looks at the drawn pictures of a new comic. What it says decides whether the comic may go out without a tap
// of the owner (pick.ts, toonAllowed). One look per comic: the Threads post two days later keeps the look of Instagram.
//
// It sees what people see: the finished pictures, not the script. Beside them it gets the words that should stand in
// them. It answers with the numbers of its questions, and only these numbers are kept: no sentence of it is stored,
// shown or posted. Its money is the kind 'look' of spend.ts with its own hard stop per month.

import { cacheIncr, cacheMGetNumbers } from '@/lib/cache/redis-cache'
import { logger } from '@/lib/logger'
import { callSocialClaudeJson, type SocialClaudeImage } from '../../llm'
import { getSocialBudget, kindAllowedInMode, socialKindCapUsd } from '../../spend'
import { TOON_LOOK_FAULTS, type SocialPostDraft, type ToonLook } from '../../types'
import { TOON_ANIMALS, type ToonAnimal, type ToonScript } from '../types'
import { loadStage } from './seams'

/** Smaller than what is posted: three fifths of the tokens, and still every word of a comic that is fit for a phone. */
export const LOOK_SIZE = { width: 810, height: 1012 } as const

/**
 * For mayWriteAgain: what we expect one look at one comic to cost, and how many comics a day has. Not the most it can
 * cost: llm.ts reserves about $0.24 (one picture) to $0.41 (ten) for the worst case and books what it really was. The
 * hard stop of the month holds either way (spend.ts, kind 'look').
 */
const LOOK_USD = 0.12
const COMICS_A_DAY = 3

/** So often we pay for an answer about one comic that makes no sense. Then it waits for the owner. */
const MAX_DAMAGED = 3
const DAMAGED_TTL_SECONDS = 4 * 86_400
const damagedKey = (comic: string) => `social:toon:look-damaged:${comic}`

/** The same words for every comic (and for the trial with planted faults). The questions follow TOON_LOOK_FAULTS. */
export const LOOK_INSTRUCTION = `You check a finished comic before it is posted on Instagram and Threads. Nobody looks at it after you. People see it on a phone, about as wide as a hand, for a few seconds.

You get all pictures of one comic in their order. After them come the words that should stand in each picture, who should be in it, and the text of the post.

Go through the pictures one by one, from edge to edge. First read every word that is really there, letter by letter, not the word you expect. Then look at every face, every hand and every thing. Then answer seven questions. Yes means a fault.

1. Is something hard to read on a phone? Tiny, blurred or pale words, words on a ground of nearly the same colour, words that run into each other or into a drawing.
2. Is something cut off or covered? A word or a bubble that ends at an edge, a missing piece of a word, a bubble or a thing that lies on a face, a face that is cut through.
3. Is somebody or something else drawn than the words say? Another animal than its name or the list, another tarot card than the one that is named, wrong birth years, a name at the wrong one, somebody who is missing.
4. Is a drawing broken? A face without eyes or with a feature in the wrong place, a hand that hangs in the air, a body in two pieces, an empty place where somebody should be, a stripe or a blot that does not belong there.
5. Is there no joke that a stranger would get? Only if an ordinary grown-up who knows nothing about tarot or zodiac signs would not see at all what is meant to be funny, or if the pictures stand in an order that makes no sense.
6. Do the words in the pictures differ from the words given for them? A wrong, missing, doubled or misspelled word, a line said by the wrong one, a line that belongs to another comic, a post text that tells of another comic.
7. Is there a promise (money, love, luck, a cure), a threat, something that makes afraid, or advice about health or money, in the pictures or in the post text?

What is right and no fault:
- We add some words ourselves: names and birth years on a strip of tape, numbers of cards, a line that says to swipe, a note about the Lunar New Year, the address destinypal.com. The big words are drawn in capital letters. Capital instead of small letters, another line break or a missing full stop is no difference.
- Birth years follow a round of twelve: rat 1984 and 1996, ox 1985 and 1997, tiger 1986 and 1998, rabbit 1987 and 1999, dragon 1988 and 2000, snake 1989 and 2001, horse 1990 and 2002, goat 1991 and 2003, monkey 1992 and 2004, rooster 1993 and 2005, dog 1994 and 2006, pig 1995 and 2007. Twelve or twenty-four years earlier is right, too.
- This is how we draw: thick trembling lines, flat colours, simple faces, big heads, hands like mittens, no background. Bodies, arms, ears, hats and horns may go out of the frame. Two heads may stand close together. One tarot person hangs upside down.
- A tarot joke about death, the devil or a tower is fine as long as it is a joke.

Name a fault only when you can point at it in a picture or in the text. Name it always when you can, even when the rest is good: then the comic is made again, and that costs nearly nothing.

Answer with one JSON object and nothing else:
{"read": ["the words of picture 1 as they are really written", "the words of picture 2"], "faults": []}
"read" has one entry for each picture, in order; an empty text when a picture has no words. "faults" has the numbers of the questions you answered with yes, for example [2, 6], or [] when everything is right.`

const the = (who: string): string => (who === 'jess' || who === 'max' ? who : `the ${who}`)
const q = (text: string): string => JSON.stringify(text)

/** What should be in each picture, in order. */
async function pictureWords(script: ToonScript): Promise<string[]> {
  const [{ panelWords }, { MAJOR_CARDS }] = await Promise.all([
    import('../writer/readAloud'),
    import('../writer/brief'),
  ])
  const big = `Big words: ${q(script.hook)}.`
  switch (script.format) {
    case 'strip': {
      const cast = script.cover?.actors.map((a) => the(a.who)).join(' and ')
      return [
        `${big} Drawn: ${cast ?? 'one or two from the story'}. Nobody speaks.`,
        ...script.panels.map(panelWords),
      ]
    }
    case 'spot':
      return [`${big} ${panelWords(script.panel)}`]
    case 'twelve': {
      const six = (part: 0 | 1) =>
        TOON_ANIMALS.slice(part * 6, part * 6 + 6)
          .map((a: ToonAnimal) => `${a}: ${q(script.lines[a].text)}`)
          .join(', ')
      const star = script.star
      return [
        ...(script.allTwelve
          ? [`${big} All twelve heads, each with its name and birth years.`]
          : []),
        `${big} Six animals, each with its name, its birth years and its line. ${six(0)}.`,
        `${big} The other six. ${six(1)}.`,
        ...(star
          ? [
              `The name of the ${star} in big letters. It says ${q(script.starLine ?? script.lines[star].text)}.`,
            ]
          : []),
      ]
    }
    case 'pick':
      return [
        `${big} Question: ${q(script.question)}. ${script.cards.length} cards face down with numbers. Nobody is drawn.`,
        ...script.cards.map(
          (c) =>
            `The tarot card ${MAJOR_CARDS[c.card]?.name ?? c.card}${c.reversed ? ', upside down' : ''}, and ${the(c.actor.who)}, who says ${q(c.answer)}.`
        ),
      ]
  }
}

/** What belongs to this one comic. */
export async function lookQuestion(draft: SocialPostDraft): Promise<string | null> {
  const script = draft.toon?.post.script
  if (!script) return null
  const words = await pictureWords(script)
  return [
    `The comic has ${words.length} ${words.length === 1 ? 'picture' : 'pictures'}. What should be in them:`,
    ...words.map((w, i) => `Picture ${i + 1}: ${w}`),
    '',
    'The text of the post:',
    draft.variants[0]?.caption.trim() ?? '',
  ].join('\n')
}

/** The pictures as the model gets them. Throws when one cannot be drawn. */
export async function lookImages(script: ToonScript): Promise<SocialClaudeImage[]> {
  const { renderToonPicture, toonPictureCount } = await loadStage()
  const sharp = (await import('sharp')).default
  const out: SocialClaudeImage[] = []
  for (let i = 0; i < toonPictureCount(script); i++) {
    const jpg = await sharp(await renderToonPicture(script, i, { format: 'jpg' }))
      .resize({ ...LOOK_SIZE, fit: 'fill' })
      .jpeg({ quality: 88, chromaSubsampling: '4:4:4' })
      .toBuffer()
    out.push({ mediaType: 'image/jpeg', data: jpg.toString('base64'), ...LOOK_SIZE })
  }
  return out
}

/** The numbers out of the answer, or null when it is damaged: a list for every picture proves that it saw them all. */
export function readLook(raw: unknown, pictures: number): ToonLook['faults'] | null {
  if (!raw || typeof raw !== 'object') return null
  const { read, faults } = raw as { read?: unknown; faults?: unknown }
  if (!Array.isArray(read) || read.length !== pictures) return null
  if (!read.every((t) => typeof t === 'string')) return null
  if (!Array.isArray(faults)) return null
  const found = new Set<number>()
  for (const n of faults) {
    if (!Number.isInteger(n) || n < 1 || n > TOON_LOOK_FAULTS.length) return null
    found.add(n as number)
  }
  return TOON_LOOK_FAULTS.filter((_, i) => found.has(i + 1))
}

/**
 * Looks once. null: no answer, no money, no time, or an answer that makes no sense. Then the comic is not released and
 * the next run may ask again, but never after MAX_DAMAGED paid answers that made no sense. Stores only that number.
 */
export async function lookAtToon(
  draft: SocialPostDraft,
  opts: { deadlineMs: number }
): Promise<ToonLook | null> {
  const toon = draft.toon
  if (!toon) return null
  const script = toon.post.script
  const damaged = damagedKey(toon.comic)
  try {
    if ((await cacheMGetNumbers([damaged]))[0] >= MAX_DAMAGED) return null
    const [images, userPrompt] = await Promise.all([lookImages(script), lookQuestion(draft)])
    if (!userPrompt || images.length === 0) return null
    const r = await callSocialClaudeJson(
      {
        kind: 'look',
        systemPrompt: LOOK_INSTRUCTION,
        userPrompt,
        images,
        label: 'social-toon-look',
        deadlineMs: opts.deadlineMs,
      },
      (raw) => readLook(raw, images.length)
    )
    if (!r.ok) {
      if (r.usd > 0) await cacheIncr(damaged, DAMAGED_TTL_SECONDS)
      return null
    }
    return { ok: r.data.length === 0, faults: r.data, at: new Date().toISOString() }
  } catch (error) {
    logger.error('[social/toon] the look at a comic failed', {
      date: draft.date,
      id: draft.id,
      reason: error instanceof Error ? error.name : 'unknown',
    })
    return null
  }
}

/** Days of this UTC month that are left, today included: the month of the money ledger. */
function daysLeft(now: Date): number {
  const last = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate()
  return last - now.getUTCDate() + 1
}

/**
 * Is there money to write a refused comic once more? Only while the rest of the month still covers a first look for
 * every comic that is left. The second writing is booked as 'look', too.
 */
export async function mayWriteAgain(now: Date): Promise<boolean> {
  try {
    const budget = await getSocialBudget(now)
    if (!kindAllowedInMode(budget.mode, 'look')) return false
    const cap = budget.kindCaps?.look ?? socialKindCapUsd('look')
    return cap - budget.byKind.look > LOOK_USD * COMICS_A_DAY * daysLeft(now)
  } catch {
    return false
  }
}

// src/lib/social/toon/stage/index.ts
//
// The stage: a ToonScript goes in, finished pictures come out (1080 x 1350). Sizes, places, bubbles and
// letters are decided here; nothing is ever cut off, and what does not fit is reported instead of thrown.
import { logger } from '@/lib/logger'
import type { ToonScript } from '../types'
import { fillCards } from './cards'
import { layoutPage, pictureCount, type Page } from './pages'
import { printPicture } from './raster'

export interface ToonPictureOptions {
  format?: 'jpg' | 'png'
  /** decides which address stands under the last picture */
  now?: Date
}

/** How many pictures a post has, cover included. */
export const toonPictureCount = (script: ToonScript): number => pictureCount(script)

const pages = new Map<string, Page>()

function pageOf(script: ToonScript, index: number, now: Date): Page {
  const key = `${index}|${now.toISOString().slice(0, 10)}|${JSON.stringify(script)}`
  const known = pages.get(key)
  if (known) return known
  const page = layoutPage(script, index, { now })
  if (pages.size >= 24) pages.delete(pages.keys().next().value as string)
  pages.set(key, page)
  return page
}

/** One picture, 1080 x 1350. Index 0 is the cover. */
export async function renderToonPicture(
  script: ToonScript,
  index: number,
  opts: ToonPictureOptions = {}
): Promise<Buffer> {
  const page = pageOf(script, index, opts.now ?? new Date())
  return printPicture(
    { drawn: await fillCards(page.drawn), letters: page.letters },
    opts.format ?? 'jpg'
  )
}

/** What is wrong with the pictures of this script, in words a writer can act on. Empty = all good. */
export function toonLayoutProblems(script: ToonScript, now: Date = new Date()): string[] {
  const out: string[] = []
  const count = pictureCount(script)
  for (let i = 0; i < count; i++) {
    try {
      const { problems } = pageOf(script, i, now)
      for (const p of new Set(problems)) out.push(`picture ${i + 1}: ${p}`)
    } catch (error) {
      logger.error('[toon] layout failed', { picture: i, error })
      out.push(`picture ${i + 1}: cannot be drawn`)
    }
  }
  return out
}

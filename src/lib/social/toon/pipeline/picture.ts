// src/lib/social/toon/pipeline/picture.ts
//
// One picture of a stored comic as JPEG, or the one picture of an example card, for the public route
// src/app/api/social/toon. Every other draft, date, id or number gives null.

import { getDrafts } from '../../draftStore'
import { WHITE as PAPER } from '../art/kit'
import { loadStage } from './seams'
import { TOON_STORY_PART } from './urls'

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const ID_RE = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
const STORY = { width: 1080, height: 1350, above: 285, below: 285 }

export async function toonPictureJpeg(
  date: string,
  id: string,
  part: string
): Promise<Buffer | null> {
  if (!DATE_RE.test(date) || !ID_RE.test(id)) return null
  const story = part === TOON_STORY_PART
  if (!story && !/^\d$/.test(part)) return null
  const { toon, extra } = (await getDrafts(date)).find((d) => d.id === id) ?? {}
  if (extra?.card) {
    if (part !== '0') return null
    return (await import('../../product/picture')).productPictureJpeg(extra.card)
  }
  const index = story ? 0 : Number(part)
  if (!toon || index >= toon.pictures) return null
  const { renderToonPicture } = await loadStage()
  const jpg = await renderToonPicture(toon.post.script, index, { format: 'jpg' })
  if (!story) return jpg
  // 9:16 for the Story: the cover in the middle, the paper of the page above and below, where Instagram puts
  // buttons.
  const sharp = (await import('sharp')).default
  return sharp(jpg)
    .resize({ width: STORY.width, height: STORY.height, fit: 'cover' })
    .extend({ top: STORY.above, bottom: STORY.below, background: PAPER })
    .jpeg({ quality: 90 })
    .toBuffer()
}

/** The picture of a table for a chat. The same for everybody, so the CDN keeps it and we draw it once. */
import { ImageResponse } from 'next/og'
import { logger } from '@/lib/logger'
import { rateLimit } from '@/lib/rateLimit'
import { getClientIp } from '@/lib/request-ip'
import type { Seats } from '@/lib/zodiacYear/table'
import { PICTURE_SIZE } from '@/lib/zodiacYear/tableLayout'
import { pictureFonts, tablePicture } from '@/lib/zodiacYear/tablePicture'

/** A year. When the drawing changes, picturePath() gets a new number. */
const KEEP = 'public, max-age=31536000, s-maxage=31536000, immutable'
const DONT_KEEP = { 'Cache-Control': 'no-store, max-age=0' }

const refuse = (words: string, status: number) =>
  new Response(words, { status, headers: DONT_KEEP })

export async function pictureResponse(req: Request, seats: Seats | null): Promise<Response> {
  if (!seats) return refuse('No such table', 404)

  const limit = { limit: 60, windowSeconds: 60 }
  const { allowed } = await rateLimit(`zodiac:table:${getClientIp(req.headers)}`, limit)
  if (!allowed) return refuse('Too many requests', 429)

  try {
    // Drawn to the end before we answer. ImageResponse streams, and a broken stream would be kept for a year.
    const drawing = new ImageResponse(tablePicture(seats), {
      ...PICTURE_SIZE,
      fonts: pictureFonts(),
    })
    const png = await drawing.arrayBuffer()
    if (png.byteLength === 0) throw new Error('empty picture')
    return new Response(png, {
      headers: { 'Content-Type': 'image/png', 'Cache-Control': KEEP, 'X-Robots-Tag': 'noindex' },
    })
  } catch (error) {
    logger.error('[zodiac table] the picture could not be drawn', { error })
    return refuse('No picture', 500)
  }
}

// src/app/api/social/toon/[date]/[id]/[part]/route.ts
//
// The pictures of an automatic comic (SOCIAL_TOONS), public because Instagram and Threads fetch them by
// address. `part` = 0, 1, 2 … or 'story'. Drawn from the stored comic, always JPEG, kept for a day by the
// cache. The id is a random UUID; everything that is not a picture of a comic is a plain 404.
// next.config.ts leaves this path out of the no-store rule for /api.

import { rateLimit } from '@/lib/rateLimit'
import { getClientIp } from '@/lib/request-ip'
import { logger } from '@/lib/logger'
import { toonPictureJpeg } from '@/lib/social/toon/pipeline/picture'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

const NO_STORE = { 'cache-control': 'no-store' }

// eslint-disable-next-line local/api-route-protection -- Instagram and Threads fetch it without a token; read only, rate limited, only pictures that are made to be public.
export async function GET(
  request: Request,
  { params }: { params: Promise<{ date: string; id: string; part: string }> }
): Promise<Response> {
  const limit = await rateLimit(`social:toon:${getClientIp(request.headers)}`, {
    limit: 120,
    windowSeconds: 60,
  })
  if (!limit.allowed) return new Response('Too many requests', { status: 429, headers: NO_STORE })
  const { date, id, part } = await params
  try {
    const jpg = await toonPictureJpeg(date, id, part)
    if (!jpg) return new Response('Not found', { status: 404, headers: NO_STORE })
    return new Response(new Uint8Array(jpg), {
      headers: {
        'content-type': 'image/jpeg',
        'cache-control': 'public, max-age=86400, s-maxage=86400',
      },
    })
  } catch (error) {
    logger.error('[social/toon] picture failed', { date, id, part, error })
    return new Response('Picture not available', { status: 500, headers: NO_STORE })
  }
}

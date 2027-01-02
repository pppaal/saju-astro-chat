// src/app/go/[place]/route.ts
//
// /go/threads, /go/instagram, /go/tiktok, /go/youtube: the link in our profiles, set once by hand.
// It forwards to the page of the day (bioTarget.ts). Temporary and never stored, so nobody keeps
// yesterday's page, and not for search engines.

import { postGoal } from '@/lib/sales/store'
import { bioLocation } from '@/lib/social/bioTarget'
import { socialDayKey } from '@/lib/social/dayKey'

export const dynamic = 'force-dynamic'

export async function GET(_req: Request, { params }: { params: Promise<{ place: string }> }) {
  const { place } = await params
  const day = socialDayKey()
  // somebody waits for the page: a slow answer counts as the first value
  const goal = await postGoal(day, { visitorWaits: true })
  return new Response(null, {
    status: 307,
    headers: {
      Location: bioLocation(place, day, process.env, goal),
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex',
    },
  })
}

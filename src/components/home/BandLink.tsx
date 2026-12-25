'use client'

import type { ReactNode } from 'react'
import { buildCounselorHref, buildReportBirthQuery } from '@/app/(main)/birthInfoStorage'
import { BANDS } from '@/components/site/offers'
import { SmartLink } from '@/components/site/SmartLink'
import { trackFunnel } from '@/lib/metrics/trackFunnel'
import { Going } from './Going'
import { useHome } from './HomeFace'

export type Place = keyof typeof BANDS

const EVENTS = {
  calendar: 'calendar',
  ask: 'door_ask',
  tarot: 'door_tarot',
  year: 'door_year',
  pair: 'door_pair',
} as const satisfies Record<Place, string>

/** One band is one link. Somebody whose birthday is on this device does not type it again behind it. */
export function BandLink({
  place,
  className,
  children,
}: {
  place: Place
  className: string
  children: ReactNode
}) {
  const { locale, face, birth, accountStamp } = useHome()
  let href: string = BANDS[place].href
  if (birth) {
    if (place === 'ask') href = buildCounselorHref(birth, '', locale)
    // With a birthday in the account the calendar opens by itself, and today's line was made that way.
    else if (place === 'year' || (place === 'calendar' && !accountStamp))
      href = `${href}?${buildReportBirthQuery(birth, locale)}`
  }
  return (
    <SmartLink
      href={href}
      prefetch={false}
      className={className}
      onClick={() => trackFunnel(`home_${face}.${EVENTS[place]}`)}
    >
      {children}
      <Going />
    </SmartLink>
  )
}

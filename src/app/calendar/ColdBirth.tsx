'use client'

/**
 * The birthday form of the first visit to /calendar: the site's own form (BirthStart), and around it the
 * two things only the calendar asks for.
 */
import { useEffect, type FormEvent } from 'react'
import { useSearchParams } from 'next/navigation'
import { buildReportBirthQuery, getStoredBirthInfo } from '@/app/(main)/birthInfoStorage'
import { birthRouteFailedRecently, sameBirthQuery } from '@/components/birth/birthRouteFailure'
import { BirthStart } from '@/components/birth/paper/BirthStart'
import { BIRTH_WORDS } from '@/components/birth/paper/words'
import { currentViewKey, trackFunnelOnce } from '@/lib/metrics/funnelOnce'

const BASE = '/calendar'

export function ColdBirth({ locale, button }: { locale: 'ko' | 'en'; button: string }) {
  const address = useSearchParams()?.toString() ?? ''

  // Counted once, and only when the form is really seen: whoever has a birthday on this device goes
  // straight on to their calendar, unless it couldn't be opened with it (the same rule as BirthStart).
  useEffect(() => {
    const kept = getStoredBirthInfo()
    if (kept) {
      const target = buildReportBirthQuery(kept, locale)
      if (!birthRouteFailedRecently(BASE, target) && !sameBirthQuery(address, target)) return
    }
    trackFunnelOnce('calendar.form_view', currentViewKey())
  }, [address, locale])

  // A city that is typed but not picked has no place on the map, and the days would be counted by the
  // clock of Seoul. The field already says so, or that there is no such city; here the form waits for
  // it, with its list open. An empty field is fine.
  const waitForCity = (event: FormEvent<HTMLDivElement>) => {
    const city = event.currentTarget.querySelector<HTMLInputElement>('[role="combobox"]')
    const note = document.getElementById(city?.getAttribute('aria-describedby') ?? '')
    const wrong = city?.getAttribute('aria-invalid') === 'true'
    if (!wrong && note?.textContent !== BIRTH_WORDS[locale].cityPick) return
    event.preventDefault()
    event.stopPropagation()
    city?.focus()
  }

  return (
    <div onSubmitCapture={waitForCity}>
      <BirthStart base={BASE} locale={locale} button={button} />
    </div>
  )
}

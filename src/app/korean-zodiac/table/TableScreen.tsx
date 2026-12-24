'use client'

import { usePathname } from 'next/navigation'
import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react'
import { Button } from '@/components/site/Button'
import type { SiteLocale } from '@/components/site/links'
import { SitePage } from '@/components/site/SitePage'
import { TextLink } from '@/components/site/TextLink'
import { trackFunnelOnce } from '@/lib/metrics/funnelOnce'
import { animalOfYear } from '@/lib/zodiacYear/animals'
import { YEAR_LINES, type LineYear } from '@/lib/zodiacYear/lines'
import { animalPath, HUB_PATH, ownTablePath } from '@/lib/zodiacYear/paths'
import {
  isFull,
  leaveSeat,
  peopleOf,
  picturePath,
  seatsOfPath,
  takeSeat,
  type Seats,
} from '@/lib/zodiacYear/table'
import type { YearAnimal } from '@/lib/zodiacYear/types'
import { MoreSeats } from './MoreSeats'
import { NotYou } from './NotYou'
import { OthersHere } from './OthersHere'
import { keepSeat, ownSeat, useOwnSeat } from './ownSeat'
import { SendButton, SendMore, useSending } from './SendTable'
import styles from './table.module.css'
import { TwelveTable } from './TwelveTable'
import { WasHere } from './WasHere'
import { TABLE } from './words'
import { YearField } from './YearField'

/** answer: this is you. again: no, somebody else. add: more people on one phone. */
type Step = 'answer' | 'again' | 'add'

/** The table of twelve, from the first birth year to the friend's own seat. */
export function TableScreen({
  seats: opened,
  locale,
  year,
  lastYear,
  after,
}: {
  /** The seats this page was opened with. */
  seats: Seats
  locale: SiteLocale
  /** The year the lines are about. */
  year: LineYear
  /** The last birth year that makes sense. */
  lastYear: number
  /** What stands under the answer. */
  after: ReactNode
}) {
  const w = TABLE[locale]
  const own = useOwnSeat()
  const pathname = usePathname()
  // The address knows best. On the way back from another page Next still hands us the seats from the beginning.
  const seats = seatsOfPath(own?.path ?? pathname) ?? opened
  const [step, setStep] = useState<Step>('answer')
  const [answers, setAnswers] = useState(0)
  const sending = useSending(seats, own, locale)

  useLayoutEffect(() => {
    if (window.location.hash === '#me' && opened.length === 1) {
      // From the animal's own page: the reader is this animal, not a friend of hers.
      keepSeat(opened, { me: opened[0], guest: false, sure: true })
      trackFunnelOnce('zodiac.table_made', 'table')
    } else if (!ownSeat()) {
      trackFunnelOnce(opened.length > 0 ? 'zodiac.table_opened' : 'zodiac.table_seen', 'table')
    }
  }, [opened])

  // The question has become an answer. The field is gone, so the headline is the next thing to hear and to see. It's no
  // button, so it gets no frame around it.
  useEffect(() => {
    if (answers === 0) return
    const headline = document.querySelector<HTMLElement>('#main-content h1')
    headline?.setAttribute('tabindex', '-1')
    headline?.style.setProperty('outline', 'none', 'important')
    headline?.focus({ preventScroll: true })
    // A frame later: after the last digit the browser still scrolls to where the field was.
    const frame = requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    return () => cancelAnimationFrame(frame)
  }, [answers])

  // Have the preview picture drawn before anybody sends the link: a chat doesn't wait long.
  const picture = own && step === 'answer' ? picturePath(seats) : null
  useEffect(() => {
    if (picture) new Image().src = picture
  }, [picture])

  function answer() {
    setStep('answer')
    setAnswers((n) => n + 1)
  }

  function sitDown(me: YearAnimal, sure: boolean) {
    // Nobody can sit down at a full table, so it becomes a table of my own.
    const others = own ? leaveSeat(seats, own.me) : isFull(seats) ? [] : seats
    const guest = own ? own.guest : others.length > 0
    keepSeat(takeSeat(others, me), { me, guest, sure })
    if (!guest) trackFunnelOnce('zodiac.table_made', 'table')
    // Somebody with this animal sat here before: it may be the sender herself. Then only sending counts (SendTable.tsx).
    else if (!others.includes(me)) trackFunnelOnce('zodiac.table_joined', 'table')
    answer()
  }

  /** She sent a table and her friend sent it back: that is still one person, and nobody new has joined. */
  function sitBack(table: Seats, me: YearAnimal, sure: boolean) {
    keepSeat(table, { me, guest: false, sure })
    answer()
  }

  const asks = !own || step === 'again'
  const adds = !asks && step === 'add'
  const head = asks
    ? own
      ? w.again
      : seats.length > 0
        ? { title: w.opened.title, lead: w.opened.lead(seats) }
        : w.start
    : adds
      ? w.add
      : { title: w.youAre(own.me), lead: YEAR_LINES[year][own.me][locale] }

  return (
    <SitePage
      locale={locale}
      width="text"
      title={head.title}
      lead={head.lead}
      intro={
        asks ? (
          <>
            <YearField
              label={w.year.label}
              hint={w.year.hint}
              lastYear={lastYear}
              locale={locale}
              autoFocus={step === 'again'}
              onYear={(born) => sitDown(animalOfYear(born), false)}
            />
            {!own && seats.length > 0 && (
              <WasHere
                seats={seats}
                locale={locale}
                onAnimal={(animal) => sitBack(seats, animal, true)}
              />
            )}
          </>
        ) : adds ? (
          <MoreSeats
            seats={seats}
            lastYear={lastYear}
            locale={locale}
            onSeats={(next) => keepSeat(next, own)}
          />
        ) : (
          <>
            <NotYou
              own={own}
              locale={locale}
              onAnimal={(animal) => sitDown(animal, true)}
              onAgain={() => setStep('again')}
              onSameSeat={
                own.guest && peopleOf(seats, own.me) > 1
                  ? () => sitBack(leaveSeat(seats, own.me), own.me, own.sure)
                  : undefined
              }
            />
            <SendButton sending={sending} locale={locale} />
            {own.guest && (
              <p className={styles.own}>
                <TextLink href={ownTablePath(own.me)}>{w.startOwn}</TextLink>
              </p>
            )}
          </>
        )
      }
    >
      <TwelveTable seats={seats} me={asks ? undefined : own.me} locale={locale} />
      {asks ? (
        <p className={styles.after}>
          <TextLink href={HUB_PATH}>{w.about}</TextLink>
        </p>
      ) : (
        <>
          {adds && <SendButton sending={sending} locale={locale} />}
          <SendMore sending={sending} locale={locale}>
            {adds ? (
              <Button kind="second" compact onClick={answer}>
                {w.done}
              </Button>
            ) : (
              !isFull(seats) && (
                <Button kind="second" compact onClick={() => setStep('add')}>
                  {w.addSomeone}
                </Button>
              )
            )}
          </SendMore>
        </>
      )}
      {!asks && !adds && (
        <>
          <p className={styles.after}>
            <TextLink href={animalPath(own.me)}>{w.monthByMonth(own.me, year)}</TextLink>
          </p>
          <OthersHere seats={seats} me={own.me} locale={locale} year={year} />
          <div className={styles.next}>{after}</div>
        </>
      )}
    </SitePage>
  )
}

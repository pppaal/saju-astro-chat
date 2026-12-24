import type { ReactNode } from 'react'
import type { SiteLocale } from '@/components/site/links'
import { HOME_ART, HOME_ART_FOLDER } from './art'
import { BandLink, type Place } from './BandLink'
import { DayWord } from './DayWord'
import { Go } from './Go'
import { HomeFace } from './HomeFace'
import { HomeMore } from './HomeMore'
import { HomeSay } from './HomeSay'
import styles from './home.module.css'
import { TodayFace } from './TodayFace'
import type { HomeVisitor } from './visitor'
import { HOME_WORDS } from './words'

function Drawing({ of, first }: { of: keyof typeof HOME_ART; first?: boolean }) {
  const [width, height] = HOME_ART[of]
  return (
    <span className={styles.art} data-art={of}>
      {/* eslint-disable-next-line @next/next/no-img-element -- one small printed file for every screen */}
      <img
        src={`${HOME_ART_FOLDER}/${of}.webp`}
        width={width}
        height={height}
        alt=""
        decoding="async"
        fetchPriority={first ? 'high' : undefined}
        draggable={false}
      />
    </span>
  )
}

function Tag({ children }: { children: ReactNode }) {
  return <span className={styles.tag}>{children}</span>
}

export interface MainScreenProps {
  locale: SiteLocale
  visitor: HomeVisitor
  /** The visitor's date as far as the server knows it, '2027-01-05'. */
  day: string
  /** /2027 is on sale. Without it four bands share the screen. */
  yearOpen: boolean
  nonce?: string
}

/**
 * The main screen: five printed bands, one for each thing people can do here, each a single link. Both faces
 * (somebody new, somebody whose birthday we have) are in the page, and HomeFace shows one.
 */
export function MainScreen({ locale, visitor, day, yearOpen, nonce }: MainScreenProps) {
  const w = HOME_WORDS[locale]
  const small = (place: Exclude<Place, 'calendar'>, colour: string, art: keyof typeof HOME_ART) => {
    const words = w[place]
    const tag = place === 'ask' && visitor.signedIn ? w.ask.tagSignedIn : words.tag
    return (
      <BandLink place={place} className={`${styles.band} ${colour}`}>
        <div className={styles.words}>
          <h2>
            {words.name} <Tag>{tag}</Tag>
          </h2>
          <p>
            <Go>{words.line}</Go>
          </p>
        </div>
        <Drawing of={art} />
      </BandLink>
    )
  }

  return (
    <HomeFace
      locale={locale}
      signedIn={visitor.signedIn}
      accountStamp={visitor.accountStamp}
      day={day}
      nonce={nonce}
    >
      <div className={styles.firstScreen}>
        <h1 id="home-headline">{w.title}</h1>
        <nav
          aria-label={w.bands}
          className={yearOpen ? styles.bands : `${styles.bands} ${styles.bandsFour}`}
        >
          <BandLink place="calendar" className={`${styles.band} ${styles.water}`}>
            <div className={styles.words} data-f="new">
              <p className={styles.day}>
                <DayWord />
              </p>
              <h2>
                {w.calendar.name} <Tag>{w.calendar.tag}</Tag>
              </h2>
              <p className={styles.line}>{w.calendar.line}</p>
              <p className={styles.go}>
                <Go>{w.calendar.start}</Go>
              </p>
            </div>
            {/* The answer comes a moment later. A screen reader says it when it is there. */}
            <div className={styles.words} data-f="back" aria-live="polite">
              <TodayFace />
            </div>
            <Drawing of="calendar" first />
          </BandLink>
          {small('ask', styles.wood, 'teapot')}
          {small('tarot', styles.fire, 'cards')}
          {yearOpen && small('year', styles.earth, 'goat')}
          {small('pair', styles.metal, 'two')}
        </nav>
        <HomeSay />
      </div>
      <HomeMore locale={locale} yearOpen={yearOpen} />
    </HomeFace>
  )
}

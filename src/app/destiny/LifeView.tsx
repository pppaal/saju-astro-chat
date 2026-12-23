import { AskCounselor } from '@/components/personal/AskCounselor'
import { InviteFriend } from '@/components/personal/InviteFriend'
import { WhoLine } from '@/components/personal/WhoLine'
import { ButtonLink } from '@/components/site/Button'
import type { InkArtName } from '@/components/site/InkArt'
import type { SiteLocale } from '@/components/site/links'
import { Section } from '@/components/site/Section'
import { SideTitles } from '@/components/site/SideTitles'
import { SitePage } from '@/components/site/SitePage'
import { TextLink } from '@/components/site/TextLink'
import { lifetimeCounselorSuggestions } from '@/lib/funnel/counselorSuggestions'
import { lifeFacts, sharedLife, type LifeFacts, type LifeUser } from '@/lib/report/facts/lifeFacts'
import type { DestinyLifetime } from '@/types/calendar'
import type { CounselorBirth } from '../calendar/loadTierData'
import { BehindPart } from './BehindPart'
import { CurvePart } from './CurvePart'
import { HelpPart, StrengthsPart } from './HelpPart'
import styles from './life.module.css'
import { ShareLife } from './ShareLife'
import { DecadesPart, TurnsPart } from './TimesPart'
import { LIFE_WORDS } from './words'

/** One drawing for each way a life can run. */
const ART: Record<string, InkArtName> = {
  'late-bloomer': 'moon',
  'early-peak': 'sprout',
  'youth-peak': 'flame',
  'midlife-peak': 'sun',
  'steady-rise': 'sunrise',
  smooth: 'leaf',
  hard: 'mountain',
  undulating: 'waves',
}

function YearPart({
  locale,
  year,
  nextYear,
}: {
  locale: SiteLocale
  year: LifeFacts['year']
  nextYear: number | null
}) {
  const w = LIFE_WORDS[locale].year
  return (
    <Section title={w.title}>
      {year && <p>{w.text(year.name, year.area)}</p>}
      <div className={styles.after}>
        <ButtonLink href="/calendar" kind="second">
          {w.calendar}
        </ButtonLink>
      </div>
      {nextYear !== null && (
        <p>
          <TextLink href={`/${nextYear}`}>{w.next(nextYear)}</TextLink>
        </p>
      )}
    </Section>
  )
}

export interface LifeViewProps {
  locale: SiteLocale
  user: LifeUser
  lifetime: DestinyLifetime
  /** Whose life this is. It goes along to the counselor. */
  birth: CounselorBirth
  /** The address of this page, so that the birthday in it can be corrected. */
  query: string
  /** The year of the report that is on sale now, if there is one. */
  nextYear: number | null
}

/**
 * A whole life on one page: where you stand today first, then the ten years around it, what comes
 * next and what helps. Where it all comes from is at the end, folded.
 */
export function LifeView({ locale, user, lifetime, birth, query, nextYear }: LifeViewProps) {
  const w = LIFE_WORDS[locale]
  const facts = lifeFacts(user, lifetime, locale)
  const { pattern, curve } = facts
  const life = sharedLife(lifetime, locale)
  const art = (pattern && ART[pattern.key]) || 'waves'
  const tagline = pattern ? w.pattern.tagline(pattern.tagline, pattern.name) : ''
  // Where the line ends is no high, so nobody is told to prepare for it.
  const questions = lifetimeCounselorSuggestions(lifetime).filter(
    ({ id }) => id !== 'next-peak' || curve?.next.some(({ kind }) => kind === 'high')
  )
  return (
    <SitePage
      locale={locale}
      title={w.title}
      lead={w.lead}
      art={art}
      action={null}
      intro={
        <WhoLine
          locale={locale}
          base="/destiny"
          query={query}
          name={birth.name}
          date={birth.birthDate}
          time={birth.birthTimeUnknown ? '' : birth.birthTime}
          place={birth.city}
        />
      }
    >
      <SideTitles>
        <CurvePart locale={locale} curve={curve} now={facts.now} />
        {pattern && (
          <Section title={w.pattern.title(pattern.name)}>
            <p className={styles.lead}>{tagline}</p>
            <p>{pattern.line}</p>
            {life && <ShareLife locale={locale} life={life} tagline={tagline} />}
          </Section>
        )}
        <DecadesPart locale={locale} decades={facts.decades} overlap={facts.overlap} />
        <TurnsPart locale={locale} turns={facts.turns} />
        <HelpPart locale={locale} help={facts.help} />
        <StrengthsPart locale={locale} strengths={facts.strengths} strongest={facts.strongest} />
        <YearPart locale={locale} year={facts.year} nextYear={nextYear} />
      </SideTitles>
      <AskCounselor
        locale={locale}
        birth={birth}
        question={w.question}
        event="destiny.counselor_cta"
        suggestions={questions}
        suggestionEvent="destiny.counselor_question"
      />
      <SideTitles>
        <BehindPart locale={locale} facts={facts} />
        <InviteFriend locale={locale} />
      </SideTitles>
      <p className={styles.legal}>{w.notFixed}</p>
    </SitePage>
  )
}

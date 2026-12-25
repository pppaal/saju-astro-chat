import type { InkArtName } from '@/components/site/InkArt'
import type { SiteLocale } from '@/components/site/links'
import { Points, type Point } from '@/components/site/Points'
import { Section } from '@/components/site/Section'
import { SitePage } from '@/components/site/SitePage'
import { BirthStart, type BirthStartProps } from './BirthStart'
import { START_WORDS } from './words'

interface StartPageProps extends BirthStartProps {
  locale: SiteLocale
  title: string
  subtitle: string
  art: InkArtName
  /** What the visitor gets, two to four points. */
  points: readonly Point[]
  /** The result is known, but its birthday is wrong. */
  editing?: boolean
}

/**
 * A birthday page before it has a birthday: what this is, the form, what comes out of it. The headline
 * is in the first answer of the server, also for a reader without scripts.
 */
export function StartPage({ title, subtitle, art, points, editing, ...form }: StartPageProps) {
  const w = START_WORDS[form.locale]
  return (
    <SitePage
      locale={form.locale}
      title={editing ? w.edit.title : title}
      lead={editing ? w.edit.lead : subtitle}
      art={art}
      action={null}
    >
      <BirthStart {...form} />
      {!editing && (
        <Section title={w.get}>
          <Points items={points} />
        </Section>
      )}
    </SitePage>
  )
}

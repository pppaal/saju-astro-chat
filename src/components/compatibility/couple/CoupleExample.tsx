import type { SiteLocale } from '@/components/site/links'
import { Section } from '@/components/site/Section'
import { EXAMPLE } from './example'
import css from './report.module.css'
import { EasyAndWork, inColoursOf, PictureTile, Reason } from './ReportTop'
import { COUPLE_WORDS } from './words'

/** A piece of a finished report, so that people see what they get before they type anything. */
export function CoupleExample({ locale }: { locale: SiteLocale }) {
  const w = COUPLE_WORDS[locale]
  const { people, pairName, lead, inShort, turn } = EXAMPLE
  return (
    <Section title={w.exampleTitle} lead={w.noScore}>
      <div className={css.example}>
        <div>
          <div className={css.band}>
            {people.map((person) => (
              <PictureTile
                key={person.picture}
                person={{ ...person, name: person.label[locale] }}
                locale={locale}
              />
            ))}
          </div>
          <p className={css.pairName}>{pairName[locale]}</p>
          <h3 className={css.h3}>{lead.text[locale]}</h3>
          <Reason why={lead.why} locale={locale} />
        </div>
        <div>
          <EasyAndWork inShort={inShort} locale={locale} />
          <div className={css.turn} style={inColoursOf(people[turn.speaker])}>
            <p>{w.says(people[turn.speaker].label[locale])}</p>
            <p className={css.said}>{turn.says[locale]}</p>
            <p>{w.hears(people[turn.speaker === 0 ? 1 : 0].label[locale])}</p>
            <p className={css.heard}>{turn.hears[locale]}</p>
          </div>
        </div>
      </div>
      <p>
        {w.exampleLabel}. {w.exampleRest}
      </p>
    </Section>
  )
}

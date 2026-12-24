'use client'

import type { ReactNode } from 'react'
import { Accordion, type AccordionItem } from '@/components/site/Accordion'
import { Button } from '@/components/site/Button'
import type { SiteLocale } from '@/components/site/links'
import { Loading } from '@/components/site/Loading'
import { Section } from '@/components/site/Section'
import { useToast } from '@/components/site/Toast'
import type {
  Bi,
  CoupleReport,
  DateGroup,
  DateItem,
  IsoDate,
  Line,
  MarkedDate,
  SharedDates,
  Who,
} from '@/lib/compatibility/coupleReport/types'
import { shareBrandDomain } from '@/lib/share/storyBrand'
import { Tick } from './Choices'
import { copy } from './outbox'
import css from './report.module.css'
import { atStart, EasyAndWork, inColoursOf, quoted, Reason } from './ReportTop'
import { COUPLE_WORDS } from './words'

/** Ticking what is true. Left out where the reader can't know. */
export interface Ticks {
  ids: readonly string[]
  toggle: (id: string) => void
}

/** The lines somebody can tick, top to bottom. A crush has none: nobody can know the other half. */
export function tickable(report: CoupleReport): Line[] {
  if (report.form === 'crush') return []
  return [...report.week, ...(report.argument ? [report.argument.starts] : [])]
}

interface PartProps {
  report: CoupleReport
  locale: SiteLocale
}

function TickLine({
  line,
  title,
  ticks,
  locale,
  reason = true,
}: {
  line: Line
  title?: Bi
  ticks: Ticks | null
  locale: SiteLocale
  reason?: boolean
}) {
  const words = (
    <>
      {title && <b>{title[locale]}</b>}
      <span className={css.sentence}>{line.text[locale]}</span>
    </>
  )
  return (
    <div className={ticks ? css.tickLine : undefined}>
      {ticks ? (
        <Tick checked={ticks.ids.includes(line.id)} onChange={() => ticks.toggle(line.id)}>
          {words}
        </Tick>
      ) : (
        <p>{words}</p>
      )}
      {reason && <Reason why={line.why} locale={locale} />}
    </div>
  )
}

/** Up to two more rare facts, right after the first screen. */
export function AlsoRare({ report, locale }: PartProps) {
  if (report.alsoRare.length === 0) return null
  return (
    <Section title={COUPLE_WORDS[locale].alsoRare}>
      <div className={css.rows}>
        {report.alsoRare.map((line) => (
          <TickLine key={line.id} line={line} ticks={null} locale={locale} />
        ))}
      </div>
    </Section>
  )
}

/** The answer first, right after the headline. */
export function InShortPart({ report, locale }: PartProps) {
  const { inShort } = report
  if (!inShort) return null
  return (
    <Section title={COUPLE_WORDS[locale].inShort}>
      <EasyAndWork inShort={inShort} locale={locale} />
    </Section>
  )
}

/** A text to send, with its button. */
function Outgoing({ text, locale }: { text: string; locale: SiteLocale }) {
  const w = COUPLE_WORDS[locale]
  const toast = useToast()
  return (
    <>
      <p className={css.outgoing}>{text}</p>
      <Button
        kind="quiet"
        compact
        onClick={async () => {
          const done = await copy(text)
          if (done === 'copied') toast.success(w.copied)
          else toast.error(w.copyFailed)
        }}
      >
        {w.copy}
      </Button>
    </>
  )
}

/**
 * What wins each of the two over. The card of the other one comes first, with the text to send. The
 * reader's own card says that there is one, too, and not what it says. A friend sees none of them.
 */
export function Pulls({ report, locale, reader }: PartProps & { reader: Who | null }) {
  const w = COUPLE_WORDS[locale]
  const { pulls, people } = report
  if (!pulls) return null
  const name = (who: Who) => people[who].label[locale]
  const cards = reader === 0 ? [pulls[1], pulls[0]] : pulls
  return (
    <Section title={w.pulls}>
      <div className={css.cards}>
        {cards.map(({ who, gets, missing, keeps, why, note }) => (
          <div key={who} style={inColoursOf(people[who])}>
            <b>{w.winsOver(name(who))}</b>
            {gets && <p className={css.sentence}>{gets.text[locale]}</p>}
            {missing && <p className={css.missing}>{missing[locale]}</p>}
            <b>{w.keeps(name(who))}</b>
            <p className={css.sentence}>{keeps.text[locale]}</p>
            <Reason why={why} locale={locale} />
            {reader !== null &&
              (who === reader ? (
                <p className={css.secret}>{w.textOnYou(name(who === 0 ? 1 : 0))}</p>
              ) : (
                <div className={css.note}>
                  <p>{w.canText(name(who))}</p>
                  <Outgoing text={note[locale]} locale={locale} />
                </div>
              ))}
          </div>
        ))}
      </div>
    </Section>
  )
}

export function Week({
  report,
  locale,
  ticks,
  tap,
}: PartProps & {
  ticks: Ticks | null
  /** Somebody else is asked than the two themselves. */
  tap?: string
}) {
  const w = COUPLE_WORDS[locale]
  return (
    <Section
      title={report.form === 'crush' ? w.weekCrush : w.week}
      lead={ticks ? (tap ?? w.tap) : undefined}
    >
      <div className={css.rows}>
        {report.week.map((row) => (
          <TickLine key={row.id} line={row} title={row.title} ticks={ticks} locale={locale} />
        ))}
      </div>
    </Section>
  )
}

export function Arguing({
  report,
  locale,
  ticks,
  picture,
}: PartProps & {
  ticks: Ticks | null
  /** The part as a picture, where people laugh. */
  picture?: ReactNode
}) {
  const w = COUPLE_WORDS[locale]
  const { argument, misread, people } = report
  if (misread) {
    return (
      <Section title={misread.title[locale]}>
        <TickLine line={misread.line} ticks={null} locale={locale} />
      </Section>
    )
  }
  if (!argument) return null
  const name = (who: Who) => atStart(people[who].label[locale])
  return (
    <Section title={argument.title[locale]}>
      <TickLine line={argument.starts} ticks={ticks} locale={locale} reason={false} />

      <div className={css.turns}>
        {argument.turns.map(({ speaker, says, hears }) => (
          <div key={speaker} className={css.turn} style={inColoursOf(people[speaker])}>
            <p>{w.says(name(speaker))}</p>
            <p className={css.said}>{says[locale]}</p>
            <p>{w.hears(name(speaker === 0 ? 1 : 0))}</p>
            <p className={css.heard}>{hears[locale]}</p>
          </div>
        ))}
        {/* People take a screenshot of this part, so our address stands in it. The picture has its own. */}
        {!picture && (
          <p aria-hidden className={css.signed}>
            {shareBrandDomain()}
          </p>
        )}
      </div>
      <h3 className={css.h3}>{w.endsIt}</h3>
      <dl className={css.ends}>
        {argument.ends.map(({ listener, say }) => (
          <div key={listener}>
            <dt>{w.canSay(name(listener === 0 ? 1 : 0))}</dt>
            <dd className={css.sentence}>{quoted(say[locale])}</dd>
          </div>
        ))}
      </dl>
      <Reason why={argument.starts.why} locale={locale} />
      {picture}
    </Section>
  )
}

/** The rest about the two, folded: whoever wants more opens it, and the page stays short. */
export function MoreAboutYou({ report, locale }: PartProps) {
  const w = COUPLE_WORDS[locale]
  const { argument, gives, people } = report
  const items: AccordionItem[] = []
  if (argument) {
    items.push({
      title: w.whenToTalk,
      body: (
        <>
          <p className={css.sentence}>{argument.bestTime.text[locale]}</p>
          <Reason why={argument.bestTime.why} locale={locale} />
        </>
      ),
    })
  }
  if (argument?.tells) {
    items.push({
      title: argument.tells.title[locale],
      body: (
        <>
          {argument.tells.lines.map((line) => (
            <p key={line.en} className={css.sentence}>
              {line[locale]}
            </p>
          ))}
          <Reason why={argument.tells.why} locale={locale} />
        </>
      ),
    })
  }
  if (gives) {
    items.push({
      title: w.gives,
      body: (
        <div className={css.cards}>
          {gives.map((line, who) => (
            <div key={line.id} style={inColoursOf(people[who as Who])}>
              <p className={css.sentence}>{line.text[locale]}</p>
              <Reason why={line.why} locale={locale} />
            </div>
          ))}
        </div>
      ),
    })
  }
  if (items.length === 0) return null
  return (
    <div className={css.folded}>
      <Accordion items={items} />
    </div>
  )
}

/**
 * The one text this reader can send. The other one stays a secret, and the page says so. A friend who
 * is asked about a crush sees the text before it goes out, a friend of a couple sees none.
 */
export function Note({ report, locale, reader }: PartProps & { reader: Who | null }) {
  const w = COUPLE_WORDS[locale]
  const asked = reader === null && report.form === 'crush'
  const note = report.notes?.items.find(({ from }) => asked || from === reader)
  if (!report.notes || !note) return null
  const text = note.text[locale]
  const [from, to] = [note.from, note.to].map((who) => report.people[who].label[locale])
  return (
    <Section title={w.note}>
      <div className={css.note}>
        <p>{asked ? w.noteBetween(from, to) : w.noteTo(to)}</p>
        {asked ? <p className={css.outgoing}>{text}</p> : <Outgoing text={text} locale={locale} />}
      </div>
      {note.tease && <p>{note.tease[locale]}</p>}
      <Reason why={report.notes.why} locale={locale} />
    </Section>
  )
}

const isAhead =
  (today: IsoDate) =>
  ({ to }: DateItem) =>
    to >= today

/** So many days stand open. The rest waits under "Later dates". */
const DAYS_AT_ONCE = 3

/** The dates that are not over yet. A group without any is left out. */
function ahead(group: DateGroup | null, today: IsoDate): DateGroup | null {
  const items = group?.items.filter(isAhead(today)) ?? []
  return group && items.length > 0 ? { ...group, items } : null
}

/** Every day with its mark, what to do, and why. */
function Days({ days, locale }: { days: readonly MarkedDate[]; locale: SiteLocale }) {
  return (
    <dl className={css.days}>
      {days.map(({ from, label, mark, text, why }) => (
        <div key={from}>
          <dt>
            {label[locale]} <span>{mark[locale]}</span>
          </dt>
          <dd>
            <p className={css.sentence}>{text[locale]}</p>
            <Reason why={why} locale={locale} />
          </dd>
        </div>
      ))}
    </dl>
  )
}

/** Days or months with one reason for all. `quiet`: its title stands on the fold already. */
function Group({
  group: { title, items, why },
  locale,
  quiet = false,
}: {
  group: DateGroup
  locale: SiteLocale
  quiet?: boolean
}) {
  return (
    <div className={css.group}>
      {!quiet && <h3 className={css.h3}>{title[locale]}</h3>}
      <dl>
        {items.map(({ from, label, text }) => (
          <div key={from}>
            <dt>{label[locale]}</dt>
            <dd>{text[locale]}</dd>
          </div>
        ))}
      </dl>
      <Reason why={why} locale={locale} />
    </div>
  )
}

export function Dates({
  dates,
  crush,
  locale,
  today,
  failed,
  onRetry,
}: {
  dates: SharedDates | null
  crush: boolean
  locale: SiteLocale
  today: IsoDate
  /** The dates are not here yet, or did not come. Leave both out where they will never come. */
  failed?: boolean
  onRetry?: () => void
}) {
  const w = COUPLE_WORDS[locale]
  const title = crush ? w.datesCrush : w.dates
  if (!dates) {
    if (!onRetry) return null
    return (
      <Section title={title}>
        {failed ? (
          <div className={css.retry}>
            <p>{w.datesFailed}</p>
            <Button kind="second" compact onClick={onRetry}>
              {w.failed.again}
            </Button>
          </div>
        ) : (
          <Loading locale={locale} label={w.datesLoading} />
        )}
      </Section>
    )
  }
  const days = dates.days?.filter(isAhead(today)) ?? []
  const [good, months] = [ahead(dates.good, today), ahead(dates.months, today)]
  if (days.length === 0 && !good && !months && !dates.none) return null
  const later = days.slice(DAYS_AT_ONCE)
  return (
    <Section title={title} lead={dates.none?.[locale]}>
      {days.length > 0 && <Days days={days.slice(0, DAYS_AT_ONCE)} locale={locale} />}
      {good && <Group group={good} locale={locale} />}
      {months && days.length === 0 && <Group group={months} locale={locale} />}
      {days.length > 0 && (months || later.length > 0) && (
        <div className={css.folded}>
          <Accordion
            items={[
              {
                title: later.length > 0 || !months ? w.moreDates : months.title[locale],
                body: (
                  <>
                    {later.length > 0 && <Days days={later} locale={locale} />}
                    {months && <Group group={months} locale={locale} quiet={later.length === 0} />}
                  </>
                ),
              },
            ]}
          />
        </div>
      )}
      {dates.together && dates.together.date >= today && (
        <p className={css.sentence}>{dates.together.text[locale]}</p>
      )}
    </Section>
  )
}

/** "Where this comes from", folded: how it was read, what is missing, which rules are ours. */
export function Sources({
  report,
  locale,
  before,
}: PartProps & {
  /** One more thing that folds, above it. */
  before?: AccordionItem | null
}) {
  const w = COUPLE_WORDS[locale]
  const { method, pictures, leftOut, ourRules, dayNote, promise } = report.basis
  return (
    <Accordion
      items={[
        ...(before ? [before] : []),
        {
          title: w.basis,
          body: (
            <div className={css.sources}>
              <p>{method[locale]}</p>
              <p>
                {pictures?.[locale]} {report.pairName.odds.text[locale]}
              </p>
              {(leftOut.length > 0 || dayNote) && (
                <>
                  <h4>{w.leftOut}</h4>
                  {/* One missing birth time can stand here twice: for the letters and for the Moon. */}
                  {leftOut.map(({ text }) => (
                    <p key={text.en}>{text[locale]}</p>
                  ))}
                  {dayNote && <p>{dayNote[locale]}</p>}
                </>
              )}
              {ourRules.length > 0 && (
                <>
                  <h4>{w.ourRules}</h4>
                  <ul>
                    {ourRules.map((rule) => (
                      <li key={rule.en}>{rule[locale]}</li>
                    ))}
                  </ul>
                </>
              )}
              <p>{promise[locale]}</p>
            </div>
          ),
        },
      ]}
    />
  )
}

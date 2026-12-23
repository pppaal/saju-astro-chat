import Link from 'next/link'
import { birthOf, editHref } from '@/components/birth/paper/birthQuery'
import { AskCounselor } from '@/components/personal/AskCounselor'
import { birthDay, clock } from '@/components/personal/birthWords'
import { InviteFriend } from '@/components/personal/InviteFriend'
import { artOfStem } from '@/components/personal/typeArt'
import { Facts } from '@/components/site/Article'
import { buttonLook } from '@/components/site/Button'
import type { SiteLocale } from '@/components/site/links'
import { SideTitles } from '@/components/site/SideTitles'
import { SitePage } from '@/components/site/SitePage'
import { reportFacts, type Cross, type FullReportData } from '@/lib/report/facts'
import { BehindPart } from './BehindPart'
import { LivePart } from './LivePart'
import styles from './report.module.css'
import { ShortPart } from './ShortPart'
import { ThemesPart } from './ThemesPart'
import { TypePart } from './TypePart'
import { REPORT_WORDS } from './words'

export interface ReportViewProps {
  data: FullReportData
  cross: Cross
  lang: SiteLocale
  /** The address of this page: the birthday in it can be corrected, and goes along to the counselor. */
  query: string
}

/**
 * The whole report: who you are first, then your life theme by theme, then what to do with it. The
 * charts it all comes from are at the end, folded. Drawn on the server; only sharing needs a script.
 */
export function ReportView({ data, cross, lang, query }: ReportViewProps) {
  const w = REPORT_WORDS[lang]
  const { name, date, time, place, birthTimeUnknown } = data.input
  const { type, verdict, tally, themes, saju, sky, words } = reportFacts(data, cross, lang)
  return (
    <SitePage
      locale={lang}
      title={w.title}
      lead={w.lead}
      art={artOfStem(type.stem)}
      action={null}
      intro={
        <div className={styles.who}>
          <Facts
            items={[
              ...(name ? [name] : []),
              w.born(birthDay(date, lang), birthTimeUnknown ? '' : clock(time, lang)),
              ...(place ? [place] : []),
            ]}
          />
          <div className={styles.change}>
            {/* No prefetch: the address holds a birthday. */}
            <Link
              href={editHref('/integrated-report', query)}
              prefetch={false}
              className={buttonLook({ kind: 'quiet', compact: true })}
            >
              {w.change}
            </Link>
          </div>
        </div>
      }
    >
      <SideTitles>
        <TypePart locale={lang} type={type} name={name} date={date} />
        <ShortPart
          locale={lang}
          verdict={verdict}
          tally={tally}
          type={type}
          saju={saju}
          noTime={!!birthTimeUnknown}
        />
        <ThemesPart locale={lang} themes={themes} />
        <LivePart locale={lang} rows={cross.rows} />
      </SideTitles>
      <AskCounselor
        locale={lang}
        birth={birthOf(query)}
        question={w.question}
        event="integrated_report.counselor_cta"
      />
      <SideTitles>
        <BehindPart locale={lang} data={data} saju={saju} sky={sky} words={words} />
        <InviteFriend locale={lang} />
      </SideTitles>
      <p className={styles.legal}>{w.disclaimer}</p>
    </SitePage>
  )
}

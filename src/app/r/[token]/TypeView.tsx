import { FactList, type Fact } from '@/components/personal/FactList'
import { artOfEmoji } from '@/components/personal/typeArt'
import type { SiteLocale } from '@/components/site/links'
import type { ReportShareLinkPayload } from '@/lib/tarot/shareLink'
import { SharedPage } from './SharedPage'
import styles from './shared.module.css'
import { SHARED_WORDS } from './words'

/** Older links have a knife between the sentence and its sharper second half. */
const KNIFE = /\s*\u{1F52A}\s*/u

/** Somebody's type from the report: the name, what it says, and what the two systems make of it. */
export function TypeView({
  reading,
  token,
  locale,
}: {
  reading: ReportShareLinkPayload
  token: string
  locale: SiteLocale
}) {
  const { emoji, typeName, iljuLine, oneLiner, resonant, clash } = reading
  const words = SHARED_WORDS[locale].type
  const facts: Fact[] = []
  if (resonant?.length) facts.push({ label: words.agree, value: resonant.join(', ') })
  if (clash) facts.push({ label: words.differ, value: clash.category })
  return (
    <SharedPage
      locale={locale}
      kind="report"
      title={typeName}
      own={`/integrated-report?invite=${encodeURIComponent(token)}`}
      art={artOfEmoji(emoji)}
    >
      {iljuLine && <p className={styles.lead}>{iljuLine}</p>}
      {oneLiner.split(KNIFE).map((sentence) => (
        <p key={sentence}>{sentence}</p>
      ))}
      {facts.length > 0 && <FactList items={facts} />}
      {clash && (
        <div className={styles.sides}>
          <p>
            <b>{words.saju}</b> {clash.saju}
          </p>
          <p>
            <b>{words.stars}</b> {clash.astro}
          </p>
          <p className={styles.note}>{words.both}</p>
        </div>
      )}
    </SharedPage>
  )
}

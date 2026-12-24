import { twoReportsEnabled } from '@/lib/destiny/twoReports/config'
import { isYearReportEnabled } from '@/lib/destiny/yearReport/config'
import type { SiteLocale } from './links'
import { NEXT_STEPS, type NextStepTopic } from './nextSteps'
import { StepSheet, type StepSheetProps } from './StepSheet'

export interface NextStepProps extends Pick<StepSheetProps, 'also' | 'wide'> {
  topic: NextStepTopic
  locale: SiteLocale
  /** Words of this page instead of the usual sentence, when it can say more exactly why. */
  text?: string
}

/** The page about the year ahead can be switched off (then nothing may lead there), and what it sells can change. */
function onSale(topic: NextStepTopic): NextStepTopic {
  if (topic !== 'year' && topic !== 'yearReport') return topic
  if (!isYearReportEnabled()) return 'calendar'
  return twoReportsEnabled() ? 'yearReport' : topic
}

/** The one thing to do after reading. Its words are in nextSteps.ts, the same on every page. */
export function NextStep({ topic, locale, text, also, wide }: NextStepProps) {
  const step = NEXT_STEPS[onSale(topic)]
  const w = step[locale]
  return (
    <StepSheet
      title={w.title}
      text={text ?? w.text}
      button={{ href: step.href, label: w.button }}
      note={w.note}
      also={also}
      wide={wide}
    />
  )
}

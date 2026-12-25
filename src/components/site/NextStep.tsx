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

/** The one thing to do after reading. Its words are in nextSteps.ts, the same on every page. */
export function NextStep({ topic, locale, text, also, wide }: NextStepProps) {
  // The page about the year ahead can be switched off. Then nothing may lead there.
  const step = NEXT_STEPS[topic === 'year' && !isYearReportEnabled() ? 'calendar' : topic]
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

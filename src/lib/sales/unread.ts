// Counts that are not known. Every reader of the report starts from these, so a part that fails is 'unread' and never 0.
// Pure.
import {
  LABELS,
  LABEL_STEPS,
  type AnswerCounts,
  type Count,
  type Label,
  type LabelCounts,
  type PayReport,
  type SalesReport,
} from './types'

export const labelCounts = (count: Count): LabelCounts =>
  Object.fromEntries(LABEL_STEPS.map((step) => [step, count])) as LabelCounts

export const everyLabel = (count: Count): Record<Label, LabelCounts> =>
  Object.fromEntries(LABELS.map((label) => [label, labelCounts(count)])) as Record<
    Label,
    LabelCounts
  >

export const UNREAD_PAY: PayReport = {
  setup: { state: 'unread' },
  windows: { opened: 'unread', paid: 'unread', expired: 'unread', refused: 'unread' },
  pressed: 'unread',
  paidWithoutCredits: 'unread',
}
export const UNREAD_ANSWERS: AnswerCounts = { failed: 'unread', missing: 'unread' }

/** The parts of the report about ways in, paying and answers, while nobody could read them. */
export const UNREAD_PARTS: Pick<
  SalesReport,
  'labels' | 'labelDays' | 'inApp' | 'openedOutside' | 'profileLink' | 'pay' | 'answers'
> = {
  labels: everyLabel('unread'),
  labelDays: [],
  inApp: { app: labelCounts('unread'), browser: labelCounts('unread') },
  openedOutside: 'unread',
  profileLink: { kind: 'unread' },
  pay: UNREAD_PAY,
  answers: UNREAD_ANSWERS,
}

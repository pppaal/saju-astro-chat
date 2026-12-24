import { Button } from '@/components/site/Button'
import type { InLanguage } from '@/lib/destiny/twoReports/inLanguage'
import type { Answer, QuestionWords } from '@/lib/destiny/twoReports/types'
import css from './report.module.css'

type Words = InLanguage<QuestionWords>

/** The one question before the report. No answer is an answer too: nothing waits for it. */
export function AskWho({
  words,
  answer,
  opensWith,
  onAnswer,
}: {
  words: Words
  answer: Answer | null
  /** How the version starts that the first screen did not show. Read out when it appears. */
  opensWith: string | null
  onAnswer: (answer: Answer) => void
}) {
  return (
    <fieldset className={css.ask}>
      <legend>
        <h2>{words.title}</h2>
      </legend>
      {(['single', 'with', 'unsaid'] as const).map((id) => (
        <label key={id}>
          <input
            type="radio"
            name="report-for"
            value={id}
            checked={answer === id}
            onChange={() => onAnswer(id)}
          />
          <span>{words[id]}</span>
        </label>
      ))}
      <p className={css.askNote} aria-live="polite">
        {words.note}
        {opensWith && <strong>{opensWith}</strong>}
      </p>
    </fieldset>
  )
}

/** Asked only when the birth time or the city is missing: without them there is no face. */
export function AskMissing({
  words,
  onAdd,
  onSkip,
}: {
  words: Words['time']
  onAdd: () => void
  onSkip: () => void
}) {
  return (
    <div className={css.missing}>
      <p>{words.title}</p>
      <div>
        <Button kind="second" onClick={onAdd}>
          {words.add}
        </Button>
        <Button kind="quiet" onClick={onSkip}>
          {words.skip}
        </Button>
      </div>
    </div>
  )
}

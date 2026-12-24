import { Button } from '@/components/site/Button'
import type { InLanguage } from '@/lib/destiny/twoReports/inLanguage'
import type { Answer, QuestionWords } from '@/lib/destiny/twoReports/types'
import css from './report.module.css'

type Words = InLanguage<QuestionWords>

/** The one question: the first screen changes with the answer. No answer is an answer too, nothing waits for it. */
export function AskWho({
  words,
  shown,
  onAnswer,
}: {
  words: Words
  /** The version on the screen, answered or not. */
  shown: 'single' | 'with'
  onAnswer: (answer: Answer) => void
}) {
  return (
    <fieldset className={css.ask}>
      <legend>{words.title}</legend>
      {(['single', 'with'] as const).map((id) => (
        <label key={id}>
          <input
            type="radio"
            name="report-for"
            value={id}
            checked={shown === id}
            onChange={() => onAnswer(id)}
          />
          <span>{words[id]}</span>
        </label>
      ))}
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

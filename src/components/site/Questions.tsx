import { Accordion } from './Accordion'
import { Answer, answerText, type AnswerBlock } from './Answer'

export interface Question {
  /** For links that lead to one question, for example /faq#refunds. */
  id?: string
  title: string
  answer: readonly AnswerBlock[]
}

/** Questions that fold open. Closed answers are in the page too, so search engines read them all. */
export function Questions({ items }: { items: readonly Question[] }) {
  return (
    <Accordion
      items={items.map(({ id, title, answer }) => ({
        id,
        title,
        body: <Answer blocks={answer} />,
      }))}
    />
  )
}

/** The same questions for generateJsonLd({ type: 'FAQPage', faqs }): word for word what the page shows. */
export function questionsForSearch(items: readonly Question[]) {
  return items.map(({ title, answer }) => ({ question: title, answer: answerText(answer) }))
}

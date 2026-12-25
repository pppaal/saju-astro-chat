'use client'

import type { ReactNode } from 'react'
import { Button } from '@/components/site/Button'
import { Loading } from '@/components/site/Loading'
import type { SiteLocale } from '@/components/site/links'
import site from '@/components/site/site.module.css'
import { useCardLook } from '@/components/tarot/cards/CardLook'
import { inkPictureOf } from '@/lib/tarot/cardPicture'
import { readClarifierUserMessage } from '@/lib/tarot/clarifierMessage'
import { repairMojibakeText } from '@/lib/text/mojibake'
import { AnswerText, langOf } from './AnswerText'
import { ChatButton } from './ChatButton'
import { isCardAnswer } from './cardsAsAnswer'
import { useThreadScroll } from './useThreadScroll'
import { CHAT_WORDS, QUESTION_COST, type ChatKind } from './words'
import styles from './chat.module.css'

export interface ThreadMessage {
  role: 'user' | 'assistant' | 'system'
  content: string
  /** The connection broke before the answer was complete. */
  incomplete?: boolean
  /** The same, in a chat that was saved. */
  cut?: boolean
  /** What this answer was read from. */
  sources?: { saju: boolean; astro: boolean }
  /** Message about hurting oneself and its answer with the help lines (see CounselorChatMessageBase). */
  help?: 'local' | 'sent'
}

export interface ThreadProps {
  kind: ChatKind
  locale: SiteLocale
  messages: readonly ThreadMessage[]
  /** From sending a question until its answer is complete. */
  loading: boolean
  /** How often the request was repeated after a lost connection. */
  retryCount?: number
  /** The rest of a broken answer is being fetched: "Try again" waits, it would have it written twice. */
  pickingUp?: boolean
  /** What stands here before the first question. */
  start: ReactNode
  /** Questions to go on with. A tap sends one at once. */
  next: readonly string[]
  onNext: (question: string) => void
  onTryAgain: () => void
  /** Given while one more tarot card may be drawn. It is offered right after the cards were read. */
  onOneMoreCard?: () => void
}

/** The first try and two more: MAX_RETRY_ATTEMPTS in chat-constants. */
const TRIES = 3

/** The conversation: each question on a slip of paper, its answer below it like a printed page. */
export function Thread({
  kind,
  locale,
  messages,
  loading,
  retryCount = 0,
  pickingUp = false,
  start,
  next,
  onNext,
  onTryAgain,
  onOneMoreCard,
}: ThreadProps) {
  const w = CHAT_WORDS[locale]
  const turns = turnsOf(messages)
  const lastTurn = useThreadScroll(messages, loading)

  return (
    <div
      className={styles.thread}
      role="log"
      aria-label={w.thread}
      aria-live="polite"
      aria-busy={loading}
      // A long answer may have nothing in it that takes the keyboard, and still has to move with it.
      tabIndex={0}
    >
      {turns.length === 0 && !loading && start}
      {turns.map((turn, t) => {
        const last = t === turns.length - 1
        const answer = turn.answers[turn.answers.length - 1]
        const waiting = last && loading && !answer?.content
        return (
          <section key={t} ref={last ? lastTurn : undefined} className={styles.turn}>
            {turn.question && <Question text={turn.question.content} label={w.asked} />}
            {turn.answers.map((message, a) =>
              message.content ? (
                <div key={a} data-answer="">
                  <h2 className={styles.unseen}>{w.answer}</h2>
                  <AnswerText
                    text={message.content}
                    locale={locale}
                    // What broke off looks as it did while it was written: no half row, no half word.
                    writing={
                      (last && loading && message === answer) || message.incomplete || message.cut
                    }
                    withParts
                  />
                  <Source of={message.sources} kind={kind} locale={locale} />
                </div>
              ) : null
            )}
            {waiting && (
              <Loading
                locale={locale}
                label={
                  retryCount > 0
                    ? w.tryingAgain(Math.min(retryCount + 1, TRIES), TRIES)
                    : w.reading[kind]
                }
                note={w.readingTime}
              />
            )}
            {last && loading && answer?.content && (
              <span className={styles.pen} aria-hidden="true" />
            )}
            {last && !loading && (
              <>
                {answer?.incomplete && pickingUp && <Loading locale={locale} label={w.pickingUp} />}
                {answer?.incomplete && !pickingUp && (
                  <div className={styles.cutOff}>
                    <p>{w.cutOff}</p>
                    <Button kind="second" compact onClick={onTryAgain}>
                      {w.tryAgain}
                    </Button>
                  </div>
                )}
                {onOneMoreCard && isCardAnswer(answer?.content) && (
                  <div className={styles.cutOff}>
                    <Button kind="second" compact onClick={onOneMoreCard}>
                      {w.oneMoreCard}
                    </Button>
                    <p>{w.credits(QUESTION_COST[kind])}</p>
                  </div>
                )}
                {answer && next.length > 0 && (
                  <div className={styles.next}>
                    <div className={styles.nextTop}>
                      <h2 className={site.h3}>{w.next}</h2>
                      <p>{w.each(QUESTION_COST[kind])}</p>
                    </div>
                    <ul className={styles.rows}>
                      {next.map((question) => (
                        <li key={question}>
                          <ChatButton look="row" onClick={() => onNext(question)}>
                            {question}
                          </ChatButton>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            )}
          </section>
        )
      })}
      {turns.length === 0 && loading && (
        <Loading locale={locale} label={w.reading[kind]} note={w.readingTime} />
      )}
    </div>
  )
}

interface Turn {
  question?: ThreadMessage
  answers: ThreadMessage[]
}

/** A question and everything that came after it, up to the next question. */
function turnsOf(messages: readonly ThreadMessage[]): Turn[] {
  const turns: Turn[] = []
  for (const message of messages) {
    if (message.role === 'system') continue
    if (message.role === 'user') turns.push({ question: message, answers: [] })
    else if (turns.length) turns[turns.length - 1].answers.push(message)
    else turns.push({ answers: [message] })
  }
  return turns
}

/** What a visitor typed stands as it is. A card that was drawn stands as its name and its picture. */
export function Question({ text, label }: { text: string; label: string }) {
  const clean = repairMojibakeText(text).trim()
  const lang = langOf(clean)
  const card = readClarifierUserMessage(clean)
  const ink = inkPictureOf(card?.image ?? '', useCardLook())
  return (
    <div className={styles.question} data-question="" lang={lang}>
      <h2 className={styles.unseen}>{label}</h2>
      <p>{card ? CHAT_WORDS[lang].cardDrawn(card.title) : clean}</p>
      {card?.image && (
        // eslint-disable-next-line @next/next/no-img-element -- a small card picture at a known size
        <img
          src={ink?.src ?? card.image}
          alt={card.name}
          width={ink?.width ?? 132}
          height={ink?.height ?? 224}
          loading="lazy"
          className={card.isReversed ? styles.turned : undefined}
        />
      )}
    </div>
  )
}

/** Says so when an answer was read from one of the two only. */
function Source({
  of,
  kind,
  locale,
}: {
  of?: ThreadMessage['sources']
  kind: ChatKind
  locale: SiteLocale
}) {
  if (!of || of.saju === of.astro) return null
  const w = CHAT_WORDS[locale]
  const two = kind === 'compat'
  return (
    <p className={styles.source}>
      {of.saju ? (two ? w.onlySajuTwo : w.onlySaju) : two ? w.onlyAstroTwo : w.onlyAstro}
    </p>
  )
}

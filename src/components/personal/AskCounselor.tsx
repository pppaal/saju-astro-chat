'use client'

import Link from 'next/link'
import { useEffect, useId, useState } from 'react'
import { useSession } from 'next-auth/react'
import {
  buildCounselorHref,
  getStoredBirthInfo,
  type StoredBirthInfo,
} from '@/app/(main)/birthInfoStorage'
import { buttonLook } from '@/components/site/Button'
import { ArrowMark } from '@/components/site/icons'
import type { SiteLocale } from '@/components/site/links'
import { Prose } from '@/components/site/Prose'
import { COUNSELOR_DRAFT_PARAM } from '@/lib/counselor/draftParam'
import { firstQuestionsFreeLine, type CounselorSuggestion } from '@/lib/funnel/counselorSuggestions'
import { trackFunnel, type FunnelEvent } from '@/lib/metrics/trackFunnel'
import styles from './askCounselor.module.css'

const WORDS = {
  en: {
    title: 'Want to talk it through?',
    text: 'Ask the counselor in your own words. It already knows your chart, so you can start right where this page ends.',
    button: 'Ask the counselor',
    note: 'Uses credits.',
    start: 'Or start with one of these',
  },
  ko: {
    title: '더 이야기해 볼까요?',
    text: '궁금한 걸 그대로 상담사에게 물어보세요. 내 사주·별자리를 이미 알고 있어서 바로 이어서 이야기할 수 있어요.',
    button: '상담사에게 물어보기',
    note: '크레딧으로 이용해요.',
    start: '이런 질문으로 시작해 보세요',
  },
} as const

/** 'send' asks the question right away, 'prefill' only puts it into the box. */
function counselorHref(
  birth: StoredBirthInfo | null,
  question: string,
  locale: SiteLocale,
  mode: 'send' | 'prefill'
): string {
  if (birth) return buildCounselorHref(birth, question, locale, undefined, mode)
  const key = mode === 'prefill' ? COUNSELOR_DRAFT_PARAM : 'q'
  return `/destiny-counselor?lang=${locale}&${key}=${encodeURIComponent(question)}`
}

export interface AskCounselorProps {
  locale: SiteLocale
  /** Asked as soon as the chat opens. */
  question: string
  event: FunnelEvent
  /** Whose chart this page shows. Without it, the birthday kept on this device. */
  birth?: Omit<StoredBirthInfo, 'savedAt'>
  /** Up to three questions that only go into the box of the chat, for the visitor to send. */
  suggestions?: readonly CounselorSuggestion[]
  suggestionEvent?: FunnelEvent
}

/** From a free result to the counselor. The birth details go along, so the talk starts with them. */
export function AskCounselor({
  locale,
  question,
  event,
  birth,
  suggestions = [],
  suggestionEvent,
}: AskCounselorProps) {
  const w = WORDS[locale]
  const headingId = useId()
  const { status } = useSession()
  const [stored, setStored] = useState<StoredBirthInfo | null>(null)
  useEffect(() => {
    if (!birth) setStored(getStoredBirthInfo())
  }, [birth])
  const who = birth ? { ...birth, savedAt: '' } : stored
  const starts = suggestions.filter(({ text }) => text[locale]?.trim()).slice(0, 3)
  const free = status === 'unauthenticated' ? firstQuestionsFreeLine(locale) : null

  // No prefetch: the address holds birth details, and nothing is asked before somebody taps.
  return (
    <section aria-labelledby={headingId} className={styles.ask}>
      <Prose>
        <h2 id={headingId}>{w.title}</h2>
        <p>{w.text}</p>
      </Prose>
      <div>
        <Link
          href={counselorHref(who, question, locale, 'send')}
          prefetch={false}
          onClick={() => trackFunnel(event)}
          className={buttonLook({ wide: true })}
        >
          {w.button}
        </Link>
        <p className={styles.note}>
          {w.note} {free && <span data-testid="counselor-free-line">{free}</span>}
        </p>
      </div>
      {starts.length > 0 && (
        <div className={styles.starts} data-testid="counselor-suggestions">
          <p>{w.start}</p>
          <ul>
            {starts.map(({ id, text }) => (
              <li key={id}>
                <Link
                  href={counselorHref(who, text[locale], locale, 'prefill')}
                  prefetch={false}
                  onClick={suggestionEvent && (() => trackFunnel(suggestionEvent))}
                  data-suggestion-id={id}
                >
                  {text[locale]}
                  <ArrowMark />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

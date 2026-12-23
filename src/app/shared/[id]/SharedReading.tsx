'use client'

import { useEffect, useState } from 'react'
import { ERROR_WORDS } from '@/components/site/errorWords'
import { NextStep } from '@/components/site/NextStep'
import type { NextStepTopic } from '@/components/site/nextSteps'
import { Notice } from '@/components/site/Notice'
import { PageLoading } from '@/components/site/PageLoading'
import { Section } from '@/components/site/Section'
import { SitePage } from '@/components/site/SitePage'
import { useI18n } from '@/i18n/I18nProvider'
import styles from './shared.module.css'
import { SHARED_WORDS, type SharedProblem } from './words'

export interface Shared {
  type: string
  title: string
  description?: string
  /** 신년 리포트 공유만 — 판매가 열려 있나(꺼져 있으면 /2027 로 보내지 않는다). */
  ctaOpen?: boolean
}

/** What a visitor who liked it can do next. */
function nextTopic({ type, ctaOpen }: Shared): NextStepTopic {
  if (type === 'year-report' && ctaOpen === true) return 'year'
  if (type === 'tarot') return 'cards'
  if (type === 'compatibility') return 'match'
  return 'calendar'
}

async function loadShared(id: string): Promise<Shared | SharedProblem> {
  try {
    const res = await fetch(`/api/share/${id}`)
    if (res.ok) return (await res.json()) as Shared
    if (res.status === 429) return 'tooMany'
    return res.status >= 500 ? 'failed' : 'gone'
  } catch {
    return 'failed'
  }
}

interface SharedReadingProps {
  id: string
  /** What the page came with. null: the server doesn't say, so we ask from here. */
  first: Shared | SharedProblem | null
}

/** A reading somebody shared with a link. No account needed, and nothing about the person's birth. */
export function SharedReading({ id, first }: SharedReadingProps) {
  const locale = useI18n().locale === 'ko' ? 'ko' : 'en'
  const [shared, setShared] = useState(first)
  const [trying, setTrying] = useState(false)

  // Every visit asks once, which counts it. A reading that is already there stays as it is.
  useEffect(() => {
    void loadShared(id).then((answer) =>
      setShared((now) => (now && typeof now === 'object' ? now : answer))
    )
  }, [id])

  const load = async () => {
    setTrying(true)
    setShared(await loadShared(id))
    setTrying(false)
  }

  if (!shared) return <PageLoading width="text" />

  const w = SHARED_WORDS[locale]
  if (typeof shared === 'string') {
    const { again, trying: busyLabel, home } = ERROR_WORDS[locale]
    const goHome = { label: home, href: '/' }
    return (
      <SitePage locale={locale}>
        <Notice
          as="h1"
          kind={shared === 'gone' ? 'expired' : 'error'}
          locale={locale}
          {...w.problems[shared]}
          actions={
            shared === 'gone'
              ? [{ label: w.free, href: '/free' }, goHome]
              : [{ label: again, onClick: () => void load(), busy: trying, busyLabel }, goHome]
          }
        />
      </SitePage>
    )
  }

  return (
    <SitePage
      locale={locale}
      title={w.kinds[shared.type] ?? w.other}
      lead={shared.type === 'year-report' ? w.fromReport : w.from}
      width="text"
      action={null}
    >
      <Section title={shared.title}>
        {shared.description && <p className={styles.words}>{shared.description}</p>}
      </Section>
      <NextStep
        topic={nextTopic(shared)}
        locale={locale}
        also={{ href: '/free', label: w.free }}
        wide
      />
    </SitePage>
  )
}

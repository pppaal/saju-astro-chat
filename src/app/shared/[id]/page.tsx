'use client'

import { useParams } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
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

interface SharedReading {
  type: string
  title: string
  description?: string
  /** 신년 리포트 공유만 — 판매가 열려 있나(꺼져 있으면 /2027 로 보내지 않는다). */
  ctaOpen?: boolean
  /** The new yearly report is what is on sale there. The browser cannot read the switch itself. */
  newYearly?: boolean
}

/** What a visitor who liked it can do next. */
function nextTopic({ type, ctaOpen, newYearly }: SharedReading): NextStepTopic {
  if (type === 'year-report' && ctaOpen === true) return newYearly ? 'yearReport' : 'year'
  if (type === 'tarot') return 'cards'
  if (type === 'compatibility') return 'match'
  return 'calendar'
}

async function loadShared(id: string): Promise<SharedReading | SharedProblem> {
  try {
    const res = await fetch(`/api/share/${id}`)
    if (res.ok) return (await res.json()) as SharedReading
    if (res.status === 429) return 'tooMany'
    return res.status >= 500 ? 'failed' : 'gone'
  } catch {
    return 'failed'
  }
}

/** A reading somebody shared with a link. No account needed, and nothing about the person's birth. */
export default function SharedResultPage() {
  const id = String(useParams()?.id ?? '')
  const locale = useI18n().locale === 'ko' ? 'ko' : 'en'
  const [shared, setShared] = useState<SharedReading | SharedProblem | null>(null)
  const [trying, setTrying] = useState(false)

  const load = useCallback(async () => {
    setTrying(true)
    setShared(await loadShared(id))
    setTrying(false)
  }, [id])
  useEffect(() => {
    void load()
  }, [load])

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
    <SitePage locale={locale} title={w.kinds[shared.type] ?? w.other} lead={w.from} width="text">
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

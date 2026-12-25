import { Section } from '@/components/site/Section'
import site from '@/components/site/site.module.css'
import styles from '../../../reading.module.css'
import type { AdviceItem } from '../../../types'
import { READING_WORDS } from '../../../words'
import { renderWithLastSentenceHighlight } from '../../ResultsView/highlight'

interface GuidanceSectionProps {
  guidance: string | AdviceItem[]
  language: string
}

function normalizeGuidance(guidance: string | AdviceItem[]): AdviceItem[] {
  if (Array.isArray(guidance)) {
    return guidance
      .map((item) => ({
        title: (item?.title || '').trim(),
        detail: (item?.detail || '').trim(),
      }))
      .filter((item) => item.title || item.detail)
  }
  const text = guidance.trim()
  if (!text) return []
  return [{ title: '', detail: text }]
}

export function GuidanceSection({ guidance, language }: GuidanceSectionProps) {
  const items = normalizeGuidance(guidance)
  if (items.length === 0) return null
  return (
    <Section title={READING_WORDS[language === 'ko' ? 'ko' : 'en'].results.advice}>
      <div className={styles.advice}>
        {items.map((item, i) => (
          <div key={i}>
            {item.title && <h3 className={site.h3}>{item.title}</h3>}
            {item.detail && (
              <p className={styles.reading}>{renderWithLastSentenceHighlight(item.detail)}</p>
            )}
          </div>
        ))}
      </div>
    </Section>
  )
}

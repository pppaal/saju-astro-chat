'use client'

import type { SiteLocale } from '@/components/site/links'
import { Notice } from '@/components/site/Notice'
import { Section } from '@/components/site/Section'
import { SideTitles } from '@/components/site/SideTitles'
import { useLoginModal } from '@/contexts/LoginModalContext'
import { fullDay } from './days'
import { ReadingRows, type ReadingRowsProps } from './ReadingRows'
import type { SavedReadings } from './useSavedReadings'
import { HISTORY_WORDS } from './words'

interface NotLoadedProps extends Pick<ReadingRowsProps, 'onOpen' | 'onDelete'> {
  saved: SavedReadings
  locale: SiteLocale
}

/** Signed out, or no answer: says so instead of "no readings", and shows what this browser has. */
export function NotLoaded({ saved, locale, onOpen, onDelete }: NotLoadedProps) {
  const { signedOut, failed, onDevice, daily } = HISTORY_WORDS[locale]
  const { showLogin } = useLoginModal()
  return (
    <>
      {saved.state === 'signedOut' ? (
        <Notice
          kind="noAccess"
          locale={locale}
          title={signedOut.title}
          text={signedOut.text}
          actions={[
            { label: signedOut.button, onClick: () => showLogin('/tarot/history') },
            { label: daily, href: '/tarot/daily' },
          ]}
        />
      ) : (
        <Notice
          kind="error"
          locale={locale}
          title={failed.title}
          text={failed.text}
          actions={[{ label: failed.button, onClick: saved.reload }]}
        />
      )}
      {saved.readings.length > 0 && (
        <SideTitles>
          <Section title={onDevice.title} lead={onDevice.text}>
            <ReadingRows
              readings={saved.readings}
              locale={locale}
              dayOf={(timestamp) => fullDay(timestamp, locale)}
              onOpen={onOpen}
              onDelete={onDelete}
            />
          </Section>
        </SideTitles>
      )}
    </>
  )
}

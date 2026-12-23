'use client'

import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { lazyWindow, LoadPageAgain } from '@/components/site/lazyWindow'
import type { SiteLocale } from '@/components/site/links'
import { Loading } from '@/components/site/Loading'
import { useToast } from '@/components/site/Toast'
import { useDialog } from '@/components/site/useDialog'
import { storeReadingRestorePayload, type SavedTarotReading } from './historyClientUtils'
import styles from './history.module.css'
import { NotLoaded } from './NotLoaded'
import { OpenReading } from './OpenReading'
import { ReadingList } from './ReadingList'
import { rowId } from './ReadingRows'
import { readingTitle } from './readingWords'
import type { ShareReadingProps } from './ShareReading'
import { useOpenReading } from './useOpenReading'
import { useSavedReadings } from './useSavedReadings'
import { HISTORY_WORDS } from './words'

const ShareWindow = lazyWindow<ShareReadingProps>(() => import('./ShareReading'), LoadPageAgain)

/** The saved readings. An open one takes the place of the list, which waits as it was left. */
export default function TarotHistoryClient({ locale }: { locale: SiteLocale }) {
  const words = HISTORY_WORDS[locale]
  const router = useRouter()
  const { success, error } = useToast()
  const { ask, dialog } = useDialog(locale)
  const saved = useSavedReadings(
    useCallback((readings) => success(words.moved(readings)), [success, words])
  )
  const { openId, open, close } = useOpenReading()
  const opened = saved.readings.find(({ id }) => id === openId)
  const [sharing, setSharing] = useState(false)

  // From a new tab, or back from another page: it may be one of the older readings.
  const { hasMore, moreFailed, loadMore } = saved
  const fetching = Boolean(openId && !opened && hasMore && !moreFailed)
  useEffect(() => {
    if (fetching) void loadMore()
  }, [fetching, loadMore])

  // Back in the list: at the same place, with the keyboard on the row that was open.
  const left = useRef<{ row: string; scroll: number } | null>(null)
  useLayoutEffect(() => {
    if (opened || !left.current) return
    window.scrollTo(0, left.current.scroll)
    document.getElementById(left.current.row)?.focus({ preventScroll: true })
    left.current = null
  }, [opened])

  const openReading = (reading: SavedTarotReading) => {
    left.current = { row: rowId(reading), scroll: window.scrollY }
    setSharing(false)
    open(reading.id)
  }

  const askMore = (reading: SavedTarotReading) => {
    const params = new URLSearchParams()
    const question = reading.question.trim()
    if (question) params.set('question', question)
    const restoreKey = storeReadingRestorePayload(reading)
    if (restoreKey) params.set('restoreKey', restoreKey)
    router.push(`/tarot/${reading.categoryId}/${reading.spreadId}?${params.toString()}`)
  }

  const deleteReading = async (reading: SavedTarotReading) => {
    const { title, text, yes, no, done, failed } = words.remove
    const sure = await ask({ title, text: text(readingTitle(reading, locale)), yes, no })
    if (!sure) return
    if (!(await saved.remove(reading))) return error(failed)
    success(done)
    if (opened) close()
  }

  const rows = { saved, locale, onOpen: openReading, onDelete: deleteReading }
  return (
    <>
      <div hidden={Boolean(opened)} className={styles.list}>
        {saved.state === 'loading' || fetching ? (
          <div className={styles.waiting}>
            <Loading locale={locale} label={words.loading} />
          </div>
        ) : saved.state === 'ready' ? (
          <ReadingList {...rows} />
        ) : (
          <NotLoaded {...rows} />
        )}
      </div>
      {opened && (
        <OpenReading
          reading={opened}
          locale={locale}
          onBack={close}
          onAskMore={() => askMore(opened)}
          onShare={() => setSharing(true)}
          onDelete={() => void deleteReading(opened)}
        />
      )}
      {opened && sharing && (
        <ShareWindow reading={opened} locale={locale} onClose={() => setSharing(false)} />
      )}
      {dialog}
    </>
  )
}

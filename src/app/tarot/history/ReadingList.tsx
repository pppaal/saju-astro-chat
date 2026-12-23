'use client'

import { useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/site/Button'
import { TextField } from '@/components/site/Field'
import type { SiteLocale } from '@/components/site/links'
import { Notice } from '@/components/site/Notice'
import { Section } from '@/components/site/Section'
import { SideTitles } from '@/components/site/SideTitles'
import { byMonth, shortDay } from './days'
import styles from './history.module.css'
import { MostDrawn } from './MostDrawn'
import { ReadingRows, type ReadingRowsProps } from './ReadingRows'
import { matches } from './readingWords'
import type { SavedReadings } from './useSavedReadings'
import { HISTORY_WORDS } from './words'

/** With fewer readings than this, one look finds them all: nothing to search or to sort. */
const SEARCH_FROM = 5

export interface ReadingListProps extends Pick<ReadingRowsProps, 'onOpen' | 'onDelete'> {
  saved: SavedReadings
  locale: SiteLocale
}

/** The readings of the account, month by month, with a search over all of them. */
export function ReadingList({ saved, locale, onOpen, onDelete }: ReadingListProps) {
  const words = HISTORY_WORDS[locale]
  const { find } = words
  const { readings, hasMore, loadingMore, moreFailed, loadMore } = saved
  const [typed, setTyped] = useState('')
  const [oldestFirst, setOldestFirst] = useState(false)
  const search = typed.trim()

  const found = useMemo(() => {
    const list = search ? readings.filter((reading) => matches(reading, search)) : [...readings]
    return list.sort((a, b) => (oldestFirst ? 1 : -1) * (a.timestamp - b.timestamp))
  }, [readings, search, oldestFirst])

  // The answer to a search, and the oldest one, are only right once every reading is here.
  const gettingAll = Boolean(search || oldestFirst) && hasMore && !moreFailed
  useEffect(() => {
    if (gettingAll) void loadMore()
  }, [gettingAll, loadMore])

  if (readings.length === 0) {
    return (
      <Notice
        kind="empty"
        locale={locale}
        title={words.empty.title}
        text={words.empty.text}
        actions={[
          { label: words.start, href: '/tarot' },
          { label: words.daily, href: '/tarot/daily' },
        ]}
      />
    )
  }

  const count = search ? find.found(found.length, search) : find.count(readings.length, hasMore)
  return (
    <>
      {(readings.length >= SEARCH_FROM || typed || oldestFirst) && (
        <div className={styles.find}>
          <TextField
            type="search"
            label={find.label}
            placeholder={find.example}
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
          />
          <div className={styles.count}>
            <p role="status">{gettingAll ? find.looking : count}</p>
            {found.length > 1 && (
              <Button kind="quiet" onClick={() => setOldestFirst(!oldestFirst)}>
                {oldestFirst ? find.newestFirst : find.oldestFirst}
              </Button>
            )}
          </div>
        </div>
      )}

      {found.length > 0 ? (
        <SideTitles>
          {byMonth(found, locale).map((month) => (
            <Section key={month.title} title={month.title}>
              <ReadingRows
                readings={month.readings}
                locale={locale}
                dayOf={(timestamp) => shortDay(timestamp, locale)}
                onOpen={onOpen}
                onDelete={onDelete}
              />
            </Section>
          ))}
        </SideTitles>
      ) : (
        !gettingAll && (
          <div className={styles.nothing}>
            <Notice
              kind="notFound"
              locale={locale}
              title={find.none}
              text={find.noneText}
              actions={[{ label: find.all, onClick: () => setTyped('') }]}
            />
          </div>
        )
      )}

      {hasMore && (
        <div className={styles.more}>
          <Button
            kind="second"
            onClick={() => void loadMore()}
            busy={loadingMore}
            busyLabel={find.moreBusy}
          >
            {find.more}
          </Button>
          {moreFailed && <p role="alert">{find.moreFailed}</p>}
        </div>
      )}

      {!search && (
        <SideTitles>
          <MostDrawn
            readings={readings}
            hasMore={hasMore}
            locale={locale}
            onChoose={(card) => {
              setTyped(card)
              window.scrollTo(0, 0)
            }}
          />
        </SideTitles>
      )}
    </>
  )
}

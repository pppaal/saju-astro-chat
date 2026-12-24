'use client'

import dynamic from 'next/dynamic'
import { Suspense } from 'react'
import { ERROR_WORDS } from './errorWords'
import type { NoticeProps } from './Notice'
import type { NoticeScreenProps } from './NoticeScreen'
import { PlainScreen } from './PlainScreen'

// Every page of the site carries its error and "not found" screens along. So this part stays tiny and
// fetches the drawn screen (header, footer, fonts, art) only when somebody really gets to see it.

/** Says the same without the drawing: no connection, a slow one, or a file that a new release took away. */
function Plain({
  kind,
  locale,
  title,
  text,
  code,
  late,
}: Pick<NoticeScreenProps, 'kind' | 'locale' | 'title' | 'text' | 'code'> & { late?: boolean }) {
  const words = kind === 'notFound' ? ERROR_WORDS[locale].notFound : ERROR_WORDS[locale]
  return (
    <PlainScreen
      locale={locale}
      title={title ?? words.title}
      text={text ?? words.text}
      code={code}
      late={late}
    />
  )
}

const Screen = dynamic<NoticeScreenProps>(() =>
  import('./NoticeScreen').catch(() => ({ default: Plain }))
)

/**
 * A whole page that says one thing: an error, a page that isn't there, a link that has run out.
 * Without actions it leads home, and to the whole list when the address is below one.
 */
export function NoticePage(props: Omit<NoticeScreenProps, 'as' | 'sheet'>) {
  return (
    <Suspense fallback={<Plain {...props} late />}>
      <Screen {...props} />
    </Suspense>
  )
}

/** The same inside a page that still has the old look. Goes when the last old page is converted. */
export function NoticeSheet(props: NoticeProps) {
  return (
    <Suspense>
      <Screen {...props} sheet />
    </Suspense>
  )
}

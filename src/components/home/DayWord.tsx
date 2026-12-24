'use client'

import { useHome } from './HomeFace'
import { homeDate } from './words'

/** "Tuesday, Jan 5". The server's guess at the visitor's date, put right by the device before the paint. */
export function DayWord() {
  const { day, locale } = useHome()
  return <>{homeDate(day, locale)}</>
}

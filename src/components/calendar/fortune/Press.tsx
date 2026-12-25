/**
 * What can be pressed here without looking like a button: a day, the today card, a line of words.
 * Real buttons come from components/site/Button.
 */
import type { ButtonHTMLAttributes } from 'react'
import { cx } from './calendarView'
import styles from './FortuneCalendar.module.css'

export function Press({ className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button {...rest} type="button" className={cx(styles.press, className)} />
}

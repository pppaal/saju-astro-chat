import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { ArrowMark, DownMark } from '@/components/site/icons'
import styles from './chat.module.css'

interface ChatButtonProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'className' | 'style' | 'type' | 'children'
> {
  /** row: a question to ask, or a place to go. line: a few words that open more. */
  look: 'row' | 'line'
  children: ReactNode
  /** A second, smaller line. */
  note?: string
}

/** The two buttons a conversation needs beside the shared ones: a whole row, and a line of words. */
export function ChatButton({ look, children, note, ...rest }: ChatButtonProps) {
  return (
    <button {...rest} type="button" className={look === 'row' ? styles.row : styles.line}>
      <span>
        {children}
        {note && <small>{note}</small>}
      </span>
      {look === 'row' ? <ArrowMark /> : <DownMark />}
    </button>
  )
}

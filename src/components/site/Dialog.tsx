'use client'

import { useId, type ReactNode } from 'react'
import { IconButton } from './Button'
import { CloseMark } from './icons'
import { Overlay } from './Overlay'
import styles from './site.module.css'

export { useDialog, type Message, type Question } from './useDialog'

export interface DialogProps {
  title: string
  /** What happened or what is asked. A screen reader reads it out together with the title. */
  text?: ReactNode
  /** Anything more: fields, boxes to tick, a list. Read out as a whole only when there is no `text`. */
  children?: ReactNode
  /** One or two <Button>s. The safe choice comes last and is 'second' or 'quiet'. */
  actions: ReactNode
  /** Escape, or a tap beside the sheet. Must mean "do nothing". */
  onClose: () => void
  /** Also puts a cross into the corner, with these words for a screen reader. */
  cross?: string
  /** Only when its words are in another language than the page. */
  lang?: string
  /** For a long text or pictures side by side, where the screen has the room. */
  wide?: boolean
}

/** A small sheet that asks or tells one thing. Render it only while it is open. */
export function Dialog({
  title,
  text,
  children,
  actions,
  onClose,
  cross,
  lang,
  wide,
}: DialogProps) {
  const id = useId()
  return (
    <Overlay
      place="middle"
      labelledBy={`${id}-title`}
      describedBy={text || children ? `${id}-text` : undefined}
      lang={lang}
      wide={wide}
      onClose={onClose}
    >
      {cross && (
        <div className={styles.dialogCross}>
          <IconButton label={cross} onClick={onClose}>
            <CloseMark />
          </IconButton>
        </div>
      )}
      <h2 id={`${id}-title`} className={styles.h3}>
        {title}
      </h2>
      {text && (
        <p id={`${id}-text`} className={styles.dialogText}>
          {text}
        </p>
      )}
      {children && (
        <div id={text ? undefined : `${id}-text`} className={styles.dialogText}>
          {children}
        </div>
      )}
      <div className={styles.actions}>{actions}</div>
    </Overlay>
  )
}

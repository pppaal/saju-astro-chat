'use client'

import { useId } from 'react'
import { Button } from '@/components/site/Button'
import { Dialog } from '@/components/site/Dialog'
import { CardBack } from './cards/CardBack'
import styles from './choice.module.css'

export interface Choice {
  id: string
  label: string
  note?: string
  /** The back of a card. With one, the choices stand side by side. */
  picture?: string
}

interface ChoiceListProps {
  title: string
  choices: readonly Choice[]
  value: string
  onPick: (id: string) => void
}

interface ChoiceWindowProps extends ChoiceListProps {
  done: string
  onClose: () => void
}

/** A sheet with one thing to choose. The choice counts at once; the button and Escape only leave. */
export function ChoiceWindow({ done, onClose, ...list }: ChoiceWindowProps) {
  return (
    <Dialog
      title={list.title}
      onClose={onClose}
      actions={<Button onClick={onClose}>{done}</Button>}
    >
      <ChoiceList {...list} />
    </Dialog>
  )
}

/** The list alone, for a page that asks the same question. The title is only for a screen reader. */
export function ChoiceList({ title, choices, value, onPick }: ChoiceListProps) {
  const group = useId()
  return (
    <fieldset className={choices[0]?.picture ? styles.pictures : styles.lines}>
      <legend className={styles.hidden}>{title}</legend>
      {choices.map(({ id, label, note, picture }) => (
        <label key={id}>
          <input
            type="radio"
            name={group}
            value={id}
            checked={id === value}
            onChange={() => onPick(id)}
          />
          {picture && <CardBack src={picture} width={112} />}
          <span>
            {label}
            {note && <small>{note}</small>}
          </span>
        </label>
      ))}
    </fieldset>
  )
}

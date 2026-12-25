import { useId, type ComponentProps, type ReactNode } from 'react'
import { CheckMark, DownMark } from './icons'
import styles from './Field.module.css'

interface FieldWords {
  /** Stands above the field and stays there while somebody types. */
  label: string
  /** One line under the field. */
  hint?: string
  /** What is wrong, in plain words. Takes the place of the hint and is read out at once. */
  error?: string
}

type Native<Tag extends 'input' | 'select' | 'textarea'> = Omit<
  ComponentProps<Tag>,
  'className' | 'style'
>

function Field({
  id,
  label,
  hint,
  error,
  children,
}: FieldWords & { id: string; children: ReactNode }) {
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      {children}
      {error ? (
        <p id={`${id}-note`} role="alert" className={styles.error}>
          {error}
        </p>
      ) : (
        hint && <p id={`${id}-note`}>{hint}</p>
      )}
    </div>
  )
}

const joined = (id: string, { hint, error }: Pick<FieldWords, 'hint' | 'error'>) => ({
  id,
  'aria-invalid': error ? true : undefined,
  'aria-describedby': hint || error ? `${id}-note` : undefined,
})

/** One line to type in. */
export function TextField({ label, hint, error, id, ...native }: FieldWords & Native<'input'>) {
  const made = useId()
  const own = joined(id ?? made, { hint, error })
  return (
    <Field id={own.id} label={label} hint={hint} error={error}>
      <input type="text" {...native} {...own} />
    </Field>
  )
}

/** Several lines to type in. It grows with the words where the browser can do that. */
export function TextBoxField({
  label,
  hint,
  error,
  id,
  ...native
}: FieldWords & Native<'textarea'>) {
  const made = useId()
  const own = joined(id ?? made, { hint, error })
  return (
    <Field id={own.id} label={label} hint={hint} error={error}>
      <textarea rows={3} {...native} {...own} />
    </Field>
  )
}

/** One choice out of a list, with the phone's own picker. The options are the children. */
export function SelectField({
  label,
  hint,
  error,
  id,
  children,
  ...native
}: FieldWords & Native<'select'>) {
  const made = useId()
  const own = joined(id ?? made, { hint, error })
  return (
    <Field id={own.id} label={label} hint={hint} error={error}>
      <span className={styles.select}>
        <select {...native} {...own}>
          {children}
        </select>
        <DownMark />
      </span>
    </Field>
  )
}

/** A box to tick, with its words beside it. A tap anywhere on the row ticks it. */
export function TickField({ children, ...native }: Omit<Native<'input'>, 'type'>) {
  return (
    <label className={styles.tick}>
      <input type="checkbox" {...native} />
      <CheckMark />
      <span>{children}</span>
    </label>
  )
}

/** Fields side by side, as many as fit. */
export function FieldRow({ children }: { children: ReactNode }) {
  return <div className={styles.row}>{children}</div>
}

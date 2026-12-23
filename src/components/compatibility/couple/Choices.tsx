import { useId, type ReactNode } from 'react'
import field from '@/components/site/Field.module.css'
import { CheckMark } from '@/components/site/icons'
import css from './form.module.css'

export interface ChoicesProps<Value extends string> {
  /** The question. */
  label: string
  /** For screen readers only: the headline above already asks it. */
  quietLabel?: boolean
  options: readonly { value: Value; label: string }[]
  /** Null: nothing is chosen yet. */
  value: Value | null
  onChange: (value: Value) => void
  error?: string
  /** On the first choice, so that the page can put the focus there. */
  id?: string
}

/** One question with two to four short answers, one tap. Real radio buttons under the paper look. */
export function Choices<Value extends string>({
  label,
  quietLabel = false,
  options,
  value,
  onChange,
  error,
  id: given,
}: ChoicesProps<Value>) {
  const made = useId()
  const id = given ?? made
  return (
    <fieldset
      className={css.choices}
      aria-describedby={error ? `${id}-note` : undefined}
      aria-invalid={error ? true : undefined}
    >
      <legend className={quietLabel ? css.onlyRead : undefined}>{label}</legend>
      <div>
        {options.map((option, i) => (
          <label key={option.value}>
            <input
              type="radio"
              id={i === 0 ? id : undefined}
              name={id}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
            />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
      {error && (
        <p id={`${id}-note`} role="alert" className={field.error}>
          {error}
        </p>
      )}
    </fieldset>
  )
}

/** A box to tick with words beside it. A tap anywhere on the words ticks it, too. */
export function Tick({
  checked,
  onChange,
  children,
  note,
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  children: ReactNode
  note?: string
}) {
  return (
    <label className={css.tick}>
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <CheckMark />
      <span>
        {children}
        {note && <small>{note}</small>}
      </span>
    </label>
  )
}

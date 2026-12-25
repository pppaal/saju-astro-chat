import Link from 'next/link'
import type { ButtonHTMLAttributes, MouseEvent, ReactNode, Ref } from 'react'
import { SmartLink } from './SmartLink'
import styles from './site.module.css'

/** main: the one thing to do here. second: the other choice. quiet: a small way out. */
export type ButtonKind = 'main' | 'second' | 'quiet'

interface ButtonLook {
  /** Default 'main'. At most one main button per screen. */
  kind?: ButtonKind
  /** As wide as the space it stands in. */
  wide?: boolean
  /** Lower and with less room at the sides, for a header or a row. */
  compact?: boolean
  children: ReactNode
}

const KIND: Record<ButtonKind, string> = {
  main: styles.buttonMain,
  second: styles.buttonSecond,
  quiet: styles.buttonQuiet,
}

/** The class names alone, for the sign-in panel, which the old screens dress in their own way. */
export function buttonLook({ kind = 'main', wide, compact }: Omit<ButtonLook, 'children'>): string {
  return [styles.button, KIND[kind], wide && styles.buttonWide, compact && styles.buttonCompact]
    .filter(Boolean)
    .join(' ')
}

export interface ButtonProps
  extends
    ButtonLook,
    Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'style' | 'children'> {
  /**
   * Work is running: the button can't be pressed and shows busyLabel. It keeps the keyboard focus,
   * which a disabled button would lose, so it says aria-disabled instead.
   */
  busy?: boolean
  busyLabel?: string
  ref?: Ref<HTMLButtonElement>
}

/** Pressing it again does nothing, and does not send its form a second time. */
const stay = (event: MouseEvent) => event.preventDefault()

export function Button({
  kind,
  wide,
  compact,
  busy = false,
  busyLabel,
  type = 'button',
  onClick,
  children,
  'aria-disabled': ariaDisabled,
  ...rest
}: ButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      aria-disabled={busy || ariaDisabled}
      aria-busy={busy || undefined}
      onClick={busy ? stay : onClick}
      className={buttonLook({ kind, wide, compact })}
    >
      {busy && busyLabel ? busyLabel : children}
    </button>
  )
}

/** Only a pen mark, for "menu" and "close". The label is what a screen reader says. */
export function IconButton({
  label,
  children,
  ...rest
}: { label: string; children: ReactNode } & Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'className' | 'style' | 'type' | 'aria-label'
>) {
  return (
    <button {...rest} type="button" aria-label={label} className={styles.iconButton}>
      {children}
    </button>
  )
}

/** The same mark, going somewhere: the way back to another page. */
export function IconLink(props: { label: string; href: string; children: ReactNode }) {
  return (
    <Link href={props.href} aria-label={props.label} className={styles.iconButton}>
      {props.children}
    </Link>
  )
}

export interface ButtonLinkProps extends ButtonLook {
  /** '/path' stays in the app; 'https:', 'mailto:' and '#' are plain links. */
  href: string
  newTab?: boolean
  onClick?: () => void
}

/** Looks like a button, goes somewhere. */
export function ButtonLink({ kind, wide, compact, children, ...link }: ButtonLinkProps) {
  return (
    <SmartLink {...link} className={buttonLook({ kind, wide, compact })}>
      {children}
    </SmartLink>
  )
}

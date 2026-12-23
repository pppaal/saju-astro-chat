'use client'

import GoogleLoginPanel, { type GoogleLoginPanelProps } from '@/components/auth/GoogleLoginPanel'
import type { LoginLook } from '@/components/auth/loginLooks'
import { buttonLook } from './Button'
import field from './Field.module.css'
import styles from './SignIn.module.css'
import site from './site.module.css'

const PAPER: LoginLook = {
  panel: styles.panel,
  error: styles.problem,
  warning: `${site.card} ${styles.note}`,
  warningTitle: styles.noteTitle,
  warningText: styles.noteText,
  warningButton: buttonLook({ kind: 'second', compact: true }),
  terms: `${field.tick} ${styles.terms}`,
  termsMissed: `${field.tick} ${styles.terms} ${styles.missed}`,
  termsInput: '',
  box: styles.box,
  boxTicked: styles.box,
  boxMissed: styles.box,
  tick: 'currentColor',
  termsText: '',
  link: site.textLink,
  termsNote: styles.termsNote,
  or: styles.or,
  orLine: styles.line,
  google: `${buttonLook({ kind: 'second', wide: true })} ${styles.provider}`,
  googleSecond: `${buttonLook({ kind: 'second', wide: true })} ${styles.provider}`,
  kakao: `${buttonLook({ kind: 'second', wide: true })} ${styles.provider}`,
  form: styles.panel,
  field: field.field,
  label: '',
  input: '',
  codeInput: styles.code,
  hint: styles.hint,
  send: buttonLook({ wide: true }),
  open: `${buttonLook({ kind: 'second', wide: true })} ${styles.provider}`,
  smallRow: styles.row,
  small: buttonLook({ kind: 'quiet' }),
}

/**
 * Everything it takes to sign in: the terms to tick, Google, and a code by email where that is
 * switched on. It brings no title of its own: the page or window around it says why to sign in.
 */
export function SignIn(props: Omit<GoogleLoginPanelProps, 'look' | 'variant' | 'className'>) {
  return <GoogleLoginPanel {...props} look={PAPER} />
}

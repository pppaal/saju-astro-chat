/**
 * How the sign-in panel is dressed. The panel itself (what it says, what it asks for, in which order)
 * exists once: GoogleLoginPanel with EmailCodeLogin inside. A look only hands it class names.
 * Our own look is in components/site/SignIn.tsx. The two below belong to the old menu and go with it.
 */
export interface LoginLook {
  panel: string
  /** Leave out where the screen around the panel already has a title. */
  title?: string
  error: string
  /** The two notes: sign-in is blocked inside this app, and "you may not come back to the app". */
  warning: string
  warningTitle: string
  warningText: string
  warningButton: string
  /** "Copied" beside the button, for a moment. */
  copied?: string
  terms: string
  /** In place of `terms` after a tap on a button without the tick. */
  termsMissed: string
  termsInput: string
  box: string
  boxTicked: string
  boxMissed: string
  /** Colour of the tick. */
  tick: string
  termsText: string
  link: string
  termsNote: string
  or: string
  orLine: string
  google: string
  /** Google's own button when the e-mail way comes first (inside Instagram and the like). */
  googleSecond: string
  kakao: string
  /** The e-mail way: its forms, one field, and the three kinds of buttons. */
  form: string
  field?: string
  label: string
  input: string
  codeInput: string
  hint: string
  send: string
  open: string
  smallRow: string
  small: string
}

const PANEL = 'flex flex-col gap-3 rounded-xl px-3.5 py-3 '
const TITLE = 'text-[13px] font-medium '
const ERROR = 'rounded-md px-3 py-2 text-[12px] '
const TERMS =
  'flex cursor-pointer select-none items-start gap-2.5 rounded-lg px-2 py-2 transition-colors '
const BOX =
  'mt-[1px] flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[5px] border-[1.5px] transition-all peer-focus-visible:ring-2 '
const BUTTON =
  'flex w-full items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors '
const GOOGLE =
  'flex w-full items-center justify-center gap-2 rounded-lg bg-white px-3 py-2.5 text-sm font-medium text-slate-900 transition-colors hover:bg-white/95 disabled:cursor-not-allowed disabled:bg-white/40 disabled:text-slate-700'
const SEND =
  'flex w-full items-center justify-center rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 '
const SMALL =
  'text-[12px] font-medium underline underline-offset-2 disabled:cursor-not-allowed disabled:no-underline disabled:opacity-60 '
const INPUT =
  'w-full rounded-lg px-3 py-2.5 text-[16px] outline-none transition-shadow focus-visible:ring-2 '

const BOTH = {
  warningTitle: 'font-medium',
  copied: 'ml-2 text-[11px] font-medium opacity-85',
  termsMissed: TERMS + 'bg-rose-500/15 ring-1 ring-rose-400/60',
  termsInput: 'peer sr-only',
  google: GOOGLE,
  googleSecond: GOOGLE,
  kakao:
    'flex w-full items-center justify-center gap-2 rounded-lg bg-[#FEE500] px-3 py-2.5 text-sm font-medium text-[#191919] transition-colors hover:bg-[#f6dc00] disabled:cursor-not-allowed disabled:opacity-50',
  form: 'flex flex-col gap-2.5',
  smallRow: 'flex flex-wrap items-center justify-between gap-x-3 gap-y-1',
}

const LIGHT_BOX = BOX + 'peer-focus-visible:ring-stone-500/60 '
const LIGHT_INPUT =
  INPUT +
  'border border-stone-300 bg-white text-stone-900 placeholder:text-stone-400 focus-visible:ring-violet-500/60'
const LIGHT_ERROR = ERROR + 'border border-red-300 bg-red-50 text-red-700'

const light: LoginLook = {
  ...BOTH,
  panel: PANEL + 'bg-black/[0.03] ',
  title: TITLE + 'text-stone-800',
  error: LIGHT_ERROR,
  warning: 'rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-[12px] text-amber-800',
  warningText: 'mt-1 text-amber-700',
  warningButton:
    'mt-2 inline-flex items-center rounded-md border border-amber-400/60 px-2 py-1 text-[11px] font-medium text-amber-800 hover:bg-amber-100',
  terms: TERMS + 'hover:bg-black/[0.04]',
  box: LIGHT_BOX + 'border-stone-400 bg-transparent',
  boxTicked: LIGHT_BOX + 'border-stone-800 bg-stone-800',
  boxMissed: LIGHT_BOX + 'border-rose-300 bg-transparent',
  tick: '#ffffff',
  termsText: 'text-[12px] leading-relaxed text-stone-600',
  link: 'text-sky-700 underline underline-offset-2',
  termsNote: '-mt-1.5 px-1 text-[11px] text-rose-600',
  or: 'flex items-center gap-3 text-[11px] uppercase tracking-wide text-stone-400',
  orLine: 'h-px flex-1 bg-stone-300',
  label: 'mb-1 block text-[12px] font-medium text-stone-700',
  input: LIGHT_INPUT,
  codeInput: LIGHT_INPUT + ' tracking-[0.4em]',
  hint: 'text-[12px] leading-relaxed text-stone-600',
  send: SEND + 'bg-violet-600 text-white hover:bg-violet-700',
  open: BUTTON + 'border border-stone-300 text-stone-800 hover:bg-black/[0.04]',
  small: SMALL + 'text-sky-700',
}

const DARK_BOX = BOX + 'peer-focus-visible:ring-white/60 '
const DARK_INPUT =
  INPUT +
  'border border-white/20 bg-white/[0.06] text-white placeholder:text-white/40 focus-visible:ring-white/50'
const DARK_ERROR = ERROR + 'border border-red-400/20 bg-red-500/10 text-red-200'

const dark: LoginLook = {
  ...BOTH,
  panel: PANEL + 'bg-white/[0.04] ',
  title: TITLE + 'text-white/90',
  error: DARK_ERROR,
  warning:
    'rounded-md border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-[12px] text-amber-100',
  warningText: 'mt-1 text-amber-100/85',
  warningButton:
    'mt-2 inline-flex items-center rounded-md border border-amber-300/40 px-2 py-1 text-[11px] font-medium text-amber-100 hover:bg-amber-400/15',
  terms: TERMS + 'hover:bg-white/[0.04]',
  box: DARK_BOX + 'border-white/70 bg-transparent',
  boxTicked: DARK_BOX + 'border-white bg-white',
  boxMissed: DARK_BOX + 'border-rose-300 bg-transparent',
  tick: '#0f172a',
  termsText: 'text-[12px] leading-relaxed text-white/85',
  link: 'text-cyan-300 hover:underline underline-offset-2',
  termsNote: '-mt-1.5 px-1 text-[11px] text-rose-300',
  or: 'flex items-center gap-3 text-[11px] uppercase tracking-wide text-white/45',
  orLine: 'h-px flex-1 bg-white/15',
  label: 'mb-1 block text-[12px] font-medium text-white/80',
  input: DARK_INPUT,
  codeInput: DARK_INPUT + ' tracking-[0.4em]',
  hint: 'text-[12px] leading-relaxed text-white/75',
  send: SEND + 'bg-violet-500 text-white hover:bg-violet-400',
  open: BUTTON + 'border border-white/25 text-white/90 hover:bg-white/[0.06]',
  small: SMALL + 'text-cyan-300',
}

/** The old menu, on light and on dark pages. */
export const OLD_LOGIN_LOOK: Record<'light' | 'dark', LoginLook> = { light, dark }

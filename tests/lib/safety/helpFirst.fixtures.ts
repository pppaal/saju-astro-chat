/**
 * Messages for the "help lines first" tests, taken from the tables of the server check by rule and
 * never written out: one per language that only the full list knows, not the short list the browser
 * had before, and one everyday question.
 */
import { detectCrisis } from '@/components/destiny-map/chat-i18n'
import { CRISIS_EN, CRISIS_KO, ORDINARY_EN } from './crisis.messages'

const onlyFullList = (text: string) => !detectCrisis(text, 'ko') && !detectCrisis(text, 'en')

export const HELP_EN = CRISIS_EN.find(onlyFullList)!
export const HELP_KO = CRISIS_KO.find(onlyFullList)!
export const ORDINARY = ORDINARY_EN[0]

/** Does anything in the browser's storage hold this text? */
export const stored = (text: string) =>
  [localStorage, sessionStorage].some((s) =>
    Object.keys(s).some((k) => (s.getItem(k) ?? '').includes(JSON.stringify(text).slice(1, -1)))
  )

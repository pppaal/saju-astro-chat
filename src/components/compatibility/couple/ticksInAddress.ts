/**
 * What somebody ticked, in the part of the link after "#": "#t=1011", one digit per line in page
 * order. A browser keeps that part to itself, so our server never gets it and stores nothing new.
 */
import type { Line } from '@/lib/compatibility/coupleReport/types'
import { keepTheirTicks, readTheirTicks } from './storage'

/** Only which line it is counts here. */
type Numbered = Pick<Line, 'id'>

const SIGN = '#t='
const DIGITS = /^[01]{1,6}$/

/** The link with the ticks of the one who sends it. Without a tick it stays as it is. */
export function withTicks(
  url: string,
  lines: readonly Numbered[],
  ticked: readonly string[]
): string {
  const digits = lines.map(({ id }) => (ticked.includes(id) ? 1 : 0)).join('')
  return digits.includes('1') && DIGITS.test(digits) ? `${url}${SIGN}${digits}` : url
}

/** The ids of the ticked lines. Null when it says nothing about exactly these lines. */
export function ticksFrom(hash: string, lines: readonly Numbered[]): string[] | null {
  if (!hash.startsWith(SIGN)) return null
  const digits = hash.slice(SIGN.length)
  if (!DIGITS.test(digits) || digits.length !== lines.length || !digits.includes('1')) return null
  return lines.filter((_line, i) => digits[i] === '1').map(({ id }) => id)
}

/**
 * Reads the ticks that came with the link and takes them out of the address bar, so nobody sends
 * them on by accident. The tab remembers them for a reload.
 */
export function takeTicks(lines: readonly Numbered[]): string[] | null {
  const { hash, pathname, search } = window.location
  if (!hash.startsWith(SIGN)) return ticksFrom(readTheirTicks(pathname) ?? '', lines)
  const found = ticksFrom(hash, lines)
  if (found) keepTheirTicks(pathname, hash)
  window.history.replaceState(window.history.state, '', pathname + search)
  return found
}

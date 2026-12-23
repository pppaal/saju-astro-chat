/**
 * How the two people of the free couple report come to the couple counselor (/compatibility/counselor).
 *
 * The counselor takes a pair from `?persons=`. The free report writes no birth into an address: an
 * address stays in the history of the browser, in the logs of the host and in the way back from the
 * sign-in. So the pair waits in the memory of this tab, and the address only says that it does. It is
 * still there after a reload and after signing in, and it goes away with the tab.
 *
 * A pair written out in the address is still read: the counselor does that itself when somebody picks
 * two people there, and links from before have it.
 */
import type { PersonData } from '../counselor/types'

export const COMPAT_COUNSELOR_PATH = '/compatibility/counselor'

/** `?persons=tab`: the two wait in this tab. */
const IN_THIS_TAB = 'tab'
const WAITING = 'destinypal:couple:counselor:v1'

/** Leaves the two for the counselor. The first one is the visitor. */
export function handOverPair(pair: readonly [PersonData, PersonData]): void {
  try {
    sessionStorage.setItem(WAITING, JSON.stringify(pair))
  } catch {
    // A private window may have no room for it. The counselor then asks for the two itself.
  }
}

/** The way to the counselor after handOverPair, with one question ready in the box. */
export const counselorHref = (question: string) =>
  `${COMPAT_COUNSELOR_PATH}?persons=${IN_THIS_TAB}&draft=${encodeURIComponent(question)}`

/**
 * What `?persons=` stands for, once decoded by the browser already. Nobody when the link was opened in
 * another tab: the counselor then asks for the two itself. Throws when the address can't be read, and
 * the counselor says so.
 */
export function parseCompatCounselorPersons(param: string): PersonData[] {
  if (param === IN_THIS_TAB) return JSON.parse(sessionStorage.getItem(WAITING) ?? '[]')
  return JSON.parse(decodeURIComponent(param)) as PersonData[]
}

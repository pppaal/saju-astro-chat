'use client'

// Back on /2027 after signing in. Somebody pressed "Unlock", signed in, and the whole page loaded again from the top:
// the buy card was five screens further down. Now the page goes back to the button and says what the next tap does.
// It only scrolls and speaks. Nothing is bought without a new press.
import { useEffect, useState, type RefObject } from 'react'
import { readRemainingCredits } from '@/lib/funnel/lastFreeQuestion'

const MARK = 'year-report:return'
/** Put into the address by lib/auth/signInUrl.ts, taken out again by SessionSync. */
const AFTER_SIGN_IN = 'authRefresh'
/** Signing in with a code by e-mail takes a few minutes. An hour later it is another visit. */
const KEPT_MS = 60 * 60_000

/** The page that was left, as a short number: an address here holds a birthday, so it is not kept itself. */
function thisPage(): string {
  // Written anew, because signing in adds a word to the address and may write the rest in another way.
  const query = new URLSearchParams(window.location.search)
  query.delete(AFTER_SIGN_IN)
  const address = `${window.location.pathname}?${query}`
  let h = 5381
  for (let i = 0; i < address.length; i++) h = ((h << 5) + h + address.charCodeAt(i)) | 0
  return (h >>> 0).toString(36)
}

/** Call it when a guest presses the button: the sign-in leaves this page. */
export function rememberBuyCard(): void {
  try {
    window.sessionStorage.setItem(MARK, `${thisPage()}.${Date.now()}`)
  } catch {
    /* Without storage the page opens at its top, as before. */
  }
}

/** True once, on the page that was left. */
function takeMark(): boolean {
  try {
    const [page, at] = (window.sessionStorage.getItem(MARK) ?? '').split('.')
    if (page !== thisPage()) return false
    window.sessionStorage.removeItem(MARK)
    return Date.now() - Number(at) < KEPT_MS
  } catch {
    return false
  }
}

/** 'opens': the credits reach, so the next tap opens the report. 'goes_on': they do not, or we do not know. */
export type Returned = 'opens' | 'goes_on'

/**
 * @param to what to go back to: the button of the buy card
 * @returns what to say there. null: nobody came back from signing in.
 */
export function useReturnToBuy(
  to: RefObject<HTMLElement | null>,
  signedIn: boolean,
  price: number
): Returned | null {
  const [returned, setReturned] = useState<Returned | null>(null)
  useEffect(() => {
    if (!signedIn || !takeMark()) return
    to.current?.scrollIntoView({ block: 'center', behavior: 'instant' })
    // A new account has fewer credits than the report costs, and then the next tap opens the packs.
    fetch('/api/me/credits')
      .then((res) => (res.ok ? res.json() : null))
      .then(readRemainingCredits)
      .catch(() => null)
      .then((left) => setReturned(left !== null && left >= price ? 'opens' : 'goes_on'))
  }, [signedIn, to, price])
  return returned
}

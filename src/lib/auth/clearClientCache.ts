/**
 * clearClientCache
 * -----------------
 * Wipes browser-side Cache Storage entries that may contain
 * authenticated / per-user data. Designed to be called on sign-out
 * (and on detected user-switch) so that the next user on a shared
 * device cannot see the previous user's API responses, profile
 * photos, or page shells via the service-worker cache layer.
 *
 * Why this exists:
 *   We previously configured `@ducanh2912/next-pwa` to runtime-cache
 *   `api.destinypal.com/*` and cross-origin user-content image URLs.
 *   Without a per-user cache key, those entries leaked across
 *   sessions on a shared browser. The vulnerable runtime-cache
 *   entries have been removed (see next.config.ts), but old Cache
 *   Storage buckets from prior service-worker versions can still
 *   linger on real users' devices. Purging on sign-out closes the
 *   gap immediately while the new SW rolls out.
 */

import { DAY_BASIS_COOKIE } from '@/lib/datetime/dayBasisShared'

export type ClearClientCacheResult = {
  /** Whether the Cache Storage API was available in this environment. */
  supported: boolean
  /** Number of caches successfully deleted. */
  cleared: number
  /** Names of caches we attempted to delete (best-effort). */
  attempted: string[]
}

/**
 * The tarot table keeps an open reading for this tab (RESUME_KEY in
 * src/lib/tarot/table/resume.ts). The next person on this tab must not see it.
 */
function clearTarotTable(): void {
  try {
    window.sessionStorage.removeItem('tarot:table')
  } catch {
    // Blocked storage: nothing was kept there either.
  }
}

/**
 * Delete every entry in `window.caches`.
 *
 * - Safe to call in non-browser environments (SSR, older browsers
 *   without the Cache Storage API): resolves with
 *   `{ supported: false, cleared: 0, attempted: [] }`.
 * - Never throws — individual `caches.delete` failures are swallowed
 *   so a single bad cache name cannot block sign-out.
 */
export async function clearClientCache(): Promise<ClearClientCacheResult> {
  if (typeof window === 'undefined' || !('caches' in window)) {
    return { supported: false, cleared: 0, attempted: [] }
  }

  try {
    const cacheStorage = window.caches
    const names = await cacheStorage.keys()
    const results = await Promise.all(
      names.map(async (name) => {
        try {
          return await cacheStorage.delete(name)
        } catch {
          return false
        }
      })
    )
    const cleared = results.filter(Boolean).length
    return { supported: true, cleared, attempted: names }
  } catch {
    return { supported: true, cleared: 0, attempted: [] }
  }
}

/** What the main screen keeps of today's answer from the calendar (src/components/home/useToday.ts). */
export const TODAY_ANSWER_KEY = 'destinypal:today:v1'

const TAROT_READINGS_KEY = 'tarot_saved_readings'

/**
 * Everything of one person that this browser keeps in localStorage. The next visitor of a shared device
 * must not find any of it after a sign-out, nor after "Remove" on the main screen. One list for both.
 * Each key belongs to the module named beside it.
 */
export const PERSONAL_KEYS: readonly string[] = [
  'destinypal:birthInfo:v1', // src/app/(main)/birthInfoStorage.ts
  'destinypal_user_profile', // src/lib/userProfile.ts
  TODAY_ANSWER_KEY,
  'compat_recent_pairs_v1', // src/app/compatibility/lib/recentPairs.ts
  TAROT_READINGS_KEY, // src/lib/tarot/tarot-storage.ts
  'tarot_personalization_options', // useTarotGame.ts
  'destinyCounselor:pendingTurn', // src/lib/chat/pendingTurn.ts
  'compatCounselor:pendingTurn',
  'pending_chat:destiny', // src/lib/chat/pendingChat.ts
  'pending_chat:compat',
  'pending_chat:tarot',
  'checkout_return_url', // the page before paying: its address can hold a birthday and a question
  'personaResult', // an old quiz result, still told to the counselor (useCounselorData.ts)
]

/** The same for sessionStorage, where the names go on after these beginnings. */
const PERSONAL_SESSION_KEYS = [
  'destinyChartData', // src/lib/cache/chartDataCache.ts
  'dp_cal_keep_day', // FortuneCalendar.tsx
  'tarotContext', // InlineTarotModal.tsx
  'tarot_restore_reading:', // src/lib/tarot/tarot-storage.ts
  'tarot:interp:', // tarot/[categoryName]/[spreadId]/page.tsx
  'tarot:recoverTurn:', // useTarotInterpretation.ts
  'tarot:pendingPicks', // src/lib/tarot/pendingPicks.ts
  'dp_birth_page_failed', // src/components/birth/birthRouteFailure.ts: the birthday of a page that failed
]

let timesForgotten = 0
let signingOut = false

/**
 * A question to our server can still be on its way when the person is forgotten, and its late answer must
 * not write them back. Take this before asking, and call what it gives before writing the answer.
 */
export function samePersonAsNow(): () => boolean {
  const before = timesForgotten
  return () => !signingOut && timesForgotten === before
}

/**
 * Forgets everything in the two lists above and the chosen clock, now and for good. `keepReadings`: they could not be moved to
 * the account, and there is no other copy.
 */
export function forgetOnThisDevice({
  keepReadings = false,
}: { keepReadings?: boolean } = {}): void {
  if (typeof window === 'undefined') return
  timesForgotten += 1
  for (const key of PERSONAL_KEYS) {
    if (keepReadings && key === TAROT_READINGS_KEY) continue
    try {
      window.localStorage.removeItem(key)
    } catch {
      // Storage is blocked, so there is nothing in it either. A sign-out must not stop here.
    }
  }
  try {
    for (const key of Object.keys(window.sessionStorage)) {
      if (PERSONAL_SESSION_KEYS.some((start) => key.startsWith(start))) {
        window.sessionStorage.removeItem(key)
      }
    }
  } catch {
    // The same.
  }
  // "Count days where I was born": without that birth the days belong to where the visitor is.
  document.cookie = `${DAY_BASIS_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`
}

/** A sign-out does not wait longer than this for the readings. */
const MOVE_READINGS_MS = 5000

/**
 * A tarot reading whose saving failed is only on this device. Before a sign-out removes it, it goes to the
 * account. True when nothing would be lost.
 */
async function moveReadingsToAccount(): Promise<boolean> {
  try {
    if (!window.localStorage.getItem(TAROT_READINGS_KEY)) return true
    // The mark says "moved once already". A reading that is here now came after that.
    window.localStorage.removeItem('tarot_local_to_server_migrated_v1')
    const { migrateLocalReadingsToServer } = await import('@/app/tarot/history/historyClientUtils')
    const late = new Promise<{ failed: number }>((done) =>
      setTimeout(() => done({ failed: 1 }), MOVE_READINGS_MS)
    )
    return (await Promise.race([migrateLocalReadingsToServer(), late])).failed === 0
  } catch {
    return false
  }
}

/**
 * Convenience wrapper for sign-out flows. Clears the client cache
 * then invokes the provided sign-out callback. Cache clearing runs
 * first so that even if `signOut` redirects mid-flight, the caches
 * have already been purged.
 */
export async function clearClientCacheAndSignOut(
  signOutFn: () => Promise<unknown> | unknown
): Promise<void> {
  // From the tap until the next page is there: nothing about this person is written any more.
  signingOut = true
  clearTarotTable()
  try {
    await clearClientCache()
    forgetOnThisDevice({ keepReadings: !(await moveReadingsToAccount()) })
  } catch {
    // Never let cache clearing block sign-out.
  }
  try {
    await signOutFn()
  } catch (error) {
    signingOut = false
    throw error
  }
}

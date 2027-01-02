// A question to the database or to Redis that hangs must not take the whole run or page with it. Pure.

/** Redis that hangs is Redis that does not answer. */
export const REDIS_MS = 5_000

/** Given up. Carries a code like an error of the database, for the log. */
class Late extends Error {
  readonly code = 'LATE'
}

/** The answer, or an error once `ms` are over. What was asked may still be carried out. */
export async function inTime<T>(answer: PromiseLike<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Late('given up')), ms)
  })
  try {
    return await Promise.race([answer, late])
  } finally {
    clearTimeout(timer)
  }
}

/** The same, with null for an error and for no answer. */
export async function soon<T>(answer: PromiseLike<T>, ms: number): Promise<T | null> {
  try {
    return await inTime(answer, ms)
  } catch {
    return null
  }
}

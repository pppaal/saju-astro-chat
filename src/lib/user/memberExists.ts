/**
 * Is there still an account with this number? Server only.
 *
 * Code that stores something under a member number without a database relation asks here after
 * storing, and takes it back when the answer is false: a request can end after the account it
 * belongs to was deleted. null = the database did not answer.
 */
import { prisma } from '@/lib/db/prisma'
import { logger } from '@/lib/logger'

export async function memberExists(userId: string): Promise<boolean | null> {
  try {
    const row = await prisma.user.findUnique({ where: { id: userId }, select: { id: true } })
    return row !== null
  } catch (err) {
    logger.warn('[memberExists] no answer', { code: (err as { code?: string } | null)?.code })
    return null
  }
}

/**
 * After storing something with a member number: when the account is gone, `takeBack` removes the
 * number (or the thing). Never throws — what was stored for a member is not lost over this.
 */
export async function dropNumberIfGone(
  userId: string | null | undefined,
  takeBack: () => PromiseLike<unknown>
): Promise<void> {
  if (!userId || (await memberExists(userId)) !== false) return
  try {
    await takeBack()
  } catch (err) {
    logger.error('[memberExists] take-back failed', {
      code: (err as { code?: string } | null)?.code,
    })
  }
}

import { createHash } from 'node:crypto'
import { getServerSession } from '@/lib/auth/session'
import { prisma } from '@/lib/db/prisma'
import { logger } from '@/lib/logger'

export interface HomeVisitor {
  signedIn: boolean
  /** Stands for the birthday in the account and changes with it. '' without one. Says nothing itself. */
  accountStamp: string
}

/**
 * Who opens the main screen. Without a session no question goes to the database. If the database does not
 * answer, the visitor gets the first face, which is right for everybody.
 */
export async function homeVisitor(): Promise<HomeVisitor> {
  const userId = (await getServerSession())?.user?.id
  if (!userId) return { signedIn: false, accountStamp: '' }
  try {
    const row = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        profile: {
          select: {
            birthDate: true,
            birthTime: true,
            birthTimeUnknown: true,
            gender: true,
            latitude: true,
            longitude: true,
            tzId: true,
          },
        },
      },
    })
    const birth = row?.profile
    if (!birth?.birthDate) return { signedIn: true, accountStamp: '' }
    const stamp = createHash('sha256')
      .update(`${userId} ${JSON.stringify(birth)}`)
      .digest('hex')
    return { signedIn: true, accountStamp: stamp.slice(0, 12) }
  } catch (error) {
    logger.warn('home: could not read the profile', { error })
    return { signedIn: true, accountStamp: '' }
  }
}

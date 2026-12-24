// src/lib/push/adminTargets.ts
//
// 관리자 기기 — 폰 알림을 켠 관리자(역할 admin/superadmin 또는 ADMIN_EMAILS)의 살아 있는
// 푸시 구독. 관리자 알림(src/lib/admin/adminAlert.ts)이 받는 곳이고, 자동화 상태 화면이
// "알림 받을 기기가 있는지"를 셀 때도 같은 조건을 쓴다. 서버 전용.
// prisma·auth 는 부를 때 읽는다 — 알림이 없는 실행에서 무거운 모듈을 올리지 않게.

import type { Prisma } from '@prisma/client'
import type { PushTarget } from './sender'

/** 연속 실패가 이만큼이면 죽은 구독(sender 가 정리하는 기준과 같다). */
const DEAD_FAIL_COUNT = 5
/** 관리자 몇 명 × 기기 몇 대. */
const MAX_ADMIN_DEVICES = 20

async function adminDeviceWhere(): Promise<Prisma.PushSubscriptionWhereInput> {
  const { getAdminEmails } = await import('@/lib/auth/admin')
  return {
    failCount: { lt: DEAD_FAIL_COUNT },
    user: {
      OR: [
        { role: { in: ['admin', 'superadmin'] } },
        ...[...getAdminEmails()].map((email) => ({
          email: { equals: email, mode: 'insensitive' as const },
        })),
      ],
    },
  }
}

export async function adminPushTargets(): Promise<PushTarget[]> {
  const { prisma } = await import('@/lib/db/prisma')
  return prisma.pushSubscription.findMany({
    where: await adminDeviceWhere(),
    select: { id: true, endpoint: true, p256dh: true, auth: true, failCount: true },
    take: MAX_ADMIN_DEVICES,
  })
}

export async function countAdminDevices(): Promise<number> {
  const { prisma } = await import('@/lib/db/prisma')
  return prisma.pushSubscription.count({ where: await adminDeviceWhere() })
}

/**
 * '오늘 활성 유저'의 단일 정의 — 개요 카드 숫자와 드릴다운 목록이 같은 집합을 쓴다.
 *
 * 오늘(호출자가 넘기는 KST 자정 이후) 한 활동:
 *  - 타로 리딩 생성
 *  - 상담 메시지 (예전 대화를 이어서 한 경우 포함 → createdAt 이 아니라 lastMessageAt)
 *  - 크레딧 소비 (CreditTransaction CONSUME)
 * 마지막 활동은 셋 중 가장 늦은 시각. 순위는 소비 크레딧 → 활동 횟수 → 최근 순.
 */

import { prisma } from '@/lib/db/prisma'

export interface ActiveTodayEntry {
  /** 오늘 만든 타로 리딩 수 */
  readings: number
  /** 오늘 메시지가 오간 상담 세션 수 */
  chats: number
  /** 오늘 소비한 크레딧(양수) */
  creditsUsed: number
  /** 마지막 활동 시각 */
  last: Date | null
}

export async function loadActiveToday(start: Date): Promise<Map<string, ActiveTodayEntry>> {
  const [tarotG, chatG, consumeG] = await Promise.all([
    prisma.tarotReading.groupBy({
      by: ['userId'],
      where: { createdAt: { gte: start } },
      _count: { id: true },
      _max: { createdAt: true },
    }),
    prisma.counselorChatSession.groupBy({
      by: ['userId'],
      where: { lastMessageAt: { gte: start } },
      _count: { id: true },
      _max: { lastMessageAt: true },
    }),
    prisma.creditTransaction.groupBy({
      by: ['userId'],
      where: { type: 'CONSUME', createdAt: { gte: start } },
      _sum: { amount: true },
      _max: { createdAt: true },
    }),
  ])

  const map = new Map<string, ActiveTodayEntry>()
  const entry = (userId: string): ActiveTodayEntry => {
    let e = map.get(userId)
    if (!e) {
      e = { readings: 0, chats: 0, creditsUsed: 0, last: null }
      map.set(userId, e)
    }
    return e
  }
  const touch = (e: ActiveTodayEntry, at: Date | null | undefined) => {
    if (at && (!e.last || at > e.last)) e.last = at
  }
  for (const g of tarotG) {
    const e = entry(g.userId)
    e.readings += g._count.id
    touch(e, g._max.createdAt)
  }
  for (const g of chatG) {
    const e = entry(g.userId)
    e.chats += g._count.id
    touch(e, g._max.lastMessageAt)
  }
  for (const g of consumeG) {
    const e = entry(g.userId)
    e.creditsUsed += Math.abs(g._sum.amount ?? 0)
    touch(e, g._max.createdAt)
  }
  return map
}

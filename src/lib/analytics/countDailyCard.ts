/**
 * 새로 뽑은 오늘의 타로 카드 한 장을 남긴다 — 무료 결과를 본 사람 수에 들어간다.
 *
 * 카드는 서버 라우트가 만들어서 비콘이 따로 없고, 메모리 카운터는 다시 켤 때마다 사라졌다.
 * 누구를 세지 않는지는 비콘과 같은 규칙(countedVisitor)이고, 남기는 것은 이벤트 이름과 하루짜리
 * 익명 표시뿐이다(회원 번호·카드·질문은 남기지 않는다).
 *
 * 답을 보낸 뒤에 돈다 — DB 가 느리거나 죽어도 카드는 그대로 나간다. 서버 전용.
 */

import { after } from 'next/server'
import type { ApiContext } from '@/lib/api/middleware'
import { prisma } from '@/lib/db/prisma'
import { recordFunnelEvent } from '@/lib/funnel/funnelEventStore'
import { isCountedVisitor } from './countedVisitor'
import { dailyVisitorHash } from './visitorHash'

/** FunnelEvent 의 이름 — 공개 비콘(/api/track/funnel) 목록에는 없어 밖에서 보낼 수 없다. */
export const DAILY_CARD_EVENT = 'tarot.daily.drawn'

export function countDailyCard(
  req: { headers: Headers },
  context: Pick<ApiContext, 'userId' | 'session' | 'ip'>
): void {
  const visitorId = dailyVisitorHash(context.ip || 'unknown', req.headers.get('user-agent') || '')
  const task = async () => {
    if (await isCountedVisitor(req, context)) {
      await recordFunnelEvent(prisma, { type: DAILY_CARD_EVENT, visitorId })
    }
  }
  try {
    after(task)
  } catch {
    // 요청 밖(테스트)에서는 after 가 없다 — 바로 시작하고 기다리지 않는다.
    void task()
  }
}

/**
 * 관리 화면에서 누른 단추를 관리자 기록(AdminAuditLog)에 한 줄 남긴다 — 무엇을(코드), 어디에(ID),
 * 됐는지.
 *
 * 글 본문·남이 쓴 말·이메일·생일은 남지 않는다: 글자는 짧은 코드·ID·날짜만 그대로 적고, 그렇게
 * 생기지 않은 것은 'other' 로 바꾼다. 기록이 실패하거나 늦어도 단추가 한 일은 그대로 끝난다.
 *
 * 소셜 에이전트 화면의 단추(멈춤·방향·확인 카드)는 lib/social/agent/audit.ts 가 남긴다.
 */

import { logAdminAction } from '@/lib/auth/adminAudit'
import type { ApiContext } from '@/lib/api/middleware'
import { logger } from '@/lib/logger'
import type { AuditActionCode } from './auditActions'

const CODE = /^[\w.:+-]{1,80}$/
/** DB 가 답하지 않을 때 단추의 답을 붙잡지 않는다. */
const MAX_WAIT_MS = 2_000

const asCode = (value: string, fallback = 'other') => (CODE.test(value) ? value : fallback)

export interface AdminButton {
  action: AuditActionCode
  targetType: 'social_draft' | 'social_day' | 'push'
  targetId?: string
  /** 숫자와 짧은 코드만 — 예: { created: 3 }, { results: ['threads:ok'] } */
  details?: Record<string, number | string | readonly string[]>
  /** 실패했으면 그 코드. 없으면 성공으로 적는다. */
  error?: string
}

export async function logAdminButton(
  context: Pick<ApiContext, 'userId' | 'session'>,
  button: AdminButton
): Promise<void> {
  const metadata = Object.fromEntries(
    Object.entries(button.details ?? {}).map(([key, v]) => [
      key,
      typeof v === 'number' ? v : typeof v === 'string' ? asCode(v) : v.map((x) => asCode(x)),
    ])
  )
  const write = async () => {
    try {
      await logAdminAction({
        adminEmail: context.session?.user?.email || 'unknown',
        adminUserId: context.userId ?? undefined,
        action: button.action,
        targetType: button.targetType,
        targetId: button.targetId === undefined ? undefined : asCode(button.targetId),
        metadata,
        success: button.error === undefined,
        errorMessage: button.error === undefined ? undefined : asCode(button.error, 'failed'),
      })
    } catch (error) {
      logger.warn('[admin/buttonLog] not written', { action: button.action, error })
    }
  }

  let timer: ReturnType<typeof setTimeout> | undefined
  const tooLong = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, MAX_WAIT_MS)
  })
  await Promise.race([write(), tooLong])
  clearTimeout(timer)
}

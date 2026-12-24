// src/lib/social/agent/audit.ts
//
// 소셜 에이전트·일시정지·방향·확인 카드 감사 로그 — 기존 AdminAuditLog 테이블에
// logAdminAction 으로 쓴다 (targetType 'social_agent'). 스키마 변경 없음.
// 쓰기 도구는 실패해도 전부 남긴다(소유자가 에이전트가 무엇을 시도했는지 볼 수 있게).
// 초안 도우미(댓글·크리에이터 DM — Claude 를 부른다)도 같이 남긴다. 읽기 도구는 감사하지
// 않는다(logger 에 이름·소요시간만).
//
// 남기는 것은 무엇을 했는지·ID·바뀐 칸 이름이다. 글 본문과 남이 쓴 말은 부르는 쪽이 넣지 않고,
// 사람이나 AI 가 적은 짧은 말(까닭·메모)에 섞인 이메일·생일·긴 숫자는 여기서 가린다.

import { auditActionLabel } from '@/lib/admin/auditActions'
import { getAdminActionHistory, logAdminAction } from '@/lib/auth/adminAudit'
import { logger } from '@/lib/logger'
import { cleanReportText } from '@/lib/ops/cleanErrorReport'
import type { AgentActionView } from './contract'
import { categoryKo, draftFieldsKo, platformKo, scopeKo, shortEtAdmin } from './view'

export const AUDIT_TARGET_TYPE = 'social_agent'
const FREE_TEXT_MAX = 300
const METADATA_TEXT_MAX = 500
/** 자유롭게 적은 말이 들어오는 칸 — 나머지 문자열은 코드·ID·시각이다. */
const FREE_TEXT_KEYS = new Set(['reason', 'note', 'text', 'niche', 'detail', 'error'])

export interface AuditActor {
  adminEmail: string
  adminUserId: string
  ipAddress?: string
  userAgent?: string
}

/** ApiContext(세션·IP) + 요청 헤더 → 감사 주체. */
export function actorFromContext(
  req: { headers: Headers },
  context: {
    ip?: string
    userId: string | null
    session: { user?: { email?: string | null } } | null
  }
): AuditActor {
  return {
    adminEmail: context.session?.user?.email || 'unknown',
    adminUserId: context.userId || '',
    ...(context.ip ? { ipAddress: context.ip } : {}),
    ...(req.headers.get('user-agent')
      ? { userAgent: req.headers.get('user-agent') ?? undefined }
      : {}),
  }
}

/** 메타데이터 정리 — 자유 글은 가리고, 문자열은 500자로 자르고, 깊이·개수를 제한한다. */
function sanitize(v: unknown, depth = 0, key = ''): unknown {
  if (v === null || v === undefined) return v ?? null
  if (typeof v === 'string') {
    const text = FREE_TEXT_KEYS.has(key) ? cleanReportText(v) : v
    return text.length > METADATA_TEXT_MAX ? `${text.slice(0, METADATA_TEXT_MAX)}…` : text
  }
  if (typeof v === 'number' || typeof v === 'boolean') return v
  if (depth >= 4) return '[depth]'
  if (Array.isArray(v)) return v.slice(0, 20).map((x) => sanitize(x, depth + 1))
  if (typeof v === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, val] of Object.entries(v as Record<string, unknown>).slice(0, 30)) {
      out[k] = sanitize(val, depth + 1, k)
    }
    return out
  }
  return String(v).slice(0, METADATA_TEXT_MAX)
}

export async function auditAgentAction(input: {
  ctx: AuditActor
  action: string
  targetId: string | null
  via: 'agent' | 'button'
  success: boolean
  metadata: Record<string, unknown>
  errorMessage?: string
}): Promise<void> {
  try {
    await logAdminAction({
      adminEmail: input.ctx.adminEmail || 'unknown',
      adminUserId: input.ctx.adminUserId || undefined,
      action: input.action,
      targetType: AUDIT_TARGET_TYPE,
      targetId: input.targetId ?? undefined,
      metadata: { via: input.via, ...(sanitize(input.metadata) as Record<string, unknown>) },
      success: input.success,
      errorMessage:
        input.errorMessage && cleanReportText(input.errorMessage).slice(0, FREE_TEXT_MAX),
      ipAddress: input.ctx.ipAddress,
      userAgent: input.ctx.userAgent?.slice(0, FREE_TEXT_MAX),
    })
  } catch (error) {
    // logAdminAction 은 throw 하지 않지만 혹시 몰라 — 감사 실패가 작업을 막지 않는다.
    logger.error('[social/agent/audit] audit write failed', { action: input.action, error })
  }
}

interface AuditRow {
  createdAt?: Date | string
  adminEmail?: string
  action?: string
  targetId?: string | null
  metadata?: unknown
  success?: boolean
  errorMessage?: string | null
}

function str(v: unknown): string {
  return typeof v === 'string' ? v : ''
}
function strList(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
}
const shortTarget = (id: string | null) => (id ? id.slice(0, 8) : '')

/** action + metadata → 한국어 한 줄 (서버가 만든다). */
export function summarizeAction(
  action: string,
  targetId: string | null,
  meta: Record<string, unknown>
): string {
  const until = shortEtAdmin(str(meta.until) || null)
  switch (action) {
    case 'social.agent.edit_draft': {
      return `초안 수정 ${shortTarget(targetId)} (${draftFieldsKo(strList(meta.fields)) || '—'})`
    }
    case 'social.agent.skip_draft': {
      const n = strList(meta.cancelledCards).length
      return `초안 건너뛰기 ${shortTarget(targetId)}${n ? ` · 카드 ${n}장 취소` : ''}`
    }
    case 'social.agent.restore_draft':
      return `초안 되살리기 ${shortTarget(targetId)}`
    case 'social.agent.generate_drafts': {
      const created = strList(meta.created).length
      const cats = strList(meta.categories).map(categoryKo).join('·')
      return `초안 추가 생성 ${cats} → ${created}개`
    }
    case 'social.agent.set_direction':
    case 'social.direction.set':
      return `이번 주 방향 설정${until ? ` (${until}까지)` : ''}`
    case 'social.agent.clear_direction':
    case 'social.direction.clear':
      return '이번 주 방향 해제'
    case 'social.agent.pause':
    case 'social.pause.set':
      if (meta.kept_existing === true) {
        return `${scopeKo(targetId ?? '')} 일시정지 요청 — 이미 더 긴 정지가 있어 그대로 둠`
      }
      return `${scopeKo(targetId ?? '')} 일시정지${until ? ` · ${until}까지` : ' · 해제할 때까지'}`
    case 'social.agent.resume':
    case 'social.pause.clear':
      return `${scopeKo(targetId ?? '')} 재개`
    case 'social.agent.publish_request':
      return `게시 확인 카드 생성 (${strList(meta.platforms).map(platformKo).join('·')})`
    case 'social.publish_card.confirm':
      return `확인 카드 게시 (${strList(meta.platforms).map(platformKo).join('·')})`
    case 'social.publish_card.cancel':
      return '확인 카드 취소'
    case 'social.comment.unhide':
      return `봇이 숨긴 댓글 숨김 해제 (${platformKo(str(meta.platform))})`
    case 'social.agent.draft_human_comments': {
      // 옛 기록은 개수 대신 글 목록이다.
      const n = typeof meta.comments === 'number' ? meta.comments : strList(meta.comments).length
      return `댓글 초안 ${n}개 (${platformKo(str(meta.platform) || targetId || '')} · 직접 올리기용)`
    }
    case 'social.agent.draft_creator_outreach':
      return `크리에이터 DM 초안 ${targetId ?? ''} (${platformKo(str(meta.platform))})`
    default:
      return auditActionLabel(action)
  }
}

/** 최근 감사 항목 → 보기. 읽기 실패는 빈 배열. */
export async function listRecentAgentActions(limit = 20): Promise<AgentActionView[]> {
  let rows: unknown[]
  try {
    rows = await getAdminActionHistory({ targetType: AUDIT_TARGET_TYPE }, { limit })
  } catch (error) {
    logger.warn('[social/agent/audit] recent actions unreadable', { error })
    return []
  }
  return rows.slice(0, limit).map((raw) => {
    const r = (raw ?? {}) as AuditRow
    const meta =
      r.metadata && typeof r.metadata === 'object' && !Array.isArray(r.metadata)
        ? (r.metadata as Record<string, unknown>)
        : {}
    const at = r.createdAt instanceof Date ? r.createdAt.toISOString() : str(r.createdAt)
    const action = str(r.action)
    const targetId = typeof r.targetId === 'string' ? r.targetId : null
    return {
      at,
      adminEmail: str(r.adminEmail),
      action,
      targetId,
      via: meta.via === 'agent' ? 'agent' : 'button',
      success: r.success !== false,
      summaryKo: summarizeAction(action, targetId, meta),
    }
  })
}

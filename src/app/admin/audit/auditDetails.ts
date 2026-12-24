/**
 * 관리자 기록 한 줄을 쉬운 말로 — 무엇에 했는지, 안 됐으면 왜 안 됐는지.
 *
 * 한 일의 이름은 서버와 같이 쓰는 목록(auditActions)에서 온다. 여기는 그 옆에 붙는 말이다.
 * 기록에는 코드와 ID 만 있으므로, 아는 코드는 말로 바꾸고 모르는 코드는 화면에 내지 않는다
 * (원래 글은 접어서 보여 준다).
 */

import { REASON_KO } from '@/lib/social/agent/reasons'
import {
  directionProblemKo,
  formatMdHm,
  KST_TZ,
  maybePosted,
  publishReasonKo,
  SCOPE_KO,
} from '../agent/labels'
import { formatStripeAmount } from '../stripeAmount'

export interface AuditLog {
  id: string
  createdAt: string
  adminEmail: string
  action: string
  targetType: string | null
  targetId: string | null
  metadata: unknown
  success: boolean
  errorMessage: string | null
  /** 결제 대상 행(환불·복구)의 유저·팩 — 서버가 결제 id 로 붙인다. */
  target?: { userId: string; userEmail: string | null; packCredits: number } | null
}

type Meta = Record<string, unknown>

const metaOf = (l: AuditLog): Meta =>
  l.metadata && typeof l.metadata === 'object' && !Array.isArray(l.metadata)
    ? (l.metadata as Meta)
    : {}

const GRANT_KIND: Record<string, string> = {
  gift: '선물·사과 보상·테스트',
  promotion: '프로모션',
}

const REJECTION: Record<string, string> = {
  daily_cap_exceeded: '하루에 줄 수 있는 양을 넘어서 주지 않았어요',
}

/** 여기에 없는 코드는 REASON_KO(소셜 AI·확인 카드)와 publishReasonKo(올리기)에서 찾는다. */
const FAILURE: Record<string, string> = {
  ...REJECTION,
  grant_failed: '크레딧을 주지 못했어요',
  drafts_load_failed: '글 목록을 읽지 못했어요',
  draft_save_failed: '저장하지 못했어요',
  metrics_save_failed: '가져온 숫자를 저장하지 못했어요',
  network_error: '쓰레드나 인스타그램이 답하지 않았어요',
  generation_in_progress: '다른 곳에서 글을 만드는 중이었어요',
  generation_unavailable: 'AI가 답하지 않았어요',
  generation_failed: '글을 만들다가 멈췄어요',
  not_delivered: '알림을 받은 기기가 없어요',
  not_published: '올라간 곳이 없어요',
  // 숨긴 댓글 다시 보이기 — 플랫폼의 답을 나눈 이름(MetaFailureKind)
  meta_permission: '댓글을 다룰 권한이 없었어요. 새로 연결해야 해요',
  meta_token: '연결이 풀렸어요. 새로 연결해야 해요',
  meta_rate_limit: '한꺼번에 너무 많이 보내서 잠깐 막혔어요',
  meta_transient: '쓰레드나 인스타그램이 답하지 않았어요',
  meta_permanent: '쓰레드나 인스타그램이 받아 주지 않았어요',
}

const PLATFORM: Record<string, string> = { threads: '쓰레드', instagram: '인스타그램' }

/** '2026-12-23' → '12월 23일' */
function dayName(day: unknown): string | null {
  const m = typeof day === 'string' ? day.match(/^\d{4}-(\d{2})-(\d{2})$/) : null
  return m ? `${Number(m[1])}월 ${Number(m[2])}일` : null
}

/** 한 곳에 올린 결과 코드 → 말. */
function postedWord(code: string): string {
  if (code === 'ok') return '올렸어요'
  if (code === 'uncertain' || maybePosted({ ok: false, error: code })) {
    return '올라갔는지 알 수 없어요'
  }
  return publishReasonKo(code) ?? '올리지 못했어요'
}

/** 버튼은 'threads:ok', 확인 카드는 { platform, ok, skipped, error } 로 적는다. */
function postedParts(results: unknown): string[] {
  if (!Array.isArray(results)) return []
  return results.flatMap((r: unknown) => {
    const [platform, code] =
      typeof r === 'string'
        ? [r.split(':')[0], r.split(':').slice(1).join(':')]
        : r && typeof r === 'object'
          ? [
              String((r as Meta).platform ?? ''),
              (r as Meta).ok === true
                ? 'ok'
                : (r as Meta).uncertain === true
                  ? 'uncertain'
                  : String((r as Meta).skipped ?? (r as Meta).error ?? 'failed'),
            ]
          : ['', '']
    return PLATFORM[platform] ? [`${PLATFORM[platform]}: ${postedWord(code)}`] : []
  })
}

function moneyParts(l: AuditLog, m: Meta): string[] {
  const parts: string[] = []
  // 환불 금액은 Stripe 최소 단위이고 통화가 기록되지 않아(USD 999 = $9.99) 원화로
  // 단정하지 않는다 — 예전엔 '환불 940원'으로 보였다.
  const currency = typeof m.currency === 'string' ? m.currency : undefined
  if (typeof m.pack === 'string') parts.push(`${m.pack} 팩`)
  else if (l.target?.packCredits) parts.push(`${l.target.packCredits}크레딧 팩`)
  if (typeof m.credits === 'number') parts.push(`+${m.credits}`)
  if (typeof m.amount === 'number') parts.push(`${m.amount > 0 ? '+' : ''}${m.amount}`)
  if (typeof m.refundAmount === 'number') {
    const paid =
      typeof m.originalAmount === 'number'
        ? ` / 결제 ${formatStripeAmount(m.originalAmount, currency)}`
        : ''
    parts.push(`환불 ${formatStripeAmount(m.refundAmount, currency)}${paid}`)
  }
  if (typeof m.creditsRevoked === 'number') parts.push(`회수 ${m.creditsRevoked}크레딧`)
  if (typeof m.source === 'string' && GRANT_KIND[m.source]) parts.push(GRANT_KIND[m.source])
  if (typeof m.targetEmail === 'string') parts.push(m.targetEmail)
  else if (l.target?.userEmail) parts.push(l.target.userEmail)
  if (typeof m.note === 'string' && m.note) parts.push(`"${m.note}"`)
  return parts
}

function socialParts(l: AuditLog, m: Meta): string[] {
  const parts: string[] = []
  const day = dayName(m.date) ?? dayName(l.targetId)
  if (day) parts.push(`${day} 글`)
  if (/\.(pause|resume)/.test(l.action)) {
    const scope = SCOPE_KO[(l.targetId ?? '') as keyof typeof SCOPE_KO]
    if (scope) parts.push(scope)
  }
  if (/\.set(_direction)?$|\.agent\.pause$/.test(l.action)) {
    parts.push(
      typeof m.until === 'string'
        ? `${formatMdHm(m.until, KST_TZ)}까지 (한국 시간)`
        : '다시 바꿀 때까지'
    )
  }
  if (m.kept_existing === true) parts.push('이미 더 길게 멈춰 있어서 그대로 뒀어요')
  // 화면 단추는 만든 개수를, AI 는 만든 글의 ID 를 적는다.
  const created = Array.isArray(m.created) ? m.created.length : m.created
  if (typeof created === 'number') {
    parts.push(created > 0 ? `새 글 ${created}개` : '새로 만든 글은 없어요')
  }
  if (typeof m.updated === 'number') {
    parts.push(m.updated > 0 ? `글 ${m.updated}개의 숫자를 가져왔어요` : '가져온 숫자가 없어요')
  }
  parts.push(...postedParts(m.results))
  if (typeof m.platform === 'string' && PLATFORM[m.platform]) parts.push(PLATFORM[m.platform])
  if (l.targetId?.startsWith('@')) parts.push(l.targetId)
  return parts
}

/** 한 일 옆에 붙는 말. 없으면 빈 문자열. */
export function auditDetails(l: AuditLog): string {
  const m = metaOf(l)
  if (l.action === 'push.test') {
    return typeof m.sent === 'number' && typeof m.devices === 'number'
      ? `기기 ${m.devices}곳 가운데 ${m.sent}곳에 보냈어요`
      : ''
  }
  return (l.action.startsWith('social.') ? socialParts(l, m) : moneyParts(l, m)).join(' · ')
}

/** 방향 단추는 걸린 규칙을 쉼표로 이어 적는다('not_english,url') — 그 규칙들을 말로. */
function directionFailure(l: AuditLog, code: string): string | null {
  if (l.action !== 'social.direction.set' || !code || REASON_KO[code]) return null
  const problems = [...new Set(code.split(','))].map(directionProblemKo)
  return ['저장하지 않았어요.', ...problems].join(' ').replace(/\.$/, '')
}

/** 안 된 까닭. raw 는 쉬운 말로 옮기지 못한 원래 글 — 접어서 보여 준다. */
export function auditFailure(l: AuditLog): { text: string; raw: string | null } | null {
  if (l.success) return null
  const m = metaOf(l)
  const code =
    typeof m.rejectionReason === 'string' ? m.rejectionReason : (l.errorMessage ?? '').trim()
  const text =
    directionFailure(l, code) ?? FAILURE[code] ?? REASON_KO[code] ?? publishReasonKo(code)
  if (text) return { text: `${text}.`, raw: null }
  // 'failed'·'other' 는 까닭이 아니라 "원문을 적지 않았다"는 표시다(buttonLog).
  if (!code || code === 'failed' || code === 'other') {
    return { text: '까닭이 적혀 있지 않아요.', raw: null }
  }
  return { text: '까닭이 쉬운 말로 적혀 있지 않아요.', raw: code }
}

/** 이 행이 가리키는 유저 id (지급: targetId, 복구: metadata.userId, 환불: 결제의 유저). */
export function auditUserId(l: AuditLog): string | null {
  if (l.targetType === 'user' && l.targetId) return l.targetId
  const m = metaOf(l)
  if (typeof m.userId === 'string' && m.userId) return m.userId
  return l.target?.userId ?? null
}

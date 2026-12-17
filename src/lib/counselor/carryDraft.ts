// src/lib/counselor/carryDraft.ts
//
// 인앱 브라우저(인스타·스레드·페북) → 외부 브라우저로 옮길 때 '막 쓴 질문'을 함께 넘긴다(FX-03).
//
// 상담사 페이지는 비로그인 방문자가 보낸 질문을 localStorage(pendingChat)에 저장해 두고 로그인
// 뒤 이어 보낸다. 그런데 인앱 브라우저에서는 구글 로그인이 막혀 Safari/Chrome 으로 옮겨야 하고,
// 그쪽 localStorage 는 비어 있어 질문이 사라졌다. 그래서 옮겨 갈 URL 에 질문만 `?draft=` 로 붙인다.
//  - 붙이는 건 질문 글자뿐(짧게 자름, URL 인코딩). 다른 개인정보는 더하지 않는다.
//  - `?draft=` 는 입력창에만 채우고 자동 전송하지 않는다(draftParam.ts) — 크레딧은 사용자가
//    직접 보낼 때만 쓰인다.
//  - 상담사 페이지(운명·궁합)만 대상. 그 밖의 URL 은 그대로 둔다.
// 브라우저 전용(SSR 에서는 입력 그대로 반환).

import { loadPendingChat, type PendingChatKind } from '@/lib/chat/pendingChat'
import { COUNSELOR_DRAFT_PARAM, readCounselorDraftParam } from '@/lib/counselor/draftParam'

/** 옮겨 갈 URL 에 붙일 질문 최대 길이 — 주소가 너무 길어지지 않게. */
export const CARRY_DRAFT_MAX = 200

const PAGE_DRAFT_KIND: Record<string, PendingChatKind> = {
  '/destiny-counselor': 'destiny',
  '/compatibility/counselor': 'compat',
}

/** 저장된 대화에서 마지막 사용자 질문(없으면 ''). */
export function pendingQuestion(kind: PendingChatKind): string {
  const saved = loadPendingChat<{ messages?: unknown }>(kind)
  const messages = Array.isArray(saved?.messages) ? saved.messages : []
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const m = messages[i] as { role?: unknown; content?: unknown } | null
    if (m && m.role === 'user' && typeof m.content === 'string' && m.content.trim()) {
      return m.content
    }
  }
  return ''
}

/** 상담사 경로면 그 페이지의 pendingChat 종류. */
export function draftKindForPath(pathname: string): PendingChatKind | null {
  const clean = pathname.replace(/\/+$/, '') || '/'
  return PAGE_DRAFT_KIND[clean] ?? null
}

/**
 * url 이 상담사 페이지이고 저장된 질문이 있으면 `?draft=질문` 을 붙여 돌려준다.
 * 이미 `q`(자동 전송) 나 `draft` 가 있으면 건드리지 않는다. 상대 경로는 상대 경로로,
 * 절대 경로는 절대 경로로 돌려준다.
 */
export function withCarriedDraft(url: string): string {
  if (typeof window === 'undefined' || !url) return url
  let parsed: URL
  try {
    parsed = new URL(url, window.location.origin)
  } catch {
    return url
  }
  if (parsed.origin !== window.location.origin) return url
  const kind = draftKindForPath(parsed.pathname)
  if (!kind) return url
  if (parsed.searchParams.has('q') || parsed.searchParams.has(COUNSELOR_DRAFT_PARAM)) return url
  const question = readCounselorDraftParam(pendingQuestion(kind)).slice(0, CARRY_DRAFT_MAX).trim()
  if (!question) return url
  parsed.searchParams.set(COUNSELOR_DRAFT_PARAM, question)
  const isAbsolute = /^[a-z][a-z0-9+.-]*:/i.test(url)
  return isAbsolute ? parsed.toString() : `${parsed.pathname}${parsed.search}${parsed.hash}`
}

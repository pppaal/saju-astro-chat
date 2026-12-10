'use client'

// 봇이 숨긴 댓글 — 사기·사칭 자동 숨김(결정론 규칙) 목록 + [숨김 해제] 버튼.
// GET/POST /api/admin/social/comments (관리자 인증 + CSRF). 해제한 댓글은 봇이 다시 숨기지 않는다.
// 숨김은 삭제가 아니다 — 작성자 본인에게는 계속 보이고, 해제하면 모두에게 다시 보인다.

import { useCallback, useEffect, useState } from 'react'

interface HiddenItem {
  platform: 'threads' | 'instagram'
  commentId: string
  postExternalId: string
  permalink?: string
  rule: string
  excerpt: string
  at: string
  unhiddenAt?: string
  unhiddenBy?: string
}

interface HiddenView {
  hidden: HiddenItem[]
  autoHide: { enabled: boolean; dailyLimit: number; today: number; dayKey: string }
}

const RULE_LABEL: Record<string, string> = {
  handle_solicit: '@핸들 연락 권유',
  contact_solicit: '전화·이메일·지갑 권유',
  messenger: '메신저 연락 권유',
  spell_caster: '주문사(spell caster)',
  self_solicit: '"DM 주세요" 권유',
}

function shortTime(iso: string): string {
  return iso.slice(0, 16).replace('T', ' ')
}

export default function HiddenCommentsPanel() {
  const [view, setView] = useState<HiddenView | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/social/comments', { cache: 'no-store' })
      const json = (await res.json().catch(() => null)) as { data?: HiddenView } | null
      if (json?.data?.hidden) setView(json.data)
    } catch {
      /* 목록 실패는 치명적이지 않음 — 조용히 스킵 */
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const unhide = async (item: HiddenItem) => {
    const key = `${item.platform}:${item.commentId}`
    setBusy(key)
    setError(null)
    try {
      const res = await fetch('/api/admin/social/comments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ platform: item.platform, commentId: item.commentId }),
      })
      const json = (await res.json().catch(() => null)) as {
        data?: HiddenView
        error?: { message?: string }
      } | null
      if (!res.ok) {
        setError(json?.error?.message ?? '숨김 해제에 실패했어요.')
        return
      }
      if (json?.data?.hidden) setView(json.data)
    } catch {
      setError('숨김 해제 중 오류가 발생했어요.')
    } finally {
      setBusy(null)
    }
  }

  if (!view) return null
  const a = view.autoHide
  return (
    <div
      className="mb-6 rounded-xl border border-stone-200 bg-white px-4 py-3 shadow-sm"
      data-testid="hidden-comments"
    >
      <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-stone-400">
        🙈 봇이 숨긴 댓글 (사기·사칭)
      </p>
      <p className="text-xs text-stone-600">
        {a.enabled
          ? `자동 숨김 켜짐 · 오늘 ${a.today}/${a.dailyLimit}`
          : '자동 숨김 꺼짐 — SOCIAL_AUTO_REPLY=on 이고 SOCIAL_AUTO_HIDE 가 off 가 아닐 때만 숨겨요.'}
        <span className="ml-1 text-stone-400">
          · 숨김은 삭제가 아니에요. 잘못 숨겼으면 [숨김 해제] — 다시 숨기지 않아요.
        </span>
      </p>
      {error ? <p className="mt-1 text-xs text-rose-600">{error}</p> : null}
      {view.hidden.length === 0 ? (
        <p className="mt-1.5 text-xs text-stone-400">숨긴 댓글 없음</p>
      ) : (
        <ul className="mt-2 max-h-72 space-y-1.5 overflow-y-auto">
          {view.hidden.map((h) => {
            const key = `${h.platform}:${h.commentId}`
            return (
              <li key={key} className="rounded-lg bg-stone-50 px-2.5 py-1.5 text-xs">
                <span className="mr-1.5 rounded bg-stone-200 px-1.5 py-0.5 font-semibold text-stone-700">
                  {RULE_LABEL[h.rule] ?? h.rule}
                </span>
                <span className="text-stone-500">
                  {h.platform} · {shortTime(h.at)}
                </span>
                <p className="mt-0.5 text-stone-700">{h.excerpt}</p>
                <div className="mt-0.5 flex flex-wrap items-center gap-2">
                  {h.permalink ? (
                    <a
                      href={h.permalink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-sky-700 underline"
                    >
                      글 열기 ↗
                    </a>
                  ) : null}
                  {h.unhiddenAt ? (
                    <span className="text-emerald-700">
                      숨김 해제됨 · {shortTime(h.unhiddenAt)}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void unhide(h)}
                      disabled={busy === key}
                      className="rounded-full border border-stone-300 bg-white px-2.5 py-0.5 font-medium text-stone-700 hover:bg-stone-100 disabled:opacity-50"
                    >
                      {busy === key ? '해제 중…' : '숨김 해제'}
                    </button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

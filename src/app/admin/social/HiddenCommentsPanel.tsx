'use client'

// 봇이 숨긴 댓글 — 사기·사칭 자동 숨김(결정론 규칙) 목록 + [숨김 해제] 버튼.
// GET/POST /api/admin/social/comments (관리자 인증 + CSRF). 해제한 댓글은 봇이 다시 숨기지 않는다.
// 숨김은 삭제가 아니다 — 작성자 본인에게는 계속 보이고, 해제하면 모두에게 다시 보인다.
// 그림자 모드(기본, SOCIAL_AUTO_HIDE 미설정): 규칙에 걸린 댓글을 "숨겼을 댓글" 로만 보여 준다 —
// 실제로 숨기지 않았으니 해제 버튼이 없다. 2주쯤 보고 잘못 고른 댓글이 없으면 on 으로.

import { useState } from 'react'
import { askAdmin } from '../adminErrorMessages'
import { FailedBox, LoadingBox, useAdminLoad } from '../LoadState'
import { formatKst } from '../agent/labels'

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
  /** 그림자 모드 기록 — 실제로 숨기지 않음 */
  shadow?: boolean
}

interface HiddenView {
  hidden: HiddenItem[]
  autoHide: {
    enabled: boolean
    mode?: 'off' | 'shadow' | 'on'
    dailyLimit: number
    today: number
    dayKey: string
  }
}

function statusLine(a: HiddenView['autoHide']): string {
  if (!a.enabled) {
    return '꺼져 있어요. 사기 댓글이 달려도 저절로 숨기지 않아요.'
  }
  if (a.mode === 'shadow') {
    return `연습 중이에요. 댓글을 숨기지 않고, 숨겼을 댓글만 적어 둬요. 오늘은 ${a.today}건이에요. 2주쯤 보고 잘못 고른 댓글이 없으면 사이트 설정에서 켜도 돼요.`
  }
  return `켜져 있어요. 오늘은 ${a.today}건 숨겼어요. 하루에 ${a.dailyLimit}건까지 숨겨요.`
}

const RULE_LABEL: Record<string, string> = {
  handle_solicit: '다른 계정으로 연락하라는 글',
  contact_solicit: '전화·이메일·지갑으로 부르는 글',
  messenger: '메신저로 부르는 글',
  spell_caster: '주술 광고',
  self_solicit: '‘DM 주세요’ 글',
}

const PLACE: Record<string, string> = { threads: '쓰레드', instagram: '인스타그램' }

const COMMENTS_URL = '/api/admin/social/comments'
const looksRight = (v: Partial<HiddenView>) => Array.isArray(v.hidden) && !!v.autoHide

export default function HiddenCommentsPanel() {
  const {
    data: view,
    loading,
    error: loadError,
    reload,
    update,
  } = useAdminLoad<HiddenView>(COMMENTS_URL, looksRight)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const unhide = async (item: HiddenItem) => {
    const key = `${item.platform}:${item.commentId}`
    setBusy(key)
    setError(null)
    const answer = await askAdmin<HiddenView>(COMMENTS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ platform: item.platform, commentId: item.commentId }),
    })
    setBusy(null)
    if (!answer.ok) setError(`댓글을 다시 보이게 하지 못했어요. ${answer.message}`)
    else if (looksRight(answer.data)) update(() => answer.data)
    else reload()
  }

  if (!view) {
    return loadError ? (
      <FailedBox what="봇이 숨긴 댓글을" reason={loadError} onRetry={reload} retrying={loading} />
    ) : (
      <div className="mb-6">
        <LoadingBox>봇이 숨긴 댓글을 불러오는 중…</LoadingBox>
      </div>
    )
  }
  const a = view.autoHide
  return (
    <div
      className="mb-6 rounded-xl border border-stone-200 bg-white px-4 py-3 shadow-sm"
      data-testid="hidden-comments"
    >
      <p className="mb-1 text-base font-semibold text-stone-600">🙈 봇이 숨긴 댓글 (사기·사칭)</p>
      <p className="text-base leading-relaxed text-stone-600">
        {statusLine(a)} 숨긴 댓글은 지워지지 않아요. 잘못 숨겼으면 ‘숨김 해제’를 눌러 주세요. 다시
        숨기지 않아요.
      </p>
      {error ? (
        <p role="alert" className="mt-2 rounded-xl bg-rose-50 px-4 py-3 text-base text-rose-800">
          {error}
        </p>
      ) : null}
      {loadError ? (
        <div className="mt-2">
          <FailedBox reason={loadError} onRetry={reload} retrying={loading} hasOlder />
        </div>
      ) : null}
      {view.hidden.length === 0 ? (
        <p className="mt-1.5 text-base text-stone-600">숨긴 댓글이 없어요.</p>
      ) : (
        <ul className="mt-2 max-h-72 space-y-1.5 overflow-y-auto">
          {view.hidden.map((h) => {
            const key = `${h.platform}:${h.commentId}`
            return (
              <li key={key} className="rounded-lg bg-stone-50 px-2.5 py-1.5 text-base">
                <span className="mr-1.5 inline-block rounded bg-stone-200 px-1.5 py-0.5 font-semibold text-stone-700">
                  {RULE_LABEL[h.rule] ?? '사기로 보이는 글'}
                </span>
                <span className="text-stone-500">
                  {PLACE[h.platform] ?? h.platform} · {formatKst(h.at)}
                </span>
                <p className="mt-0.5 text-stone-700">{h.excerpt}</p>
                <div className="mt-0.5 flex flex-wrap items-center gap-2">
                  {h.permalink ? (
                    <a
                      href={h.permalink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[44px] items-center font-medium text-sky-700 underline"
                    >
                      글 열기 ↗
                    </a>
                  ) : null}
                  {h.shadow ? (
                    <span className="text-amber-700">숨겼을 댓글이에요. 숨기지는 않았어요.</span>
                  ) : h.unhiddenAt ? (
                    <span className="text-emerald-700">
                      숨김 해제됨 · {formatKst(h.unhiddenAt)}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void unhide(h)}
                      disabled={busy === key}
                      className="min-h-[44px] rounded-full border border-stone-300 bg-white px-4 font-medium text-stone-700 hover:bg-stone-100 disabled:opacity-50"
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

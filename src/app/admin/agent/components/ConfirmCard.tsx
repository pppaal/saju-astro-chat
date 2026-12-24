'use client'

// 게시 확인 카드 — 에이전트가 게시를 "요청"만 하고, 실제 게시는 운영자가 여기서 [지금 게시]를
// 눌러야 일어난다(에이전트에게는 게시 함수가 없다). 보이는 글 그대로 게시되도록, 카드가 만들어진
// 뒤 초안이 바뀌면 서버가 409 draft_changed 로 거절한다. 30분이 지나면 만료.
// 답을 받지 못하면 올라갔는지 모르는 것이다 — "보내지 못했어요"라고 하지 않고 앱에서 보라고 한다.

import { useEffect, useState } from 'react'
import type { PublishCardView } from '@/lib/social/agent/contract'
import { NO_ANSWER } from '../../adminErrorMessages'
import {
  CARD_STATUS_KO,
  CHECK_FIRST,
  PLATFORM_KO,
  SCOPE_KO,
  countdown,
  cardResultKo,
  errorMessageKo,
  formatEt,
  formatKst,
  maybePosted,
  parseApiError,
  readJson,
  safeHttpsUrl,
  safeImageSrc,
  unwrapData,
} from '../labels'

const CARD_STATUS_STYLE: Record<PublishCardView['status'], string> = {
  pending: 'bg-amber-100 text-amber-800',
  published: 'bg-emerald-100 text-emerald-800',
  partial: 'bg-amber-100 text-amber-800',
  failed: 'bg-rose-100 text-rose-700',
  cancelled: 'bg-stone-200 text-stone-600',
  expired: 'bg-stone-200 text-stone-600',
}

function isCard(v: unknown): v is PublishCardView {
  if (!v || typeof v !== 'object') return false
  const o = v as Record<string, unknown>
  return typeof o.cardId === 'string' && typeof o.status === 'string'
}

function asRecord(v: unknown): Record<string, unknown> | null {
  return v && typeof v === 'object' ? (v as Record<string, unknown>) : null
}

/**
 * 성공 응답 data 가 { card, pausedWarning } 이거나 카드 자체인 경우, 그리고 오류 응답의
 * error.details.card(이미 처리된 카드의 현재 상태)까지 모두 받는다.
 */
function pickCard(json: unknown): PublishCardView | null {
  const data = unwrapData(json)
  if (isCard(data)) return data
  const o = asRecord(data)
  if (o && isCard(o.card)) {
    const warning = typeof o.pausedWarning === 'string' ? o.pausedWarning : null
    return warning && !o.card.pausedWarning ? { ...o.card, pausedWarning: warning } : o.card
  }
  const details = asRecord(asRecord(asRecord(json)?.error)?.details)
  if (details && isCard(details.card)) return details.card
  return null
}

export interface ConfirmCardProps {
  card: PublishCardView
  /** 카드 상태가 바뀌었을 때(게시·취소·만료) */
  onChange: (card: PublishCardView) => void
  /** 서버 상태와 어긋났을 때(409 등) 대화를 다시 읽게 한다 */
  onStale?: () => void
  /** 게시·취소 버튼을 누른 뒤(감사 로그 새로고침 등) */
  onAction?: () => void
}

export default function ConfirmCard({ card, onChange, onStale, onAction }: ConfirmCardProps) {
  const [now, setNow] = useState(() => Date.now())
  const [busy, setBusy] = useState<'confirm' | 'cancel' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [unanswered, setUnanswered] = useState<'confirm' | 'cancel' | null>(null)

  const isPending = card.status === 'pending'
  const left = isPending ? countdown(card.expiresAt, now) : null
  const expiredLocally = isPending && left === null

  useEffect(() => {
    if (!isPending) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [isPending])

  // 다시 읽은 카드가 대기 중이 아니면 결과를 아는 것이므로 "알 수 없어요"는 지운다.
  const problem =
    error ??
    (!isPending || !unanswered
      ? null
      : unanswered === 'confirm'
        ? `올라갔는지 알 수 없어요. ${card.platforms.map((p) => SCOPE_KO[p]).join('·')} ${CHECK_FIRST}`
        : `취소됐는지 알 수 없어요. ${NO_ANSWER}`)

  const act = async (kind: 'confirm' | 'cancel') => {
    setBusy(kind)
    setError(null)
    setUnanswered(null)
    try {
      const res = await fetch(
        `/api/admin/social/agent/cards/${encodeURIComponent(card.cardId)}/${kind}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        }
      )
      const json = await readJson(res)
      if (!res.ok) {
        const parsed = parseApiError(json, res.status)
        // 올리다가 서버가 멈췄다. (redis_unavailable 은 올리기 전에 멈춘 것이다.)
        if (kind === 'confirm' && res.status >= 500 && parsed.code !== 'redis_unavailable') {
          setUnanswered(kind)
          onStale?.()
          return
        }
        // 카드 문맥에 맞는 문구: 404 는 "대화"가 아니라 "카드", 410 은 만료, draft_changed 는 고정 문구.
        // 그 밖에는 서버가 보낸 한국어(없으면 코드 라벨).
        setError(
          res.status === 404 || parsed.code === 'not_found'
            ? errorMessageKo('card_not_found')
            : res.status === 410 || parsed.code === 'expired'
              ? errorMessageKo('expired')
              : parsed.code === 'draft_changed'
                ? errorMessageKo('draft_changed')
                : parsed.messageKo
        )
        const returned = pickCard(json)
        if (returned) onChange(returned)
        else if (res.status === 410) onChange({ ...card, status: 'expired' })
        onStale?.()
        return
      }
      const updated = pickCard(json)
      if (updated) onChange(updated)
      else {
        setUnanswered(kind)
        onStale?.()
      }
    } catch {
      setUnanswered(kind)
      onStale?.()
    } finally {
      setBusy(null)
      onAction?.()
    }
  }

  const imageSrc = safeImageSrc(card.preview.imageUrl)
  const status = expiredLocally ? 'expired' : card.status

  return (
    <article
      aria-label="게시 확인 카드"
      className="rounded-2xl border border-emerald-200 bg-white p-3 shadow-sm sm:p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-base font-semibold text-emerald-800">📮 게시 확인 · {card.date}</p>
        <span
          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${CARD_STATUS_STYLE[status]}`}
        >
          {CARD_STATUS_KO[status]}
          {isPending && left ? ` · ${left} 남음` : ''}
        </span>
      </div>

      {card.pausedWarning && (isPending || busy) ? (
        <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-base text-amber-900">
          ⚠️ {card.pausedWarning}
        </p>
      ) : null}

      <div className="mt-2 flex gap-3">
        {imageSrc ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={imageSrc}
            alt="카드 이미지"
            width={56}
            height={70}
            loading="lazy"
            className="h-[70px] w-14 shrink-0 rounded-md border border-stone-200 object-cover"
          />
        ) : null}
        <div className="min-w-0 flex-1">
          <p className="break-words text-base font-semibold text-stone-900">{card.hook}</p>
          <div className="mt-1 flex flex-wrap gap-1">
            {card.platforms.map((p) => (
              <span
                key={p}
                className="rounded bg-stone-900 px-1.5 py-0.5 text-[11px] font-medium text-white"
              >
                {PLATFORM_KO[p]}
              </span>
            ))}
            <span className="text-[11px] text-stone-400" title={card.draftId}>
              초안 {card.draftId.slice(0, 8)}
            </span>
          </div>
        </div>
      </div>

      <div className="mt-2 space-y-2">
        {card.platforms.map((p) => {
          const text = card.preview[p]
          return (
            <div key={p} className="rounded-xl bg-stone-50 p-2.5">
              <p className="mb-1 text-[11px] font-bold text-stone-600">{PLATFORM_KO[p]} 글</p>
              <p className="max-h-48 overflow-y-auto whitespace-pre-wrap break-words text-base text-stone-800">
                {text || '(미리보기 없음)'}
              </p>
            </div>
          )
        })}
      </div>

      {card.results && card.results.length > 0 ? (
        <ul className="mt-2 space-y-1">
          {card.results.map((r) => {
            const href = safeHttpsUrl(r.url)
            return (
              <li key={r.platform} className="text-base">
                <span className="font-semibold text-stone-700">{PLATFORM_KO[r.platform]}</span>{' '}
                {r.ok ? (
                  href ? (
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[44px] items-center font-medium text-emerald-700 underline"
                    >
                      ✓ 게시됨 — 보기 ↗
                    </a>
                  ) : (
                    <span className="text-emerald-700">✓ 게시됨</span>
                  )
                ) : (
                  <span className="text-rose-700">
                    {maybePosted(r)
                      ? `올라갔는지 알 수 없어요. ${CHECK_FIRST}`
                      : `✕ ${cardResultKo(r.skipped ?? r.error)}`}
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      ) : null}

      {problem ? (
        <p role="alert" className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-base text-rose-800">
          {problem}
        </p>
      ) : null}

      {isPending && !expiredLocally ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void act('confirm')}
            disabled={busy !== null}
            className="rounded-full bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-50"
          >
            {busy === 'confirm' ? '게시하는 중…' : '지금 게시'}
          </button>
          <button
            type="button"
            onClick={() => void act('cancel')}
            disabled={busy !== null}
            className="rounded-full bg-stone-100 px-4 py-2 text-sm font-medium text-stone-600 transition hover:bg-stone-200 disabled:opacity-50"
          >
            {busy === 'cancel' ? '취소하는 중…' : '취소'}
          </button>
        </div>
      ) : null}

      <p className="mt-2 text-[11px] text-stone-400">
        {isPending
          ? `${formatEt(card.expiresAt)} (${formatKst(card.expiresAt)})까지 유효`
          : card.handledAt
            ? `${formatKst(card.handledAt)}${card.handledBy ? ` · ${card.handledBy}` : ''}`
            : ''}
      </p>
    </article>
  )
}

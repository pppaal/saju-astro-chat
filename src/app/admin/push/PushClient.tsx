'use client'

// 푸시 진단 콘솔 — "알림이 안 와요"의 원인을 세 칸(설정/구독/크론)으로 좁히고,
// 이 브라우저에서 알림을 켜고, 본인에게 테스트를 즉시 쏴 본다.

import { useState } from 'react'
import { subscribeToDailyFortunePush, type PushSubscribeStatus } from '@/lib/push/subscribe'
import { askAdmin } from '../adminErrorMessages'
import { FailedBox, LoadingBox, useAdminLoad } from '../LoadState'

interface MySub {
  id: string
  locale: string
  lastSentAt: string | null
  failCount: number
  createdAt: string
}
interface Diagnostics {
  vapidConfigured: boolean
  cronSecretSet: boolean
  subscriptions: { total: number; active: number; failing?: number }
  /** 관리자 본인 구독을 뺀 실제 발송 결과 */
  delivery?: { lastSentAt: string | null; sentLast24h: number }
  mine: MySub[]
}

// 매일 아침 발송 기준 — 26시간 넘게 아무에게도 안 나갔으면 확인 필요.
const STALE_SEND_MS = 26 * 60 * 60 * 1000

const formatKst = (iso: string) => new Date(iso).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })

function Row({
  ok,
  label,
  detail,
  settingNames,
}: {
  ok: boolean
  label: string
  detail: string
  /** 빠진 설정의 영문 이름 — 고치는 사람에게만 필요하므로 접어 둔다. */
  settingNames?: string
}) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-stone-100 py-3 last:border-0">
      <div className="min-w-0">
        <p className="text-base font-medium text-stone-800">{label}</p>
        <p className="mt-0.5 text-base leading-relaxed text-stone-600">{detail}</p>
        {!ok && settingNames && (
          <details className="text-stone-500">
            <summary className="flex min-h-[44px] cursor-pointer items-center text-base underline underline-offset-2">
              고칠 때 필요한 설정 이름
            </summary>
            <p className="break-all font-mono text-[13px]">{settingNames}</p>
          </details>
        )}
      </div>
      <span
        className={`shrink-0 rounded-full px-2.5 py-1 text-base font-semibold ${
          ok ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'
        }`}
      >
        {ok ? '정상' : '확인 필요'}
      </span>
    </div>
  )
}

const TURN_ON_RESULT: Record<PushSubscribeStatus, string> = {
  subscribed: '이 브라우저에서 알림을 켰어요. 이제 테스트 알림을 보내 보세요.',
  unsubscribed: '이 브라우저의 알림이 꺼져 있어요. 다시 눌러서 켜 주세요.',
  denied: '브라우저가 알림을 막고 있어요. 사이트 권한에서 알림을 허용한 뒤 다시 눌러 주세요.',
  unsupported:
    '이 브라우저에서는 알림을 켤 수 없어요. 아이폰은 사이트를 홈 화면에 추가하고, 그 아이콘으로 열어서 눌러 주세요.',
  not_configured: '알림을 보내는 설정이 빠져 있어서 켤 수 없어요. 사이트 설정을 먼저 고쳐야 해요.',
  error: '알림을 켜지 못했어요. 이 화면을 새로 연 뒤 다시 눌러 주세요.',
}

/** 테스트 알림 결과 — 한 대에도 못 보냈는데 "보냈어요"라고 하지 않는다. */
function testResult(s: { sent: number; failed: number; pruned: number }): string {
  const missed = s.failed + s.pruned
  if (s.sent === 0)
    return "테스트 알림을 보내지 못했어요. '이 브라우저에서 알림 켜기'를 다시 누른 뒤 보내 주세요."
  return `테스트 알림을 ${s.sent}곳에 보냈어요. 알림이 떴는지 봐 주세요.${
    missed > 0 ? ` ${missed}곳에는 보내지 못했어요.` : ''
  }`
}

export default function PushClient() {
  const {
    data: diag,
    loading,
    error,
    reload,
  } = useAdminLoad<Diagnostics>(
    '/api/admin/push',
    (d) => Array.isArray(d.mine) && !!d.subscriptions
  )
  const [busy, setBusy] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)

  const enable = async () => {
    setBusy('enable')
    setMsg(null)
    try {
      // 이미 이 계정에 구독이 있으면 그 언어를 유지하고, 없으면 사이트 기본(영어)
      // 로 켠다. 예전엔 항상 'ko' 로 덮어써서 관리자 본인 알림이 고객과 다른
      // 언어로 와, 테스트가 고객이 받는 알림을 보여주지 못했다.
      const locale: 'ko' | 'en' = diag?.mine[0]?.locale === 'ko' ? 'ko' : 'en'
      const result = await subscribeToDailyFortunePush(locale)
      setMsg(TURN_ON_RESULT[result.status])
      reload()
    } catch {
      setMsg(TURN_ON_RESULT.error)
    } finally {
      setBusy(null)
    }
  }

  const sendTest = async () => {
    setBusy('test')
    setMsg(null)
    const answer = await askAdmin<{ summary?: { sent: number; failed: number; pruned: number } }>(
      '/api/admin/push',
      { method: 'POST' }
    )
    setBusy(null)
    if (!answer.ok) {
      setMsg(`테스트 알림을 보내지 못했어요. ${answer.message}`)
      return
    }
    setMsg(
      answer.data.summary
        ? testResult(answer.data.summary)
        : '보냈는지 알 수 없어요. 알림이 떴는지 봐 주세요.'
    )
    reload()
  }

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-xl font-semibold text-stone-900">푸시 진단</h1>
        <p className="mt-1 text-base leading-relaxed text-stone-600">
          알림이 안 오면 아래에서 &lsquo;확인 필요&rsquo;인 줄을 봐 주세요. 크레딧을 너무 많이 쓰면
          여기서 알림을 켠 기기로 알려 드려요. 사이트에 새 오류가 생겼을 때도 알려 드리는지는 자동화
          상태 화면에 적혀 있어요.
        </p>
      </div>

      {error && (
        <FailedBox
          what="알림 상태를"
          reason={error}
          onRetry={reload}
          retrying={loading}
          hasOlder={!!diag}
        />
      )}

      {!diag ? (
        error ? null : (
          <LoadingBox />
        )
      ) : (
        <>
          <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
            <Row
              ok={diag.vapidConfigured}
              label="① 알림을 보내는 설정"
              detail={
                diag.vapidConfigured
                  ? '설정되어 있어요.'
                  : '설정이 빠져 있어서 알림을 보낼 수 없어요. 사이트 설정을 고쳐야 해요.'
              }
              settingNames="VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT"
            />
            <Row
              ok={diag.mine.length > 0}
              label="② 이 계정의 구독 (모든 기기)"
              detail={
                diag.mine.length > 0
                  ? `${diag.mine.length}곳에서 알림을 받아요. 마지막으로 보낸 때: ${
                      diag.mine[0].lastSentAt ? formatKst(diag.mine[0].lastSentAt) : '아직 없어요'
                    }`
                  : "알림을 켠 곳이 없어요. 아래 '이 브라우저에서 알림 켜기'를 눌러 주세요."
              }
            />
            <Row
              ok={diag.cronSecretSet}
              label="③ 매일 저절로 보내는 설정"
              detail={
                diag.cronSecretSet
                  ? '설정되어 있어요. 정말 보냈는지는 ④에서 봐 주세요.'
                  : '설정이 빠져 있어서 매일 보내는 알림이 나가지 않아요. 사이트 설정을 고쳐야 해요.'
              }
              settingNames="CRON_SECRET"
            />
            {diag.delivery && (
              <Row
                ok={
                  diag.delivery.lastSentAt !== null &&
                  Date.now() - new Date(diag.delivery.lastSentAt).getTime() <= STALE_SEND_MS
                }
                label="④ 마지막 자동 발송"
                detail={
                  diag.delivery.lastSentAt
                    ? `${formatKst(diag.delivery.lastSentAt)} · 최근 24시간 ${
                        diag.delivery.sentLast24h
                      }개 구독에 발송됨 (내 구독 제외)`
                    : '아직 고객에게 보낸 알림이 없어요.'
                }
              />
            )}
            <div className="mt-3 text-xs text-stone-500">
              전체 구독 {diag.subscriptions.total}개 · 활성 {diag.subscriptions.active}개
              {diag.subscriptions.failing !== undefined &&
                ` · 최근 발송 실패 중 ${diag.subscriptions.failing}개 (5회 연속 실패 시 자동 삭제)`}
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void enable()}
              disabled={busy !== null}
              className="rounded-full bg-stone-900 px-4 py-2 text-sm font-medium text-white hover:bg-stone-700 disabled:opacity-50"
            >
              {busy === 'enable' ? '켜는 중…' : '이 브라우저에서 알림 켜기'}
            </button>
            <button
              type="button"
              onClick={() => void sendTest()}
              disabled={busy !== null || diag.mine.length === 0}
              className="rounded-full bg-violet-600 px-4 py-2 text-sm font-medium text-white hover:bg-violet-500 disabled:opacity-50"
            >
              {busy === 'test' ? '발송 중…' : '나에게 테스트 발송'}
            </button>
          </div>

          {msg ? (
            <div
              role="status"
              className="mt-4 rounded-lg bg-stone-100 px-4 py-3 text-base leading-relaxed text-stone-800"
            >
              {msg}
            </div>
          ) : null}
        </>
      )}
    </div>
  )
}

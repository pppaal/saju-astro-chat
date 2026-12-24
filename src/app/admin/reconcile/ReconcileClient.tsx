'use client'

import { useState } from 'react'
import { askAdmin } from '../adminErrorMessages'
import { EmptyBox } from '../LoadState'

interface RowResult {
  sessionId: string
  status: string
  userId?: string
  email?: string | null
  pack?: string
  credits?: number
  paymentIntentId?: string
  detail?: string
}

interface ReconcileResponse {
  query: string
  apply: boolean
  sessionsFound: number
  summary: Record<string, number>
  results: RowResult[]
}

const STATUS_LABEL: Record<string, { text: string; cls: string }> = {
  ok: { text: '정상(이미 반영됨)', cls: 'bg-stone-100 text-stone-600' },
  missing: { text: '누락 — 복구 대상', cls: 'bg-amber-100 text-amber-800' },
  granted: { text: '복구됨(크레딧 지급)', cls: 'bg-emerald-100 text-emerald-800' },
  refunded: { text: '환불됨 — 건너뜀', cls: 'bg-stone-100 text-stone-500' },
  unpaid: { text: '미결제/보류', cls: 'bg-stone-100 text-stone-500' },
  not_credit_pack: { text: '크레딧팩 아님', cls: 'bg-stone-100 text-stone-400' },
  bad_metadata: { text: '결제에 팩 정보가 없음', cls: 'bg-rose-100 text-rose-700' },
  user_missing: { text: '유저 없음', cls: 'bg-rose-100 text-rose-700' },
  grant_failed: { text: '지급 실패', cls: 'bg-rose-100 text-rose-700' },
}

// 복구는 여러 번 눌러도 한 번만 들어가지만, 답을 못 받았을 땐 됐는지부터 확인하게 한다.
const APPLY_UNKNOWN =
  '답을 받지 못했어요. 크레딧이 이미 들어갔을 수 있어요. ‘점검’을 다시 눌러 확인해 주세요.'

export default function ReconcileClient({ initialQuery = '' }: { initialQuery?: string } = {}) {
  const [query, setQuery] = useState(initialQuery)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [data, setData] = useState<ReconcileResponse | null>(null)

  const run = async (apply: boolean) => {
    const q = query.trim()
    if (q.length < 3) {
      setError('결제 ID(pi_… / cs_… / ch_…)나 이메일을 넣어 주세요.')
      return
    }
    if (apply && !window.confirm('크레딧이 빠진 결제에 크레딧을 정말로 넣어 줄까요?')) {
      return
    }
    setLoading(true)
    setError(null)
    if (!apply) setData(null)
    try {
      const answer = await askAdmin<ReconcileResponse>('/api/admin/reconcile-purchase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: q, apply }),
      })
      if (!answer.ok) {
        setError(apply && answer.unknown ? APPLY_UNKNOWN : answer.message)
        return
      }
      setData(answer.data)
    } finally {
      setLoading(false)
    }
  }

  const missingCount = data?.results.filter((r) => r.status === 'missing').length ?? 0
  // '복구'는 같은 입력으로 '점검'을 돌려 누락이 나온 뒤에만 켠다(안내 문구와 동작 일치).
  const canApply =
    !loading && !!data && !data.apply && data.query === query.trim() && missingCount > 0

  return (
    <div className="mx-auto max-w-2xl">
      <header className="mb-6">
        <h1 className="text-xl font-semibold tracking-tight text-stone-900">결제 점검·복구</h1>
        <p className="mt-2 text-base leading-relaxed text-stone-600">
          Stripe에는 결제가 있는데 크레딧이 안 들어간 결제를 찾아서 크레딧을 넣어 줘요. Stripe 결제
          ID(<span className="font-mono">pi_…</span> / <span className="font-mono">cs_…</span> /{' '}
          <span className="font-mono">ch_…</span>)나 산 사람의 이메일을 넣어 주세요.
        </p>
      </header>

      <div className="space-y-3 rounded-2xl border border-stone-200 bg-white p-5">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="pi_3Q… / cs_… / ch_… / buyer@email.com"
          className="min-h-[44px] w-full rounded-lg border border-stone-300 bg-white px-3 py-2 font-mono text-base focus:border-stone-500 focus:outline-none"
          autoComplete="off"
          autoCapitalize="none"
        />
        {/* !px-2 — globals.css 가 폰에서 버튼 여백을 넓혀, 360px 에서 글자가 끝에 붙는다. */}
        <div className="flex gap-2">
          <button
            onClick={() => run(false)}
            disabled={loading}
            className="flex-1 whitespace-nowrap rounded-full border border-stone-300 bg-white !px-2 py-2.5 text-sm font-medium text-stone-700 transition hover:bg-stone-100 disabled:opacity-50"
          >
            {loading ? '확인 중…' : '점검 (확인만)'}
          </button>
          <button
            onClick={() => run(true)}
            disabled={!canApply}
            title={
              canApply ? undefined : '먼저 같은 입력으로 점검해 누락 건이 나와야 복구할 수 있어요'
            }
            className="flex-1 whitespace-nowrap rounded-full bg-stone-900 !px-2 py-2.5 text-sm font-medium text-white transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-40"
          >
            복구 (크레딧 지급)
          </button>
        </div>
        <p className="text-base leading-relaxed text-stone-600">
          먼저 ‘점검’을 눌러 빠진 크레딧이 있는지 봐 주세요. 있으면 ‘복구’를 누를 수 있어요. 여러 번
          눌러도 크레딧은 한 번만 들어가요. 환불한 결제는 건너뛰어요.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-base leading-relaxed text-rose-800"
        >
          {error}
        </div>
      )}

      {data && (
        <section className="mt-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold uppercase tracking-wide text-stone-500">
              결과 — Stripe 세션 {data.sessionsFound}건{data.apply ? ' · 복구 실행' : ' · 점검'}
            </h2>
            {!data.apply && missingCount > 0 && (
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-base font-medium text-amber-800">
                누락 {missingCount}건 — “복구” 누르세요
              </span>
            )}
          </div>

          {data.results.length === 0 ? (
            <EmptyBox>
              Stripe에서 이 결제를 찾지 못했어요. 결제 ID나 이메일을 다시 확인해 주세요.
            </EmptyBox>
          ) : (
            <div className="space-y-2">
              {data.results.map((r) => {
                const label = STATUS_LABEL[r.status] || {
                  text: '확인 필요',
                  cls: 'bg-amber-100 text-amber-800',
                }
                return (
                  <div
                    key={r.sessionId}
                    className="rounded-xl border border-stone-200 bg-white p-4 text-base"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className={`rounded-full px-2.5 py-0.5 font-medium ${label.cls}`}>
                        {label.text}
                      </span>
                      {typeof r.credits === 'number' && (
                        <span className="font-mono tabular-nums text-stone-700">
                          {r.pack} · +{r.credits} 크레딧
                        </span>
                      )}
                    </div>
                    <dl className="mt-2 space-y-1 text-stone-500">
                      {r.email !== undefined && (
                        <div className="flex justify-between gap-2">
                          <dt>구매자</dt>
                          <dd className="break-all font-mono text-stone-700">
                            {r.email || r.userId || '—'}
                          </dd>
                        </div>
                      )}
                      {r.userId && (
                        <div className="flex justify-between gap-2">
                          <dt>유저 ID</dt>
                          <dd className="break-all font-mono text-stone-500">{r.userId}</dd>
                        </div>
                      )}
                      {r.paymentIntentId && (
                        <div className="flex justify-between gap-2">
                          <dt>결제 ID</dt>
                          <dd className="break-all font-mono text-stone-500">
                            {r.paymentIntentId}
                          </dd>
                        </div>
                      )}
                      {/* 서버의 비고는 영어 코드일 때가 있다 — 한국어로 쓴 것만 보여 준다. */}
                      {r.detail && /[가-힣]/.test(r.detail) && (
                        <div className="flex justify-between gap-2">
                          <dt>비고</dt>
                          <dd className="text-stone-500">{r.detail}</dd>
                        </div>
                      )}
                    </dl>
                  </div>
                )
              })}
            </div>
          )}
        </section>
      )}
    </div>
  )
}

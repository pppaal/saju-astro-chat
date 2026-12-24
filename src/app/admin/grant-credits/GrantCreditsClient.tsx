'use client'

import { useState } from 'react'
import { askAdmin } from '../adminErrorMessages'

interface GrantResult {
  success: boolean
  userId: string
  email: string | null
  name: string | null
  granted: number
  bonusBalanceAfter: number
  source: 'gift' | 'promotion'
  note: string | null
}

// 답을 못 받으면 서버가 이미 줬을 수도 있다 — 다시 누르라고 하면 두 번 들어간다.
const GRANT_UNKNOWN =
  '답을 받지 못했어요. 크레딧이 이미 들어갔을 수 있어요. 유저 검색에서 먼저 확인하고, 안 들어갔을 때만 다시 눌러 주세요.'

export default function GrantCreditsClient({
  initialUserId = '',
  embedded = false,
}: {
  initialUserId?: string
  embedded?: boolean
} = {}) {
  const [userIdOrEmail, setUserIdOrEmail] = useState(initialUserId)
  const [amount, setAmount] = useState<number>(10)
  const [source, setSource] = useState<'gift' | 'promotion'>('gift')
  const [note, setNote] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<GrantResult | null>(null)

  const canSubmit = userIdOrEmail.trim().length > 0 && amount >= 1 && !loading

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!canSubmit) return
    if (
      !window.confirm(
        `${userIdOrEmail.trim()} 에게 ${amount} 크레딧을 지급할까요? (만료: 3개월 후)`
      )
    ) {
      return
    }
    setLoading(true)
    setError(null)
    setResult(null)
    try {
      const answer = await askAdmin<GrantResult>('/api/admin/grant-credits', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userIdOrEmail: userIdOrEmail.trim(),
          amount,
          source,
          note: note.trim() || undefined,
        }),
      })
      if (!answer.ok) {
        setError(answer.unknown ? GRANT_UNKNOWN : answer.message)
        return
      }
      setResult(answer.data)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className={embedded ? '' : 'mx-auto max-w-xl px-5 py-10'}>
      {!embedded && (
        <header className="mb-6">
          <h1 className="text-xl font-semibold tracking-tight text-stone-900">
            크레딧 충전 (어드민)
          </h1>
          <p className="mt-2 text-base leading-relaxed text-stone-600">
            유저 이메일이나 유저 ID를 넣으면 보너스 크레딧을 바로 줄 수 있어요. 3개월 뒤에 사라져요.
            테스트·사과 보상·프로모션 때 써요.
          </p>
        </header>
      )}

      <form
        onSubmit={onSubmit}
        className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5"
      >
        <label className="block">
          <span className="text-base font-medium text-stone-800">유저 이메일 또는 유저 ID</span>
          <input
            type="text"
            value={userIdOrEmail}
            onChange={(e) => setUserIdOrEmail(e.target.value)}
            placeholder="user@example.com 또는 유저 ID"
            className="mt-1 min-h-[44px] w-full rounded-lg border border-stone-300 bg-white px-3 py-2 font-mono text-base focus:border-stone-500 focus:outline-none"
            autoComplete="off"
          />
          <span className="mt-1 block text-base leading-relaxed text-stone-600">
            @가 있으면 이메일로, 없으면 유저 ID로 찾아요.
          </span>
        </label>

        <label className="block">
          <span className="text-base font-medium text-stone-800">크레딧 수량</span>
          <input
            type="number"
            min={1}
            max={10000}
            value={amount}
            onChange={(e) => setAmount(Math.max(1, parseInt(e.target.value || '0', 10) || 0))}
            className="mt-1 min-h-[44px] w-full rounded-lg border border-stone-300 bg-white px-3 py-2 font-mono text-base focus:border-stone-500 focus:outline-none"
          />
        </label>

        <label className="block">
          <span className="text-base font-medium text-stone-800">어떤 지급인가요?</span>
          <select
            value={source}
            onChange={(e) => setSource(e.target.value as 'gift' | 'promotion')}
            className="mt-1 min-h-[44px] w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-base focus:border-stone-500 focus:outline-none"
          >
            <option value="gift">선물 (사과 보상·테스트)</option>
            <option value="promotion">프로모션</option>
          </select>
        </label>

        <label className="block">
          <span className="text-base font-medium text-stone-800">메모 (선택)</span>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="예: 결제 실패 보상 / QA 테스트"
            maxLength={500}
            className="mt-1 min-h-[44px] w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-base focus:border-stone-500 focus:outline-none"
          />
          <span className="mt-1 block text-base leading-relaxed text-stone-600">
            감사로그에 남아서 관리자만 봐요. 받는 사람에게는 보이지 않아요.
          </span>
        </label>

        <button
          type="submit"
          disabled={!canSubmit}
          className="w-full rounded-full bg-stone-900 px-4 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:bg-stone-400"
        >
          {loading ? '지급 중…' : '크레딧 지급'}
        </button>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-base leading-relaxed text-rose-800"
          >
            {error}
          </div>
        )}

        {result && (
          <div className="space-y-2 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-base text-emerald-900">
            <div className="font-semibold text-emerald-800">충전 완료</div>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-1">
              <dt className="text-emerald-700">대상</dt>
              <dd className="text-right">{result.name || '—'}</dd>
              <dt className="text-emerald-700">이메일</dt>
              <dd className="text-right break-all font-mono text-[12px]">{result.email || '—'}</dd>
              <dt className="text-emerald-700">지급</dt>
              <dd className="text-right font-mono font-semibold">+{result.granted}</dd>
              <dt className="text-emerald-700">보너스 잔액</dt>
              <dd className="text-right font-mono">{result.bonusBalanceAfter}</dd>
              <dt className="text-emerald-700">종류</dt>
              <dd className="text-right">{result.source === 'promotion' ? '프로모션' : '선물'}</dd>
              <dt className="text-emerald-700">유저 ID</dt>
              <dd className="text-right break-all font-mono text-[11px]">{result.userId}</dd>
            </dl>
          </div>
        )}
      </form>

      <p className="mt-6 text-base leading-relaxed text-stone-600">
        ※ 준 크레딧은 다른 보너스 크레딧과 똑같아요. 3개월 뒤에 사라지고, 쓸 때 먼저 줄어들어요.
        결제가 아니라서 Stripe에는 남지 않아요. 누가 언제 줬는지는 감사로그에 남아요.
      </p>
    </div>
  )
}

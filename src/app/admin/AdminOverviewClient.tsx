'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'

interface Overview {
  generatedAt: string
  users: {
    total: number
    today: number
    last7d: number
    last30d: number
    activeToday: number
    paying: number
    /** 결제한 팩이 전부 환불된 유저를 뺀 결제 유저 수. */
    payingNet?: number
  }
  readings: { total: number; today: number }
  credits: { outstanding: number }
  purchases: {
    total: number
    today: number
    last7d: number
    last30d: number
    /** 위 건수에 포함된 환불 건(같은 기간). */
    refunded?: { total: number; today: number; last7d: number; last30d: number }
  }
  signupsDaily: { date: string; count: number }[]
}

// 배열 데이터를 CSV 로 직렬화해 즉시 다운로드 (브라우저). 추가 API 불필요.
function downloadCsv(filename: string, rows: Record<string, unknown>[]) {
  if (rows.length === 0) return
  const headers = Object.keys(rows[0])
  const esc = (v: unknown) => {
    const s = v === null || v === undefined ? '' : String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const csv = [headers.join(','), ...rows.map((r) => headers.map((h) => esc(r[h])).join(','))].join(
    '\n'
  )
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

// 카드 클릭 시 펼쳐지는 유저 행. 세그먼트에 따라 일부 필드만 채워진다.
interface UserRow {
  id: string
  email: string | null
  name: string | null
  createdAt?: string
  readings?: number
  creditsUsed?: number
  lastActiveAt?: string | null
  // 결제 유저 세그먼트 전용
  lastPaidAt?: string | null
  paidCount?: number
  refundedCount?: number
  allRefunded?: boolean
}

// 결제 카드 드릴다운: 개별 결제 건(구매자 + 금액 + 일시). 같은 사람이 여러 번
// 결제하면 여러 행.
interface PurchaseRow {
  id: string
  userId: string
  email: string | null
  name: string | null
  amount: number
  stripePaymentId: string | null
  createdAt: string
  refunded?: boolean
  refundReason?: string | null
}

// 결제 카드 라벨 → /api/admin/purchases 의 window 파라미터.
const PURCHASE_WINDOW: Record<string, { window: string; title: string }> = {
  'purchases-all': { window: 'all', title: '전체 결제 내역' },
  'purchases-today': { window: 'today', title: '오늘 결제 내역' },
  'purchases-7d': { window: '7d', title: '최근 7일 결제 내역' },
  'purchases-30d': { window: '30d', title: '최근 30일 결제 내역' },
}

const SEGMENT_TITLE: Record<string, string> = {
  total: '총 회원',
  today: '오늘 신규',
  '7d': '최근 7일 신규',
  '30d': '최근 30일 신규',
  'active-today': '오늘 활성 유저',
  paying: '결제 유저',
}

// 어드민 표기 시간대 — API 의 "오늘"·일별 경계(@/lib/admin/businessDay)와 같은 한국시간.
const KST = 'Asia/Seoul'

// 구매 건수 카드의 환불 표기 — 건수는 총액 기준이라 환불 건도 포함돼 있다.
function refundHint(n: number | undefined): string | undefined {
  return typeof n === 'number' && n > 0 ? `환불 ${n}건 포함` : undefined
}

function fmt(n: number | undefined): string {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '—'
  return n.toLocaleString('ko-KR')
}

function Stat({
  label,
  value,
  hint,
  accent,
  onClick,
  expanded,
}: {
  label: string
  value: string
  hint?: string
  accent?: boolean
  onClick?: () => void
  expanded?: boolean
}) {
  const base = accent
    ? 'rounded-2xl border border-stone-900 bg-stone-900 p-5 text-white shadow-sm'
    : 'rounded-2xl border border-stone-200 bg-white p-5 shadow-sm'
  const clickable = onClick ? ' cursor-pointer text-left transition hover:border-stone-400' : ''

  const inner = (
    <>
      <div className={accent ? 'text-[13px] text-stone-300' : 'text-[13px] text-stone-500'}>
        {label}
      </div>
      <div className="mt-2 font-mono text-2xl font-semibold tabular-nums">{value}</div>
      <div className="mt-1 text-[12px] text-stone-400">
        {hint}
        {onClick && (
          <span className={hint ? 'ml-1 text-stone-500' : 'text-stone-500'}>
            {hint ? '· ' : ''}
            {expanded ? '닫기' : '누구?'}
          </span>
        )}
      </div>
    </>
  )

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={base + clickable} aria-expanded={expanded}>
        {inner}
      </button>
    )
  }
  return <div className={base}>{inner}</div>
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-4">
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-stone-500">{title}</h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{children}</div>
    </section>
  )
}

// 펼쳐진 유저 목록 패널. active-today 는 활동 컬럼, 나머지는 가입일 컬럼.
function UserListPanel({
  seg,
  count,
  users,
  loading,
  error,
}: {
  seg: string
  count: number | null
  users: UserRow[] | null
  loading: boolean
  error: string | null
}) {
  const isActive = seg === 'active-today'
  const isPaying = seg === 'paying'
  const capped = count !== null && users !== null && count > users.length
  return (
    <section className="mb-8">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-stone-500">
          {SEGMENT_TITLE[seg] || seg}
          {count !== null && ` (${fmt(count)}명${capped ? `, 최근 ${users!.length}명 표시` : ''})`}
        </h2>
        {users && users.length > 0 && (
          <button
            onClick={() =>
              downloadCsv(
                `${seg}-users.csv`,
                users.map((u) => ({
                  id: u.id,
                  email: u.email ?? '',
                  name: u.name ?? '',
                  createdAt: u.createdAt ?? '',
                  readings: u.readings ?? '',
                  ...(isActive ? { creditsUsed: u.creditsUsed ?? '' } : {}),
                  ...(isPaying
                    ? {
                        lastPaidAt: u.lastPaidAt ?? '',
                        paidCount: u.paidCount ?? '',
                        refundedCount: u.refundedCount ?? '',
                      }
                    : {}),
                }))
              )
            }
            className="rounded-full border border-stone-300 bg-white px-3 py-1 text-[12px] font-medium text-stone-600 transition hover:bg-stone-100"
          >
            CSV 내보내기
          </button>
        )}
      </div>
      {loading ? (
        <div className="rounded-2xl border border-stone-200 bg-white p-10 text-center text-sm text-stone-500">
          불러오는 중…
        </div>
      ) : error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error}
        </div>
      ) : users && users.length > 0 ? (
        <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-stone-200 text-left text-[12px] uppercase text-stone-400">
                <th className="px-4 py-2 font-medium">이메일</th>
                <th className="px-4 py-2 font-medium">이름</th>
                <th className="px-4 py-2 text-right font-medium">
                  {isActive ? '오늘 활동' : isPaying ? '마지막 결제일' : '가입일'}
                </th>
                {isActive && <th className="px-4 py-2 text-right font-medium">마지막 활동</th>}
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-b border-stone-100 last:border-0">
                  <td className="px-4 py-2 font-mono text-[13px] text-stone-700">
                    {u.email || '—'}
                  </td>
                  <td className="px-4 py-2 text-stone-600">
                    {u.name || '—'}
                    {isPaying && u.allRefunded && (
                      <span className="ml-2 whitespace-nowrap rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700">
                        전부 환불
                      </span>
                    )}
                    {isPaying && !u.allRefunded && (u.refundedCount ?? 0) > 0 && (
                      <span className="ml-2 whitespace-nowrap text-[11px] text-stone-400">
                        환불 {u.refundedCount}/{u.paidCount}건
                      </span>
                    )}
                  </td>
                  {isActive ? (
                    <>
                      <td className="px-4 py-2 text-right font-mono tabular-nums text-stone-700">
                        <span className="whitespace-nowrap">{fmt(u.readings)}회</span>
                        {u.creditsUsed !== undefined && (
                          <span className="block whitespace-nowrap text-[11px] text-stone-400">
                            {fmt(u.creditsUsed)}크레딧
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2 text-right text-[13px] text-stone-500">
                        {u.lastActiveAt
                          ? new Date(u.lastActiveAt).toLocaleTimeString('ko-KR', {
                              hour: '2-digit',
                              minute: '2-digit',
                              timeZone: KST,
                            })
                          : '—'}
                      </td>
                    </>
                  ) : (
                    <td className="px-4 py-2 text-right text-[13px] text-stone-500">
                      {(() => {
                        const d = isPaying ? u.lastPaidAt : u.createdAt
                        return d ? new Date(d).toLocaleDateString('ko-KR', { timeZone: KST }) : '—'
                      })()}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="rounded-2xl border border-stone-200 bg-white p-10 text-center text-sm text-stone-400">
          해당하는 유저가 없습니다.
        </div>
      )}
    </section>
  )
}

// 결제 내역 패널. 구매자(이메일 or ID) + 금액(크레딧) + 일시. 결제유저 패널이
// 중복 제거된 '사람'을 보여주는 반면 여기는 결제 '건' 단위.
function PurchaseListPanel({
  segKey,
  count,
  purchases,
  loading,
  error,
}: {
  segKey: string
  count: number | null
  purchases: PurchaseRow[] | null
  loading: boolean
  error: string | null
}) {
  const meta = PURCHASE_WINDOW[segKey]
  const capped = count !== null && purchases !== null && count > purchases.length
  return (
    <section className="mb-8">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-stone-500">
          {meta?.title || '결제 내역'}
          {count !== null &&
            ` (${fmt(count)}건${capped ? `, 최근 ${purchases!.length}건 표시` : ''})`}
        </h2>
        {purchases && purchases.length > 0 && (
          <button
            onClick={() =>
              downloadCsv(
                `${segKey}.csv`,
                purchases.map((p) => ({
                  id: p.id,
                  userId: p.userId,
                  email: p.email ?? '',
                  name: p.name ?? '',
                  amount: p.amount,
                  stripePaymentId: p.stripePaymentId ?? '',
                  createdAt: p.createdAt,
                  refunded: p.refunded ? (p.refundReason ?? 'yes') : '',
                }))
              )
            }
            className="rounded-full border border-stone-300 bg-white px-3 py-1 text-[12px] font-medium text-stone-600 transition hover:bg-stone-100"
          >
            CSV 내보내기
          </button>
        )}
      </div>
      {loading ? (
        <div className="rounded-2xl border border-stone-200 bg-white p-10 text-center text-sm text-stone-500">
          불러오는 중…
        </div>
      ) : error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error}
        </div>
      ) : purchases && purchases.length > 0 ? (
        <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-stone-200 text-left text-[12px] uppercase text-stone-400">
                <th className="px-4 py-2 font-medium">구매자</th>
                <th className="hidden px-4 py-2 font-medium sm:table-cell">User ID</th>
                <th className="px-4 py-2 text-right font-medium">크레딧</th>
                <th className="px-4 py-2 text-right font-medium">결제일시</th>
              </tr>
            </thead>
            <tbody>
              {purchases.map((p) => (
                <tr key={p.id} className="border-b border-stone-100 last:border-0">
                  <td className="px-4 py-2 font-mono text-[13px] text-stone-700">
                    {p.email || p.name || '—'}
                  </td>
                  <td className="hidden px-4 py-2 font-mono text-[11px] text-stone-400 sm:table-cell">
                    {p.userId}
                  </td>
                  <td className="px-4 py-2 text-right font-mono tabular-nums text-stone-700">
                    {p.refunded && (
                      <span
                        title={p.refundReason ?? undefined}
                        className="mr-2 whitespace-nowrap rounded-full bg-rose-50 px-2 py-0.5 font-sans text-[11px] font-medium text-rose-700"
                      >
                        환불됨
                      </span>
                    )}
                    <span className={p.refunded ? 'text-stone-400 line-through' : undefined}>
                      +{fmt(p.amount)}
                    </span>
                  </td>
                  <td className="px-4 py-2 text-right text-[13px] text-stone-500">
                    {new Date(p.createdAt).toLocaleString('ko-KR', { timeZone: KST })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="rounded-2xl border border-stone-200 bg-white p-10 text-center text-sm text-stone-400">
          결제 내역이 없습니다.
        </div>
      )}
    </section>
  )
}

export default function AdminOverviewClient() {
  const [data, setData] = useState<Overview | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // 카드 클릭 드릴다운. 한 번에 하나의 세그먼트만 펼친다(다시 누르면 닫힘).
  const [openSegment, setOpenSegment] = useState<string | null>(null)
  const [cache, setCache] = useState<Record<string, { count: number; users: UserRow[] }>>({})
  // 로딩·오류는 세그먼트별로 — 공유 플래그면 첫 요청의 finally 가 두 번째
  // 세그먼트의 로딩까지 꺼서 "해당하는 유저가 없습니다"가 잠깐 떴다.
  const [segLoading, setSegLoading] = useState<Record<string, boolean>>({})
  const [segError, setSegError] = useState<Record<string, string | null>>({})

  // 결제 카드 드릴다운(결제 '건' 목록). 회원 세그먼트와 독립적으로 펼친다.
  const [openPurchase, setOpenPurchase] = useState<string | null>(null)
  const [purchaseCache, setPurchaseCache] = useState<
    Record<string, { count: number; purchases: PurchaseRow[] }>
  >({})
  const [purchaseLoading, setPurchaseLoading] = useState<Record<string, boolean>>({})
  const [purchaseError, setPurchaseError] = useState<Record<string, string | null>>({})

  const loadSegment = useCallback(
    async (seg: string) => {
      if (openSegment === seg) {
        setOpenSegment(null)
        return
      }
      setOpenSegment(seg)
      setSegError((prev) => ({ ...prev, [seg]: null }))
      if (cache[seg]) return // 이미 로드함
      setSegLoading((prev) => ({ ...prev, [seg]: true }))
      try {
        const url =
          seg === 'active-today' ? '/api/admin/active-users' : `/api/admin/users-by?segment=${seg}`
        const res = await fetch(url, { cache: 'no-store' })
        const json = await res.json()
        if (!res.ok) {
          const err = (json?.error || json) as { message?: string; code?: string }
          const msg = err?.message || err?.code || `요청 실패 (HTTP ${res.status})`
          setSegError((prev) => ({ ...prev, [seg]: msg }))
          return
        }
        const payload = (json?.data || json) as { count: number; users: UserRow[] }
        setCache((prev) => ({ ...prev, [seg]: { count: payload.count, users: payload.users } }))
      } catch (err) {
        const msg = err instanceof Error ? err.message : '알 수 없는 오류'
        setSegError((prev) => ({ ...prev, [seg]: msg }))
      } finally {
        setSegLoading((prev) => ({ ...prev, [seg]: false }))
      }
    },
    [openSegment, cache]
  )

  const loadPurchases = useCallback(
    async (segKey: string) => {
      if (openPurchase === segKey) {
        setOpenPurchase(null)
        return
      }
      setOpenPurchase(segKey)
      setPurchaseError((prev) => ({ ...prev, [segKey]: null }))
      if (purchaseCache[segKey]) return // 이미 로드함
      setPurchaseLoading((prev) => ({ ...prev, [segKey]: true }))
      try {
        const w = PURCHASE_WINDOW[segKey]?.window ?? 'all'
        const res = await fetch(`/api/admin/purchases?window=${w}`, { cache: 'no-store' })
        const json = await res.json()
        if (!res.ok) {
          const err = (json?.error || json) as { message?: string; code?: string }
          const msg = err?.message || err?.code || `요청 실패 (HTTP ${res.status})`
          setPurchaseError((prev) => ({ ...prev, [segKey]: msg }))
          return
        }
        const payload = (json?.data || json) as { count: number; purchases: PurchaseRow[] }
        setPurchaseCache((prev) => ({
          ...prev,
          [segKey]: { count: payload.count, purchases: payload.purchases },
        }))
      } catch (err) {
        const msg = err instanceof Error ? err.message : '알 수 없는 오류'
        setPurchaseError((prev) => ({ ...prev, [segKey]: msg }))
      } finally {
        setPurchaseLoading((prev) => ({ ...prev, [segKey]: false }))
      }
    },
    [openPurchase, purchaseCache]
  )

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/admin/overview', { cache: 'no-store' })
      const json = await res.json()
      if (!res.ok) {
        const err = (json?.error || json) as { message?: string; code?: string }
        setError(err?.message || err?.code || `요청 실패 (HTTP ${res.status})`)
        return
      }
      setData((json?.data || json) as Overview)
    } catch (err) {
      setError(err instanceof Error ? err.message : '알 수 없는 오류')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const SHORTCUTS = [
    { href: '/admin/users', title: '유저 검색', desc: '이메일·이름으로 찾아 상세 보기' },
    { href: '/admin/credits', title: '크레딧 관리', desc: '보너스 지급 · 크레딧팩 환불' },
    { href: '/admin/revenue', title: '매출', desc: '크레딧팩 매출 추정 · 환불' },
    { href: '/admin/dashboard', title: '상세 지표', desc: '서비스별 이용 · 소비 크레딧' },
  ]

  // 펼쳐진 세그먼트 패널 렌더 헬퍼 (해당 섹션의 세그먼트가 열렸을 때만).
  const renderPanel = (segments: string[]) => {
    if (!openSegment || !segments.includes(openSegment)) return null
    const c = cache[openSegment]
    return (
      <UserListPanel
        seg={openSegment}
        count={c?.count ?? null}
        users={c?.users ?? null}
        loading={Boolean(segLoading[openSegment])}
        error={segError[openSegment] ?? null}
      />
    )
  }

  return (
    <div>
      <div className="mb-6 flex items-end justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-stone-900">개요</h1>
          <p className="mt-1 text-sm text-stone-500">
            {data?.generatedAt
              ? `기준 ${new Date(data.generatedAt).toLocaleString('ko-KR', { timeZone: KST })} · 오늘·최근 N일은 한국시간 기준(오늘 포함)`
              : '실시간 운영 지표'}
          </p>
        </div>
        <button
          onClick={load}
          disabled={loading}
          className="rounded-full border border-stone-300 bg-white px-4 py-1.5 text-sm font-medium text-stone-700 transition hover:bg-stone-100 disabled:opacity-50"
        >
          {loading ? '새로고침 중…' : '새로고침'}
        </button>
      </div>

      {error && (
        <div className="mb-6 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading && !data ? (
        <div className="rounded-2xl border border-stone-200 bg-white p-10 text-center text-sm text-stone-500">
          불러오는 중…
        </div>
      ) : data ? (
        <>
          <Section title="회원">
            <Stat
              label="총 회원"
              value={fmt(data.users.total)}
              accent
              onClick={() => loadSegment('total')}
              expanded={openSegment === 'total'}
            />
            <Stat
              label="오늘 신규"
              value={fmt(data.users.today)}
              onClick={() => loadSegment('today')}
              expanded={openSegment === 'today'}
            />
            <Stat
              label="최근 7일 신규"
              value={fmt(data.users.last7d)}
              onClick={() => loadSegment('7d')}
              expanded={openSegment === '7d'}
            />
            <Stat
              label="최근 30일 신규"
              value={fmt(data.users.last30d)}
              onClick={() => loadSegment('30d')}
              expanded={openSegment === '30d'}
            />
          </Section>
          {renderPanel(['total', 'today', '7d', '30d'])}

          {data.signupsDaily && data.signupsDaily.some((d) => d.count > 0) && (
            <section className="mb-8">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-stone-500">
                  일별 신규 가입 (최근 30일 · 한국시간)
                </h2>
                <button
                  onClick={() => downloadCsv('signups-daily.csv', data.signupsDaily)}
                  className="rounded-full border border-stone-300 bg-white px-3 py-1 text-[12px] font-medium text-stone-600 transition hover:bg-stone-100"
                >
                  CSV 내보내기
                </button>
              </div>
              <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
                <div className="flex h-28 items-end gap-px">
                  {data.signupsDaily.map((d) => {
                    const max = Math.max(1, ...data.signupsDaily.map((x) => x.count))
                    return (
                      <div
                        key={d.date}
                        title={`${d.date}: ${d.count}명`}
                        className="flex-1 rounded-t bg-stone-800"
                        style={{
                          height: `${Math.max((d.count / max) * 100, d.count > 0 ? 4 : 0)}%`,
                        }}
                      />
                    )
                  })}
                </div>
                <div className="mt-2 flex justify-between text-[11px] text-stone-400">
                  <span>{data.signupsDaily[0]?.date.slice(5)}</span>
                  <span>{data.signupsDaily[data.signupsDaily.length - 1]?.date.slice(5)}</span>
                </div>
              </div>
            </section>
          )}

          <Section title="활동">
            <Stat
              label="오늘 활성 유저"
              value={fmt(data.users.activeToday)}
              hint="오늘 타로·상담·크레딧 사용"
              onClick={() => loadSegment('active-today')}
              expanded={openSegment === 'active-today'}
            />
            <Stat label="오늘 활동" value={fmt(data.readings.today)} hint="타로+상담" />
            <Stat label="총 활동" value={fmt(data.readings.total)} hint="타로+상담" />
          </Section>
          {renderPanel(['active-today'])}

          <Section title="결제 / 크레딧">
            <Stat
              label="결제 유저"
              value={fmt(data.users.paying)}
              hint={
                typeof data.users.payingNet === 'number' && data.users.payingNet < data.users.paying
                  ? `전부 환불한 유저 제외 시 ${fmt(data.users.payingNet)}명`
                  : '크레딧팩 구매자'
              }
              onClick={() => loadSegment('paying')}
              expanded={openSegment === 'paying'}
            />
            <Stat
              label="총 구매 건수"
              value={fmt(data.purchases.total)}
              hint={refundHint(data.purchases.refunded?.total)}
              onClick={() => loadPurchases('purchases-all')}
              expanded={openPurchase === 'purchases-all'}
            />
            <Stat
              label="오늘 구매"
              value={fmt(data.purchases.today)}
              hint={refundHint(data.purchases.refunded?.today)}
              onClick={() => loadPurchases('purchases-today')}
              expanded={openPurchase === 'purchases-today'}
            />
            <Stat
              label="최근 7일 구매"
              value={fmt(data.purchases.last7d)}
              hint={refundHint(data.purchases.refunded?.last7d)}
              onClick={() => loadPurchases('purchases-7d')}
              expanded={openPurchase === 'purchases-7d'}
            />
            <Stat
              label="최근 30일 구매"
              value={fmt(data.purchases.last30d)}
              hint={refundHint(data.purchases.refunded?.last30d)}
              onClick={() => loadPurchases('purchases-30d')}
              expanded={openPurchase === 'purchases-30d'}
            />
            <Stat
              label="미사용 구매 크레딧"
              value={fmt(data.credits.outstanding)}
              hint="결제 후 미사용 (만료 전)"
            />
          </Section>
          {renderPanel(['paying'])}
          {openPurchase && (
            <PurchaseListPanel
              segKey={openPurchase}
              count={purchaseCache[openPurchase]?.count ?? null}
              purchases={purchaseCache[openPurchase]?.purchases ?? null}
              loading={Boolean(purchaseLoading[openPurchase])}
              error={purchaseError[openPurchase] ?? null}
            />
          )}

          <section className="mt-4">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-stone-500">
              바로가기
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {SHORTCUTS.map((s) => (
                <Link
                  key={s.href}
                  href={s.href}
                  className="rounded-2xl border border-stone-200 bg-white p-5 transition hover:border-stone-400"
                >
                  <div className="font-medium text-stone-900">{s.title}</div>
                  <div className="mt-1 text-sm text-stone-500">{s.desc}</div>
                </Link>
              ))}
            </div>
          </section>
        </>
      ) : null}
    </div>
  )
}

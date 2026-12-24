'use client'

import { useState } from 'react'
import Link from 'next/link'
import { EmptyBox, FailedBox, LoadingBox, useAdminLoad } from './LoadState'
import { STACK } from './phoneTable'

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

// 결제 카드 → /api/admin/purchases 의 window 파라미터, 펼친 목록의 제목, 비었을 때의 말.
const PURCHASES: Record<string, { window: string; title: string; empty: string }> = {
  'purchases-all': { window: 'all', title: '전체 결제 내역', empty: '아직 결제가 없어요.' },
  'purchases-today': {
    window: 'today',
    title: '오늘 결제 내역',
    empty: '오늘은 아직 결제가 없어요.',
  },
  'purchases-7d': {
    window: '7d',
    title: '최근 7일 결제 내역',
    empty: '최근 7일 동안 결제가 없어요.',
  },
  'purchases-30d': {
    window: '30d',
    title: '최근 30일 결제 내역',
    empty: '최근 30일 동안 결제가 없어요.',
  },
}

const SEGMENTS: Record<string, { title: string; empty: string }> = {
  total: { title: '총 회원', empty: '아직 가입한 사람이 없어요.' },
  today: { title: '오늘 신규', empty: '오늘 새로 가입한 사람이 아직 없어요.' },
  '7d': { title: '최근 7일 신규', empty: '최근 7일 동안 새로 가입한 사람이 없어요.' },
  '30d': { title: '최근 30일 신규', empty: '최근 30일 동안 새로 가입한 사람이 없어요.' },
  'active-today': {
    title: '오늘 활성 유저',
    empty: '오늘 활동한 사람이 아직 없어요.',
  },
  paying: { title: '결제 유저', empty: '아직 결제한 사람이 없어요.' },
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
      <h2 className="mb-3 text-base font-semibold uppercase tracking-wide text-stone-500">
        {title}
      </h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{children}</div>
    </section>
  )
}

// 펼쳐진 유저 목록 패널. active-today 는 활동 컬럼, 나머지는 가입일 컬럼.
function UserListPanel({ seg }: { seg: string }) {
  const { data, stale, loading, error, reload } = useAdminLoad<{
    count: number
    users: UserRow[]
  }>(
    seg === 'active-today' ? '/api/admin/active-users' : `/api/admin/users-by?segment=${seg}`,
    (d) => Array.isArray(d.users)
  )
  const count = data && !stale ? data.count : null
  const users = data && !stale ? data.users : null
  const title = SEGMENTS[seg]?.title ?? seg
  const isActive = seg === 'active-today'
  const isPaying = seg === 'paying'
  const capped = count !== null && users !== null && count > users.length
  return (
    <section className="mb-8">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-base font-semibold uppercase tracking-wide text-stone-500">
          {title}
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
            className="shrink-0 whitespace-nowrap rounded-full border border-stone-300 bg-white px-3 py-1 text-[12px] font-medium text-stone-600 transition hover:bg-stone-100"
          >
            CSV 내보내기
          </button>
        )}
      </div>
      {error && (
        <FailedBox
          what={`'${title}' 목록을`}
          reason={error}
          onRetry={reload}
          retrying={loading}
          hasOlder={!!users}
        />
      )}
      {!users ? (
        error ? null : (
          <LoadingBox />
        )
      ) : users.length > 0 ? (
        <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
          <table className={STACK.table}>
            <thead className={STACK.head}>
              <tr className="border-b border-stone-200 text-left text-stone-500">
                <th className="px-4 py-2 font-medium">이메일</th>
                <th className="px-4 py-2 font-medium">이름</th>
                <th className="px-4 py-2 text-right font-medium">
                  {isActive ? '오늘 활동' : isPaying ? '마지막 결제일' : '가입일'}
                </th>
                {isActive && <th className="px-4 py-2 text-right font-medium">마지막 활동</th>}
              </tr>
            </thead>
            <tbody className={STACK.body}>
              {users.map((u) => (
                <tr key={u.id} className={STACK.row}>
                  <td className="w-full break-all font-mono text-stone-700 sm:w-auto sm:break-normal sm:px-4 sm:py-2">
                    {u.email || '—'}
                  </td>
                  <td className="min-w-0 flex-1 text-stone-600 sm:px-4 sm:py-2">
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
                      <td className="text-right font-mono tabular-nums text-stone-700 sm:px-4 sm:py-2">
                        <span className="whitespace-nowrap">{fmt(u.readings)}회</span>
                        {u.creditsUsed !== undefined && (
                          <span className="block whitespace-nowrap text-[11px] text-stone-400">
                            {fmt(u.creditsUsed)}크레딧
                          </span>
                        )}
                      </td>
                      <td
                        data-label="마지막"
                        className={`${STACK.label} text-right text-stone-500 sm:px-4 sm:py-2`}
                      >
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
                    <td
                      data-label={isPaying ? '마지막 결제' : '가입'}
                      className={`${STACK.label} text-right text-stone-500 sm:px-4 sm:py-2`}
                    >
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
        <EmptyBox>{SEGMENTS[seg]?.empty ?? '여기에 해당하는 유저가 없어요.'}</EmptyBox>
      )}
    </section>
  )
}

// 결제 내역 패널. 구매자(이메일 or ID) + 금액(크레딧) + 일시. 결제유저 패널이
// 중복 제거된 '사람'을 보여주는 반면 여기는 결제 '건' 단위.
function PurchaseListPanel({ segKey }: { segKey: string }) {
  const meta = PURCHASES[segKey] ?? PURCHASES['purchases-all']
  const { data, stale, loading, error, reload } = useAdminLoad<{
    count: number
    purchases: PurchaseRow[]
  }>(`/api/admin/purchases?window=${meta.window}`, (d) => Array.isArray(d.purchases))
  const count = data && !stale ? data.count : null
  const purchases = data && !stale ? data.purchases : null
  const capped = count !== null && purchases !== null && count > purchases.length
  return (
    <section className="mb-8">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-base font-semibold uppercase tracking-wide text-stone-500">
          {meta.title}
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
            className="shrink-0 whitespace-nowrap rounded-full border border-stone-300 bg-white px-3 py-1 text-[12px] font-medium text-stone-600 transition hover:bg-stone-100"
          >
            CSV 내보내기
          </button>
        )}
      </div>
      {error && (
        <FailedBox
          what="결제 내역을"
          reason={error}
          onRetry={reload}
          retrying={loading}
          hasOlder={!!purchases}
        />
      )}
      {!purchases ? (
        error ? null : (
          <LoadingBox />
        )
      ) : purchases.length > 0 ? (
        <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
          <table className={STACK.table}>
            <thead className={STACK.head}>
              <tr className="border-b border-stone-200 text-left text-stone-500">
                <th className="px-4 py-2 font-medium">구매자</th>
                <th className="hidden px-4 py-2 font-medium sm:table-cell">유저 ID</th>
                <th className="px-4 py-2 text-right font-medium">크레딧</th>
                <th className="px-4 py-2 text-right font-medium">결제일시</th>
              </tr>
            </thead>
            <tbody className={STACK.body}>
              {purchases.map((p) => (
                <tr key={p.id} className={STACK.row}>
                  <td className="w-full break-all font-mono text-stone-700 sm:w-auto sm:break-normal sm:px-4 sm:py-2">
                    {p.email || p.name || '—'}
                  </td>
                  <td className="hidden px-4 py-2 font-mono text-[11px] text-stone-400 sm:table-cell">
                    {p.userId}
                  </td>
                  <td
                    data-label="크레딧"
                    className={`${STACK.label} order-2 font-mono tabular-nums text-stone-700 sm:px-4 sm:py-2 sm:text-right`}
                  >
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
                  <td className="order-1 min-w-0 flex-1 text-stone-500 sm:px-4 sm:py-2 sm:text-right">
                    {new Date(p.createdAt).toLocaleString('ko-KR', { timeZone: KST })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyBox>{meta.empty}</EmptyBox>
      )}
    </section>
  )
}

export default function AdminOverviewClient() {
  const { data, loading, error, reload } = useAdminLoad<Overview>(
    '/api/admin/overview',
    (d) => !!d.users && !!d.readings && !!d.purchases && !!d.credits
  )

  // 카드를 누르면 그 목록을 펼친다(다시 누르면 닫힘). 회원·활동 카드 하나, 결제 건 카드 하나.
  // 목록은 펼칠 때마다 새로 읽는다 — 새로고침한 숫자 아래에 옛 목록이 남지 않게.
  const [openSegment, setOpenSegment] = useState<string | null>(null)
  const [openPurchase, setOpenPurchase] = useState<string | null>(null)
  const toggleSegment = (seg: string) => setOpenSegment((cur) => (cur === seg ? null : seg))
  const togglePurchases = (key: string) => setOpenPurchase((cur) => (cur === key ? null : key))

  const hasSignups = !!data?.signupsDaily?.some((d) => d.count > 0)

  const SHORTCUTS = [
    { href: '/admin/users', title: '유저 검색', desc: '이메일·이름으로 찾아 상세 보기' },
    { href: '/admin/credits', title: '크레딧 관리', desc: '보너스 지급 · 크레딧팩 환불' },
    { href: '/admin/revenue', title: '매출', desc: '크레딧팩 매출 추정 · 환불' },
    { href: '/admin/dashboard', title: '상세 지표', desc: '서비스별 이용 · 소비 크레딧' },
  ]

  // 펼쳐진 세그먼트 패널 렌더 헬퍼 (해당 섹션의 세그먼트가 열렸을 때만).
  const renderPanel = (segments: string[]) =>
    openSegment && segments.includes(openSegment) ? (
      <UserListPanel key={data?.generatedAt} seg={openSegment} />
    ) : null

  return (
    <div>
      <div className="mb-6 flex items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-stone-900">개요</h1>
          <p className="mt-1 text-sm text-stone-500">
            {data?.generatedAt
              ? `기준 ${new Date(data.generatedAt).toLocaleString('ko-KR', { timeZone: KST })} · 오늘·최근 N일은 한국시간 기준(오늘 포함)`
              : '실시간 운영 지표'}
          </p>
        </div>
        <button
          onClick={reload}
          disabled={loading}
          className="shrink-0 whitespace-nowrap rounded-full border border-stone-300 bg-white px-4 py-1.5 text-sm font-medium text-stone-700 transition hover:bg-stone-100 disabled:opacity-50"
        >
          {loading ? '새로고침 중…' : '새로고침'}
        </button>
      </div>

      {error && (
        <FailedBox
          what="회원과 결제 숫자를"
          reason={error}
          onRetry={reload}
          retrying={loading}
          hasOlder={!!data}
        />
      )}

      {!data ? (
        error ? null : (
          <LoadingBox />
        )
      ) : (
        <>
          <Section title="회원">
            <Stat
              label="총 회원"
              value={fmt(data.users.total)}
              accent
              onClick={() => toggleSegment('total')}
              expanded={openSegment === 'total'}
            />
            <Stat
              label="오늘 신규"
              value={fmt(data.users.today)}
              onClick={() => toggleSegment('today')}
              expanded={openSegment === 'today'}
            />
            <Stat
              label="최근 7일 신규"
              value={fmt(data.users.last7d)}
              onClick={() => toggleSegment('7d')}
              expanded={openSegment === '7d'}
            />
            <Stat
              label="최근 30일 신규"
              value={fmt(data.users.last30d)}
              onClick={() => toggleSegment('30d')}
              expanded={openSegment === '30d'}
            />
          </Section>
          {renderPanel(['total', 'today', '7d', '30d'])}

          {data.signupsDaily && (
            <section className="mb-8">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-base font-semibold uppercase tracking-wide text-stone-500">
                  일별 신규 가입 (최근 30일 · 한국시간)
                </h2>
                {hasSignups && (
                  <button
                    onClick={() => downloadCsv('signups-daily.csv', data.signupsDaily)}
                    className="shrink-0 whitespace-nowrap rounded-full border border-stone-300 bg-white px-3 py-1 text-[12px] font-medium text-stone-600 transition hover:bg-stone-100"
                  >
                    CSV 내보내기
                  </button>
                )}
              </div>
              {!hasSignups ? (
                <EmptyBox>{SEGMENTS['30d'].empty}</EmptyBox>
              ) : (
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
              )}
            </section>
          )}

          <Section title="활동">
            <Stat
              label="오늘 활성 유저"
              value={fmt(data.users.activeToday)}
              hint="오늘 타로·상담·크레딧 사용"
              onClick={() => toggleSegment('active-today')}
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
              onClick={() => toggleSegment('paying')}
              expanded={openSegment === 'paying'}
            />
            <Stat
              label="총 구매 건수"
              value={fmt(data.purchases.total)}
              hint={refundHint(data.purchases.refunded?.total)}
              onClick={() => togglePurchases('purchases-all')}
              expanded={openPurchase === 'purchases-all'}
            />
            <Stat
              label="오늘 구매"
              value={fmt(data.purchases.today)}
              hint={refundHint(data.purchases.refunded?.today)}
              onClick={() => togglePurchases('purchases-today')}
              expanded={openPurchase === 'purchases-today'}
            />
            <Stat
              label="최근 7일 구매"
              value={fmt(data.purchases.last7d)}
              hint={refundHint(data.purchases.refunded?.last7d)}
              onClick={() => togglePurchases('purchases-7d')}
              expanded={openPurchase === 'purchases-7d'}
            />
            <Stat
              label="최근 30일 구매"
              value={fmt(data.purchases.last30d)}
              hint={refundHint(data.purchases.refunded?.last30d)}
              onClick={() => togglePurchases('purchases-30d')}
              expanded={openPurchase === 'purchases-30d'}
            />
            <Stat
              label="미사용 구매 크레딧"
              value={fmt(data.credits.outstanding)}
              hint="결제 후 미사용 (만료 전)"
            />
          </Section>
          {renderPanel(['paying'])}
          {openPurchase && <PurchaseListPanel key={data.generatedAt} segKey={openPurchase} />}

          <section className="mt-4">
            <h2 className="mb-3 text-base font-semibold uppercase tracking-wide text-stone-500">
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
      )}
    </div>
  )
}

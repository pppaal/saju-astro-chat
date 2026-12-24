'use client'

import { formatKstDate, formatKstDateTime } from '@/lib/admin/formatKst'
import { EmptyBox, FailedBox, LoadingBox, useAdminLoad } from '../LoadState'
import { STACK } from '../phoneTable'

interface UserDetail {
  user: {
    id: string
    email: string | null
    name: string | null
    role: string
    image: string | null
    createdAt: string
    hasPassword: boolean
    providers: string[]
  }
  credits: {
    usable: number
    bonusCredits: number
    totalBonusReceived: number
  } | null
  activity: {
    tarot: number
    counselor: number
    total: number
    lastActiveAt: string | null
  }
  spend: {
    purchasedCredits: number
    refundedCount?: number
    refundedCredits?: number
    consumedCredits: number
    firstPurchaseAt: string | null
  }
  purchases: {
    paidCount: number
    totalLots?: number
    recent: {
      amount: number
      remaining: number
      source: string
      expired: boolean
      createdAt: string
      stripePaymentId: string | null
      refunded?: boolean
      refundReason?: string | null
    }[]
  }
  timeline?: { type: string; label: string; detail: string; at: string; startedAt?: string }[]
}

function fmt(n: number | undefined | null): string {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '—'
  return n.toLocaleString('ko-KR')
}

function dt(iso: string | null): string {
  return iso ? formatKstDateTime(iso) : '—'
}

const LOGIN_NAME: Record<string, string> = { google: 'Google', password: '비밀번호' }

/** 크레딧이 들어온 까닭. 'purchase' 는 기본값이라, 결제 ID 가 없으면 산 것이 아니다. */
const LOT_NAME: Record<string, string> = {
  purchase: '지급(결제 기록 없음)',
  gift: '운영자 선물',
  promotion: '프로모션',
  referral: '추천 보상',
  signup: '가입 보너스',
}

export function roleName(role: string): string {
  if (role === 'admin' || role === 'superadmin') return '관리자'
  return role === 'user' ? '회원' : role
}

/** 서버의 '보너스(gift)' 같은 이름에서 영문 코드를 우리말로 바꾼다. */
function timelineName(label: string): string {
  return label.replace(/^보너스\((\w+)\)$/, (_, code: string) => LOT_NAME[code] ?? '보너스')
}

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
      <div className="text-base text-stone-500">{label}</div>
      <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-stone-900">
        {value}
      </div>
    </div>
  )
}

/** 유저 한 명의 상세. 부르는 쪽은 `key={id}` 를 준다 — 다른 유저로 바꾸면 앞 사람 내용이 바로 사라진다. */
export default function UserDetailPanel({ id }: { id: string }) {
  const {
    data: detail,
    loading,
    error,
    reload,
  } = useAdminLoad<UserDetail>(
    `/api/admin/users/${id}`,
    (d) => !!d.user && !!d.activity && !!d.spend && Array.isArray(d.purchases?.recent)
  )

  return (
    <section className="mb-8">
      <h2 className="mb-3 text-base font-semibold uppercase tracking-wide text-stone-500">
        유저 상세
      </h2>
      {error && (
        <FailedBox
          what="이 유저의 내용을"
          reason={error}
          onRetry={reload}
          retrying={loading}
          hasOlder={!!detail}
        />
      )}
      {!detail ? (
        error ? null : (
          <LoadingBox />
        )
      ) : (
        <div className="space-y-6">
          {/* 프로필 */}
          <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
            <div className="text-base font-semibold text-stone-900">
              {detail.user.name || '(이름 없음)'}
            </div>
            <div className="mt-1 break-all font-mono text-base text-stone-600">
              {detail.user.email || '(이메일 없음)'}
            </div>
            <div className="mt-3 flex flex-wrap gap-2 text-base">
              <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-stone-600">
                {roleName(detail.user.role)}
              </span>
              <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-stone-600">
                가입 {formatKstDate(detail.user.createdAt)}
              </span>
              <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-stone-600">
                로그인:{' '}
                {[...detail.user.providers, ...(detail.user.hasPassword ? ['password'] : [])]
                  .map((x) => LOGIN_NAME[x] ?? x)
                  .join(', ') || '없음'}
              </span>
            </div>
            <div className="mt-3 font-mono text-[11px] text-stone-400">{detail.user.id}</div>
          </div>

          {/* 크레딧 */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-base font-medium text-stone-500">크레딧</span>
              <a
                href={`/admin/credits?tab=grant&user=${encodeURIComponent(detail.user.email || detail.user.id)}`}
                className="inline-flex min-h-[44px] items-center rounded-full border border-stone-300 bg-white px-4 text-base font-medium text-stone-700 transition hover:bg-stone-100"
              >
                크레딧 지급
              </a>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Field label="사용가능 잔액" value={fmt(detail.credits?.usable)} />
              <Field label="장부에 적힌 잔액" value={fmt(detail.credits?.bonusCredits)} />
              <Field label="총 받은 보너스" value={fmt(detail.credits?.totalBonusReceived)} />
            </div>
          </div>

          {/* 활동 */}
          <div>
            <div className="mb-2 text-base font-medium text-stone-500">
              활동 (마지막 활동 {dt(detail.activity.lastActiveAt)})
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Field label="타로" value={fmt(detail.activity.tarot)} />
              <Field label="상담(사주·궁합)" value={fmt(detail.activity.counselor)} />
              <Field label="총 활동" value={fmt(detail.activity.total)} />
            </div>
          </div>

          {/* 구매·소비 분석 */}
          <div>
            <div className="mb-2 text-base font-medium text-stone-500">
              크레딧 흐름 (첫 결제 {dt(detail.spend.firstPurchaseAt)})
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Field
                label="구매 크레딧"
                value={
                  <>
                    {fmt(detail.spend.purchasedCredits)}
                    {(detail.spend.refundedCredits ?? 0) > 0 && (
                      <span className="block font-sans text-base font-normal text-rose-600">
                        환불 {fmt(detail.spend.refundedCredits)} · 순{' '}
                        {fmt(detail.spend.purchasedCredits - (detail.spend.refundedCredits ?? 0))}
                      </span>
                    )}
                  </>
                }
              />
              <Field label="소비 크레딧" value={fmt(detail.spend.consumedCredits)} />
              <Field
                label="실결제 건수"
                value={
                  <>
                    {fmt(detail.purchases.paidCount)}
                    {(detail.spend.refundedCount ?? 0) > 0 && (
                      <span className="block font-sans text-base font-normal text-rose-600">
                        환불 {fmt(detail.spend.refundedCount)}건 포함
                      </span>
                    )}
                  </>
                }
              />
            </div>
          </div>

          {/* 결제 / 크레딧 충전 이력 */}
          <div>
            <div className="mb-2 text-base font-medium text-stone-500">
              크레딧 충전·결제 이력 (실결제 {fmt(detail.purchases.paidCount)}건)
              {(detail.purchases.totalLots ?? 0) > detail.purchases.recent.length && (
                <span className="ml-1 normal-case text-amber-700">
                  · 최근 {fmt(detail.purchases.recent.length)}건 / 전체{' '}
                  {fmt(detail.purchases.totalLots)}건 표시
                </span>
              )}
            </div>
            {detail.purchases.recent.length === 0 ? (
              <EmptyBox>크레딧을 사거나 받은 기록이 없어요.</EmptyBox>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
                <table className={STACK.table}>
                  <thead className={STACK.head}>
                    <tr className="border-b border-stone-200 text-left text-stone-500">
                      <th className="px-4 py-2 font-medium">구분</th>
                      <th className="px-4 py-2 text-right font-medium">지급</th>
                      <th className="px-4 py-2 text-right font-medium">잔여</th>
                      <th className="px-4 py-2 text-right font-medium">일시</th>
                      <th className="px-4 py-2 text-right font-medium"></th>
                    </tr>
                  </thead>
                  <tbody className={STACK.body}>
                    {detail.purchases.recent.map((p, i) => (
                      <tr key={i} className={STACK.row}>
                        <td className="order-1 min-w-0 flex-1 basis-1/2 text-stone-600 sm:px-4 sm:py-2">
                          {p.stripePaymentId ? '구매' : (LOT_NAME[p.source] ?? '기타 지급')}
                          {p.refunded ? (
                            <span
                              title={p.refundReason ?? undefined}
                              className="ml-1 whitespace-nowrap rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700"
                            >
                              환불됨{p.refundReason ? ` · ${p.refundReason}` : ''}
                            </span>
                          ) : (
                            p.expired && <span className="ml-1 text-rose-500">(만료)</span>
                          )}
                        </td>
                        <td
                          data-label="지급"
                          className={`${STACK.label} order-3 basis-1/3 font-mono tabular-nums text-stone-700 sm:px-4 sm:py-2 sm:text-right`}
                        >
                          +{fmt(p.amount)}
                        </td>
                        <td
                          data-label="잔여"
                          className={`${STACK.label} order-4 flex-1 font-mono tabular-nums text-stone-700 sm:px-4 sm:py-2 sm:text-right`}
                        >
                          {fmt(p.remaining)}
                        </td>
                        <td className="order-2 text-stone-500 sm:px-4 sm:py-2 sm:text-right">
                          {formatKstDate(p.createdAt)}
                        </td>
                        <td className="order-5 empty:hidden sm:px-4 sm:py-2 sm:text-right sm:empty:table-cell">
                          {p.stripePaymentId && !p.refunded && !p.expired && p.remaining > 0 && (
                            <a
                              href={`/admin/credits?tab=refund&pid=${encodeURIComponent(p.stripePaymentId)}`}
                              className="inline-flex min-h-[44px] items-center rounded-full border border-stone-300 bg-white px-4 text-base font-medium text-stone-700 transition hover:bg-stone-100"
                            >
                              환불
                            </a>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* 활동 타임라인 (리딩·타로·상담·구매·크레딧 시간순) */}
          {detail.timeline && (
            <div>
              <div className="mb-2 text-base font-medium text-stone-500">최근 활동 타임라인</div>
              {detail.timeline.length === 0 ? (
                <EmptyBox>아직 남은 활동이 없어요.</EmptyBox>
              ) : (
                <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
                  {detail.timeline.map((e, i) => (
                    <div
                      key={i}
                      className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-stone-100 px-4 py-2 text-base last:border-0"
                    >
                      <span className="shrink-0 rounded-full bg-stone-100 px-2 py-0.5 text-stone-600">
                        {timelineName(e.label)}
                      </span>
                      <span className="order-3 w-full break-words text-stone-600 empty:hidden sm:order-2 sm:w-auto sm:min-w-0 sm:flex-1 sm:empty:inline">
                        {e.detail}
                        {e.startedAt && (
                          <>
                            {e.detail ? ' · ' : ''}
                            시작 {formatKstDateTime(e.startedAt)}
                          </>
                        )}
                      </span>
                      <span className="order-2 shrink-0 text-stone-500 sm:order-3">
                        {formatKstDateTime(e.at)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  )
}

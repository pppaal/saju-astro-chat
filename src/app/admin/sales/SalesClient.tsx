'use client'

// 매출 AI — 폰에서 위에서 아래로 한 번 읽는 화면: 판매와 방문자, AI 의 분석, 상품 다섯 개, 바꾼 것,
// 제안, 켜고 끄기. 자료는 GET·POST /api/admin/sales, 말은 words.ts.

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { CARD_NAME } from '@/lib/sales/cards'
import { PLACE_NAME, PRODUCT_NAME, SITE_NAME, STEP_NAME } from '@/lib/sales/names'
import {
  CARD_PLACES,
  SALES_PRODUCTS,
  SALES_STEPS,
  SITE_STEPS,
  type CardChange,
  type Place,
  type Count,
  type SalesAction,
  type SalesAnswer,
  type SalesMode,
  type SalesPlan,
  type SalesReport,
  type SalesState,
  type SalesView,
  type WindowKey,
} from '@/lib/sales/types'
import { isAbortError, useLatestRequest } from '../useLatestRequest'
import * as words from './words'

const API = '/api/admin/sales'
const CARD = 'rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5'
const QUIET_BUTTON =
  'min-h-11 rounded-full border border-stone-300 bg-white px-4 text-sm font-medium text-stone-700 transition hover:bg-stone-100 disabled:opacity-50'
const MAIN_BUTTON =
  'min-h-11 rounded-full bg-stone-900 px-5 text-sm font-semibold text-white transition hover:bg-stone-700 disabled:opacity-50'

/** 단추 옆에 보여 줄 말. `key` 는 누른 단추. */
interface Said {
  key: string
  text: string
  bad?: boolean
}
const keyOf = (action: SalesAction) => (action.action === 'undo' ? action.id : action.action)

async function read<T extends SalesAnswer>(res: Response): Promise<T> {
  const json = (await res.json().catch(() => null)) as {
    data?: T
    error?: { message?: string }
  } | null
  if (!res.ok || !json?.data?.mode) throw new Error(json?.error?.message ?? `HTTP ${res.status}`)
  return json.data
}

export default function SalesClient() {
  const [view, setView] = useState<SalesView | null>(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [said, setSaid] = useState<Said | null>(null)
  const analysis = useRef<HTMLElement>(null)

  const beginRequest = useLatestRequest()
  const load = useCallback(async () => {
    const req = beginRequest()
    setLoading(true)
    setSaid(null)
    try {
      const next = await read<SalesView>(
        await fetch(API, { cache: 'no-store', signal: req.signal })
      )
      if (!req.isLatest()) return
      if (!next.report) throw new Error('no numbers')
      setView(next)
      setFailed(false)
    } catch (err) {
      if (req.isLatest() && !isAbortError(err)) setFailed(true)
    } finally {
      if (req.isLatest()) setLoading(false)
    }
  }, [beginRequest])

  useEffect(() => {
    void load()
  }, [load])

  const act = async (action: SalesAction, done: string) => {
    const key = keyOf(action)
    const analyzing = action.action === 'analyze'
    setBusy(key)
    setSaid(null)
    try {
      const next = await read<SalesAnswer>(
        await fetch(API, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(action),
        })
      )
      // 분석만 다시 센다. 다른 단추는 숫자를 안 바꾸니 지금 숫자를 그대로 둔다.
      setView((now) => {
        const report = next.report ?? now?.report
        if (!report) return now
        const { reach = now?.reach ?? null, months = now?.months ?? 'unread' } = next
        return { ...next, report, reach, months }
      })
      if (next.report) setFailed(false)
      const notDone = analyzing
        ? words.outcomeText(next.state?.lastRun?.outcome, next.spentUsd)
        : null
      setSaid(notDone ? { key, text: notDone, bad: true } : { key, text: done })
      if (analyzing && !notDone) analysis.current?.scrollIntoView?.({ block: 'center' })
    } catch (err) {
      const code = err instanceof Error ? err.message : undefined
      setSaid({ key, text: words.refusedText(code, analyzing), bad: true })
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="break-keep">
      <div className="mb-5">
        <div className="flex items-center justify-between gap-3">
          <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight text-stone-900">
            매출 AI
            {view && <ModeChip mode={view.mode} />}
          </h1>
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading || busy !== null}
            className={QUIET_BUTTON}
          >
            {loading && view ? '읽는 중…' : '새로고침'}
          </button>
        </div>
        {view && (
          <p className="text-[13px] text-stone-500">{words.lastLook(view, view.report.at)}</p>
        )}
      </div>

      {failed && (
        <div
          role="alert"
          className="mb-5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
        >
          {view
            ? '새로 읽지 못했어요. 아래는 조금 전 숫자예요.'
            : '화면을 읽지 못했어요. 숫자가 0이라는 뜻이 아니에요. 새로고침을 눌러 주세요.'}
        </div>
      )}

      {!view ? (
        loading && (
          <div className="rounded-2xl border border-stone-200 bg-white p-10 text-center text-sm text-stone-500">
            숫자를 세고 있어요…
          </div>
        )
      ) : (
        <div className="space-y-7">
          <ModeNote mode={view.mode} />
          <Top report={view.report} />
          {view.state && (
            <Analysis
              ref={analysis}
              plan={view.state.plan}
              changes={view.state.changes}
              problem={
                said?.key === 'analyze'
                  ? null
                  : (words.outcomeText(view.state.lastRun?.outcome, view.spentUsd) ??
                    words.oldPlanText(view, view.report.at))
              }
            />
          )}
          <Products report={view.report} />
          {view.state && (
            <Changes
              state={view.state}
              mode={view.mode}
              report={view.report}
              busy={busy}
              said={said}
              onUndo={(id) => void act({ action: 'undo', id }, `되돌렸어요. ${words.MINUTES}`)}
            />
          )}
          {view.state?.plan?.proposal && <Proposal plan={view.state.plan} />}
          {(view.mode === 'on' || view.mode === 'stopped') && (
            <Switches view={view} busy={busy} said={said} act={act} />
          )}
        </div>
      )}
    </div>
  )
}

// ── 작은 부품 ─────────────────────────────────────────────────────────────────

const MODE_STYLE: Record<SalesMode, string> = {
  on: 'bg-emerald-100 text-emerald-800',
  stopped: 'bg-amber-100 text-amber-800',
  off: 'bg-stone-200 text-stone-600',
  no_store: 'bg-rose-100 text-rose-700',
}

function ModeChip({ mode }: { mode: SalesMode }) {
  return (
    <span
      className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold tracking-normal ${MODE_STYLE[mode]}`}
    >
      {words.MODE[mode].label}
    </span>
  )
}

function ModeNote({ mode }: { mode: SalesMode }) {
  const { title, lines } = words.MODE[mode]
  if (!title) return null
  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
      <p className="font-semibold">{title}</p>
      {lines.map((line) => (
        <p key={line} className="mt-1">
          {line}
        </p>
      ))}
    </div>
  )
}

function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="mb-2 text-base font-semibold text-stone-900">{children}</h2>
}

function SaidLine({ said, at }: { said: Said | null; at: string }) {
  if (said?.key !== at) return null
  return (
    <p
      role={said.bad ? 'alert' : 'status'}
      className={`mt-2 text-sm ${said.bad ? 'text-rose-700' : 'text-emerald-700'}`}
    >
      {said.text}
    </p>
  )
}

// ── 1. 판매와 방문자 ──────────────────────────────────────────────────────────

function Top({ report }: { report: SalesReport }) {
  const { last7, prev7 } = report.site
  const reached = typeof last7.sales === 'number' && last7.sales >= words.WEEK_GOAL
  const where = words.soldWhere(report, 'last7')
  const dead = words.deadButtonsText(report.windows, 'top')
  // 칸이 좁아서 숫자가 없을 때는 짧은 말로.
  const people = (count: Count) =>
    typeof count === 'number' ? words.countText(count, '명') : words.cellText(count)
  const small: [string, string][] = [
    ['새 회원', people(last7.members)],
    ['결제 창', people(last7.checkout)],
    ['산 사람', people(last7.buyers)],
    ['들어온 돈', words.moneyText(last7.cents)],
  ]
  return (
    <section aria-label="판매와 방문자">
      <div className="grid grid-cols-2 gap-3">
        <div
          className={`rounded-2xl border p-4 text-white shadow-sm ${
            reached ? 'border-emerald-700 bg-emerald-700' : 'border-stone-900 bg-stone-900'
          }`}
        >
          <p className="text-[13px] text-white/80">지난 7일 판매</p>
          <p className="mt-1 text-3xl font-bold">
            {typeof last7.sales === 'number' ? words.countText(last7.sales, '건') : '못 읽음'}
          </p>
          <p className="mt-1 text-[13px] text-white/80">{words.goalText(last7.sales)}</p>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
          <p className="text-[13px] text-stone-500">지난 7일 온 사람</p>
          <p className="mt-1 text-3xl font-bold text-stone-900">
            {typeof last7.visitors === 'number'
              ? words.countText(last7.visitors, '명', true)
              : '못 읽음'}
          </p>
          <p className="mt-1 text-[13px] text-stone-500">
            그 전 7일 {words.countText(prev7.visitors, '명', true)}
          </p>
        </div>
      </div>
      <dl className="mt-3 grid grid-cols-4 rounded-2xl border border-stone-200 bg-white py-3 text-center shadow-sm">
        {small.map(([name, value]) => (
          <div key={name} className="border-l border-stone-100 px-1 first:border-0">
            <dt className="text-xs text-stone-500">{name}</dt>
            <dd className="mt-0.5 text-[15px] font-semibold text-stone-900">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-xs text-stone-500">
        지난 7일은 {words.windowDays(report.windows.last7)}이에요 (미국 날짜).
      </p>

      <ul className="mt-3 space-y-1 text-sm text-stone-700">
        {where && <li className="font-semibold text-emerald-800">{where}</li>}
        {words.topLines(report).map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {dead && <DeadButtons text={dead} />}
    </section>
  )
}

function DeadButtons({ text }: { text: string }) {
  return (
    <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[13px] text-amber-900">
      {text}
    </p>
  )
}

// ── 2. AI 의 분석 ─────────────────────────────────────────────────────────────

function Analysis({
  plan,
  changes,
  problem,
  ref,
}: {
  plan: SalesPlan | null
  changes: CardChange[]
  problem: string | null
  ref: React.Ref<HTMLElement>
}) {
  return (
    <section ref={ref} aria-label="AI의 분석">
      <SectionTitle>AI의 분석</SectionTitle>
      <div className={CARD}>
        {problem && (
          <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{problem}</p>
        )}
        {plan ? (
          <>
            <p className="text-xs text-stone-500">{words.planWhen(plan)}</p>
            <dl className="mt-2 space-y-3 text-[15px] leading-relaxed text-stone-900">
              {(
                [
                  ['막힌 것 같은 곳', plan.stuck],
                  ['왜 그럴까', plan.cause],
                  ['이번 주에 할 일', plan.week],
                ] as const
              ).map(([name, text]) => (
                <div key={name}>
                  <dt className="text-[13px] font-semibold text-stone-500">{name}</dt>
                  <dd>{text}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 border-t border-stone-100 pt-3 text-sm text-stone-700">
              {words.planPick(plan, changes)}
            </p>
            {plan.fromCode.includes('analysis') && (
              <p className="mt-2 text-xs text-stone-500">{words.FROM_CODE.analysis}</p>
            )}
          </>
        ) : (
          <p className="text-sm text-stone-700">{words.FIRST_ANALYSIS}</p>
        )}
      </div>
    </section>
  )
}

// ── 3. 상품 다섯 개 ───────────────────────────────────────────────────────────

const NUMBER = 'px-0.5 py-1.5 text-right align-baseline tabular-nums'

function Products({ report }: { report: SalesReport }) {
  const dead = words.deadButtonsText(report.windows, 'table')
  const forAll = words.sameForAll(report)
  return (
    <section aria-label="상품 다섯 개">
      <SectionTitle>
        상품 다섯 개 <span className="text-sm font-normal text-stone-500">지난 28일</span>
      </SectionTitle>
      {report.site.last28.visitors === 0 ? (
        <div className={`${CARD} text-sm text-stone-700`}>
          지난 28일에 온 사람이 없어서 보여 줄 숫자가 없어요.
        </div>
      ) : (
        <div className={CARD}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-stone-500">
                  <th scope="col" className="pb-2 text-left font-medium">
                    상품
                  </th>
                  {words.COLUMNS.map(({ step, head }) => (
                    <th key={step} scope="col" className="w-[15%] pb-2 text-right font-medium">
                      {head[0]} <br />
                      {head[1]}
                    </th>
                  ))}
                </tr>
              </thead>
              {SALES_PRODUCTS.map((product) => (
                <ProductRows key={product} product={product} report={report} quiet={!!forAll} />
              ))}
            </table>
          </div>
          {forAll && (
            <p className="border-t border-stone-200 py-3 text-sm text-stone-900">{forAll}</p>
          )}
          <p className="border-t border-stone-200 pt-3 text-xs leading-relaxed text-stone-500">
            {words.tableNotes(report).join(' ')}
          </p>
          {dead && <DeadButtons text={dead} />}
          <AllNumbers report={report} />
          <details className="border-t border-stone-100 text-sm text-stone-700">
            <summary className="cursor-pointer select-none py-3 font-medium">
              어떻게 셌나요?
            </summary>
            <ul className="list-disc space-y-1 pb-2 pl-5 text-[13px]">
              {words.HOW_WE_COUNT.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </details>
        </div>
      )}
    </section>
  )
}

function ProductRows({
  product,
  report,
  quiet,
}: {
  product: (typeof SALES_PRODUCTS)[number]
  report: SalesReport
  /** 막힌 곳을 한 줄로 따로 말했으니 여기서는 숫자만. */
  quiet: boolean
}) {
  const counts = report.products[product].last28
  const leak = report.leaks[product]
  const { place, text } = words.leakWords(leak, product, counts)
  return (
    <tbody className="border-t border-stone-200">
      <tr className="text-stone-900">
        <th scope="row" className="whitespace-nowrap py-1.5 text-left align-baseline font-semibold">
          {PRODUCT_NAME[product]}
        </th>
        {words.COLUMNS.map(({ step, leak: pair }) => {
          const here = leak.kind === 'leak' && pair === leak.at
          const count = counts[step]
          return (
            <td key={step} className={NUMBER}>
              <span
                className={
                  here
                    ? 'rounded bg-rose-100 px-1.5 py-0.5 font-bold text-rose-800'
                    : typeof count === 'number'
                      ? ''
                      : 'text-xs text-stone-500'
                }
              >
                {words.cellText(count)}
              </span>
            </td>
          )
        })}
      </tr>
      {!quiet && (
        <tr>
          <td colSpan={words.COLUMNS.length + 1} className="pb-2.5 text-[13px] text-stone-600">
            {place && <strong className="block font-semibold text-rose-800">{place}</strong>}
            {text}
          </td>
        </tr>
      )}
    </tbody>
  )
}

const ALL_WINDOWS: { key: WindowKey; head: string }[] = [
  { key: 'yesterday', head: '어제' },
  { key: 'last7', head: '7일' },
  { key: 'prev7', head: '그 전 7일' },
  { key: 'last28', head: '28일' },
]

function AllNumbers({ report }: { report: SalesReport }) {
  const [shown, setShown] = useState<'site' | (typeof SALES_PRODUCTS)[number]>('site')
  const rows: { key: string; name: string; counts: Count[]; money?: boolean }[] =
    shown === 'site'
      ? SITE_STEPS.map((step) => ({
          key: step,
          name: SITE_NAME[step],
          counts: ALL_WINDOWS.map(({ key }) => report.site[key][step]),
          money: step === 'cents',
        }))
      : SALES_STEPS.map((step) => ({
          key: step,
          name: STEP_NAME[step],
          counts: ALL_WINDOWS.map(({ key }) => report.products[shown][key][step]),
        }))
  return (
    <details className="mt-3 border-t border-stone-100 text-sm text-stone-700">
      <summary className="cursor-pointer select-none py-3 font-medium">모든 숫자 보기</summary>
      <div className="flex flex-wrap gap-1.5 pb-3">
        {(['site', ...SALES_PRODUCTS] as const).map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={shown === key}
            onClick={() => setShown(key)}
            className={`min-h-11 rounded-full px-3 text-[13px] font-medium ${
              shown === key ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-700'
            }`}
          >
            {key === 'site' ? '사이트 전체' : PRODUCT_NAME[key]}
          </button>
        ))}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-[13px]">
          <thead>
            <tr className="text-xs text-stone-500">
              <th scope="col" className="pb-1 text-left font-medium">
                무엇
              </th>
              {ALL_WINDOWS.map(({ key, head }) => (
                <th key={key} scope="col" className="pb-1 pl-1 text-right font-medium">
                  {head}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key} className="border-t border-stone-100">
                <th scope="row" className="py-1.5 pr-1 text-left font-normal">
                  {row.name}
                </th>
                {row.counts.map((count, i) => (
                  <td key={ALL_WINDOWS[i].key} className={`${NUMBER} whitespace-nowrap`}>
                    {row.money ? words.moneyText(count) : words.cellText(count)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  )
}

// ── 4. 바꾼 것 ────────────────────────────────────────────────────────────────

function Changes({
  state,
  mode,
  report,
  busy,
  said,
  onUndo,
}: {
  state: SalesState
  mode: SalesMode
  report: SalesReport
  busy: string | null
  said: Said | null
  onUndo: (id: string) => void
}) {
  // 지금 서 있는 카드의 변경만 되돌릴 수 있다 (store.ts 의 undoChange 와 같은 규칙). 나머지는 지난 기록.
  const standing = (place: Place): CardChange | undefined => {
    const change = state.changes.find((c) => c.place === place && !c.undoneAt)
    return change && state.cards[place] === change.to ? change : undefined
  }
  const past = state.changes.filter((c) => standing(c.place) !== c)
  return (
    <section aria-label="AI가 바꾼 것">
      <SectionTitle>AI가 바꾼 것</SectionTitle>
      <p className="mb-2 text-sm text-stone-600">
        {state.changes.length === 0 ? '아직 바꾼 게 없어요. ' : ''}AI는 무료 결과 아래의 안내 카드만
        바꿀 수 있어요.
        {state.changes.length > 0 && ' 숫자는 지난 28일과 오늘을 센 거예요.'}
        {mode !== 'on' && ' 지금은 손님에게 원래 카드가 보이고, 다시 켜면 아래 카드가 보여요.'}
      </p>
      {state.changes.length > 0 && (
        <div className={`${CARD} divide-y divide-stone-100 !py-1`}>
          {CARD_PLACES.map((place) => {
            const change = standing(place)
            const card = state.cards[place]
            return (
              <div key={place} className="py-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[13px] text-stone-500">{PLACE_NAME[place]}</p>
                    <p className="text-[15px] font-semibold text-stone-900">{CARD_NAME[card]}</p>
                  </div>
                  {change && (
                    <button
                      type="button"
                      onClick={() => onUndo(change.id)}
                      disabled={busy !== null}
                      aria-label={`${PLACE_NAME[place]} 되돌리기`}
                      className={`${QUIET_BUTTON} shrink-0`}
                    >
                      {busy === change.id ? '되돌리는 중…' : '되돌리기'}
                    </button>
                  )}
                </div>
                {change && (
                  <p className="mt-0.5 text-sm text-stone-700">
                    {words.dayText(change.at)}에 바꿨어요. {change.why}
                  </p>
                )}
                <p className="text-[13px] text-stone-600">
                  {words.cardCountText(report.cards[card])}
                </p>
                {state.changes
                  .filter((c) => c.place === place)
                  .map((c) => (
                    <SaidLine key={c.id} said={said} at={c.id} />
                  ))}
              </div>
            )
          })}
        </div>
      )}
      {past.length > 0 && (
        <details className="mt-1 text-sm text-stone-700">
          <summary className="cursor-pointer select-none py-3 font-medium">
            지난 기록 {past.length}개
          </summary>
          <ul className="space-y-2 text-[13px]">
            {past.map((c) => (
              <li key={c.id}>
                <span className="text-stone-500">
                  {words.dayText(c.at)} · {PLACE_NAME[c.place]}
                </span>
                <br />
                {CARD_NAME[c.from]} → {CARD_NAME[c.to]}
                {c.undoneAt && <strong> ({words.dayText(c.undoneAt)}에 되돌림)</strong>}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}

// ── 5. 제안 ───────────────────────────────────────────────────────────────────

/** 이보다 길면 앞부분만 보여 준다. 복사는 늘 전부. */
const PROPOSAL_SHORT = 120

function Proposal({ plan }: { plan: SalesPlan }) {
  const [open, setOpen] = useState(plan.proposal.length <= PROPOSAL_SHORT)
  const [copied, setCopied] = useState<'ok' | 'fail' | null>(null)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(plan.proposal)
      setCopied('ok')
    } catch {
      setCopied('fail')
    }
  }
  return (
    <section aria-label="더 큰 일 제안">
      <SectionTitle>더 큰 일 제안</SectionTitle>
      <div className={CARD}>
        <p className="text-sm text-stone-600">
          AI가 혼자 못 하는 일이에요. 복사해서 Claude에 붙여 넣으세요.
        </p>
        <div className="mt-3 rounded-xl bg-stone-50 p-3">
          <p
            className={`select-text whitespace-pre-wrap text-[15px] leading-relaxed text-stone-900 ${open ? '' : 'line-clamp-4'}`}
          >
            {plan.proposal}
          </p>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => void copy()} className={QUIET_BUTTON}>
            복사하기
          </button>
          {!open && (
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="min-h-11 px-2 text-sm font-medium text-stone-700 underline"
            >
              다 읽기
            </button>
          )}
          {copied && (
            <span
              role={copied === 'ok' ? 'status' : 'alert'}
              className={`text-sm ${copied === 'ok' ? 'text-emerald-700' : 'text-rose-700'}`}
            >
              {copied === 'ok' ? '복사했어요.' : '복사가 안 돼요. 글을 길게 눌러 복사해 주세요.'}
            </span>
          )}
        </div>
        {plan.fromCode.includes('proposal') && (
          <p className="mt-2 text-xs text-stone-500">{words.FROM_CODE.proposal}</p>
        )}
      </div>
    </section>
  )
}

// ── 6. 지금 분석하기, 멈추기, 다시 켜기 ───────────────────────────────────────

function Switches({
  view,
  busy,
  said,
  act,
}: {
  view: SalesView
  busy: string | null
  said: Said | null
  act: (action: SalesAction, done: string) => Promise<void>
}) {
  const stopped = view.mode === 'stopped'
  return (
    <section aria-label="켜고 끄기">
      <SectionTitle>켜고 끄기</SectionTitle>
      <div className={`${CARD} space-y-4`}>
        {stopped ? (
          <div>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() =>
                void act(
                  { action: 'start' },
                  `다시 켰어요. 골라 둔 카드가 돌아와요. ${words.MINUTES}`
                )
              }
              className={`${MAIN_BUTTON} w-full sm:w-auto`}
            >
              {busy === 'start' ? '켜는 중…' : '다시 켜기'}
            </button>
          </div>
        ) : (
          <>
            <div>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void act({ action: 'analyze' }, '분석이 끝났어요.')}
                className={`${MAIN_BUTTON} w-full sm:w-auto`}
              >
                {busy === 'analyze' ? '분석하는 중…' : '지금 분석하기'}
              </button>
              <p className="mt-2 text-[13px] text-stone-600">
                {busy === 'analyze'
                  ? '몇 분 걸려요. 이 화면을 켜 두세요.'
                  : '몇 분 걸려요. 카드가 바뀔 수도 있어요. 하루에 몇 번만 돼요.'}
              </p>
              <SaidLine said={said} at="analyze" />
            </div>
            <div className="border-t border-stone-100 pt-4">
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void act({ action: 'stop' }, `멈췄어요. ${words.MINUTES}`)}
                className={`${QUIET_BUTTON} w-full sm:w-auto`}
              >
                {busy === 'stop' ? '멈추는 중…' : '멈추기'}
              </button>
              <p className="mt-2 text-[13px] text-stone-600">
                누르면 AI가 쉬어요. 손님은 원래 카드를 봐요.
              </p>
            </div>
          </>
        )}
        {/* 누른 단추가 다른 단추로 바뀌어도 답은 남는다. */}
        <SaidLine said={said} at="stop" />
        <SaidLine said={said} at="start" />
        {view.spentUsd && (
          <p className="border-t border-stone-100 pt-3 text-xs text-stone-500">
            {words.spentText(view.spentUsd)}
          </p>
        )}
      </div>
    </section>
  )
}

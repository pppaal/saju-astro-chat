'use client'

// 매출 AI — 첫 화면이 네 가지에 답한다: 팔렸나, 몇 명 왔나, AI가 무엇을 바꿨나, 고장 난 곳이 있나.
// 나머지는 접혀 있고, 닫힌 채로도 한 줄로 답이 보인다. 결제가 고장 났을 때만 그것이 맨 위에 온다.
// 자료는 GET·POST /api/admin/sales, 말은 words.ts 와 옆의 *Words.ts.

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState, type Ref } from 'react'
import type {
  Count,
  SalesAction,
  SalesAnswer,
  SalesMode,
  SalesReport,
  SalesState,
  SalesView,
} from '@/lib/sales/types'
import { isAbortError, useLatestRequest } from '../useLatestRequest'
import { Changes } from './Changes'
import * as glance from './glanceWords'
import { Orders } from './Orders'
import {
  CARD,
  DeadButtons,
  Fold,
  keyOf,
  MAIN_BUTTON,
  QUIET_BUTTON,
  SaidLine,
  type Said,
} from './parts'
import { Months, Pay } from './PayAndMonths'
import { Products } from './Products'
import { Reach, WaysIn } from './WaysIn'
import * as words from './words'

const API = '/api/admin/sales'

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
  const analysis = useRef<HTMLDetailsElement>(null)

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
        const yearOnSale = next.yearOnSale ?? now?.yearOnSale ?? false
        return { ...next, report, reach, months, yearOnSale }
      })
      if (next.report) setFailed(false)
      const notDone = analyzing
        ? words.outcomeText(next.state?.lastRun?.outcome, next.spentUsd)
        : null
      setSaid(notDone ? { key, text: notDone, bad: true } : { key, text: done })
      if (analyzing && !notDone && analysis.current) {
        analysis.current.open = true
        analysis.current.scrollIntoView?.({ block: 'center' })
      }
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
        <div className="space-y-5">
          <PayAlert pay={view.report.pay} />
          <ModeNote mode={view.mode} />
          <Top report={view.report} />
          <Glance view={view} />
          <Lines report={view.report} />
          <div className="space-y-2.5">
            {view.state && (
              <>
                <Changes
                  state={view.state}
                  mode={view.mode}
                  report={view.report}
                  yearOnSale={view.yearOnSale}
                  busy={busy}
                  said={said}
                  onUndo={(id) => void act({ action: 'undo', id }, `되돌렸어요. ${words.MINUTES}`)}
                />
                <Orders state={view.state} months={view.months} now={view.report.at} />
                <Analysis ref={analysis} state={view.state} problem={problemOf(view, said)} />
              </>
            )}
            <Products report={view.report} />
            <WaysIn report={view.report} reach={view.reach} />
            <Reach reach={view.reach} now={view.report.at} />
            <Pay report={view.report} />
            <Months months={view.months} now={view.report.at} />
          </div>
          {(view.mode === 'on' || view.mode === 'stopped') && (
            <Switches view={view} busy={busy} said={said} act={act} />
          )}
        </div>
      )}
    </div>
  )
}

/** 분석이 못 끝난 까닭이나 글이 오래됐다는 말. 방금 누른 단추 옆에 이미 나온 말은 또 하지 않는다. */
function problemOf(view: SalesView, said: Said | null): string | null {
  if (said?.key === 'analyze') return null
  return (
    words.outcomeText(view.state?.lastRun?.outcome, view.spentUsd) ??
    words.oldPlanText(view, view.report.at)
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

/** 결제가 고장 났을 때만. 아니면 아무것도 그리지 않는다. */
function PayAlert({ pay }: { pay: SalesReport['pay'] }) {
  const trouble = glance.payTrouble(pay)
  if (trouble.length === 0) return null
  return (
    <div
      role="alert"
      className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900"
    >
      <p className="text-[15px] font-semibold">결제에 문제가 있어요.</p>
      <ul className="mt-1 list-disc space-y-0.5 pl-5">
        {trouble.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <Link href="/admin/revenue" className="mt-1 inline-block py-2 font-medium underline">
        결제 설정 점검 열기
      </Link>
    </div>
  )
}

// ── 1. 판매와 방문자 ──────────────────────────────────────────────────────────

function Top({ report }: { report: SalesReport }) {
  const { last7, prev7 } = report.site
  const reached = typeof last7.sales === 'number' && last7.sales >= words.WEEK_GOAL
  const where = words.soldWhere(report, 'last7')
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
      {where && <p className="mt-3 text-sm font-semibold text-emerald-800">{where}</p>}
    </section>
  )
}

// ── 2. 한눈에: 바꾼 것, 이번 달 방향, 고장 난 곳 ─────────────────────────────

function Glance({ view }: { view: SalesView }) {
  const now = view.report.at
  const broken = glance.brokenText(view)
  const rows: { name: string; text: string; tone?: string }[] = [
    { name: '이번 주', text: glance.thisWeekText(view, now) },
    { name: '이번 달 방향', text: glance.monthText(view, now) },
    {
      name: '고장 난 곳',
      text: broken.text,
      tone: broken.bad ? 'text-rose-700 font-semibold' : '',
    },
  ]
  const proposal = glance.waitsForAYes(view)
  if (proposal) {
    rows.push({ name: '정해 주실 것', text: proposal, tone: 'text-rose-700 font-semibold' })
  }
  return (
    <section aria-label="한눈에">
      <dl className="divide-y divide-stone-100 rounded-2xl border border-stone-200 bg-white px-4 shadow-sm">
        {rows.map(({ name, text, tone = '' }) => (
          <div key={name} className="flex gap-3 py-2.5">
            <dt className="w-[5.5rem] shrink-0 text-[13px] leading-6 text-stone-500">{name}</dt>
            <dd className={`text-[15px] leading-6 ${tone || 'text-stone-900'}`}>{text}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

// ── 3. 숫자를 읽는 말 ─────────────────────────────────────────────────────────

function Lines({ report }: { report: SalesReport }) {
  const dead = words.deadButtonsText(report.windows, 'top')
  const reasons = glance.reasonsNotProof(report)
  return (
    <section aria-label="숫자 풀이">
      <ul className="space-y-1 text-sm text-stone-700">
        {words.topLines(report).map((line) => (
          <li key={line}>{line}</li>
        ))}
        {reasons && <li>{reasons}</li>}
        <li className="text-xs text-stone-500">
          지난 7일은 {words.windowDays(report.windows.last7)}이에요 (미국 날짜).
        </li>
      </ul>
      {dead && <DeadButtons text={dead} />}
    </section>
  )
}

// ── 4. AI 의 분석 (접힘) ──────────────────────────────────────────────────────

function Analysis({
  state: { plan, changes },
  problem,
  ref,
}: {
  state: SalesState
  problem: string | null
  ref: Ref<HTMLDetailsElement>
}) {
  return (
    <Fold
      ref={ref}
      title="AI의 분석"
      hint={problem ? '봐 주세요.' : plan ? words.planWhen(plan) : '아직 분석한 적이 없어요.'}
      warn={problem !== null}
    >
      {problem && (
        <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{problem}</p>
      )}
      {plan ? (
        <>
          {problem && <p className="text-xs text-stone-500">{words.planWhen(plan)}</p>}
          <dl className="space-y-3 text-[15px] leading-relaxed text-stone-900">
            {(
              [
                ['막힌 것 같은 곳', plan.stuck],
                ['왜 그럴까', plan.cause],
                ['이번 주', plan.week],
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
    </Fold>
  )
}

// ── 5. 지금 분석하기, 멈추기, 다시 켜기 ───────────────────────────────────────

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
      <h2 className="mb-2 text-base font-semibold text-stone-900">켜고 끄기</h2>
      <div className={`${CARD} space-y-4`}>
        {stopped ? (
          <div>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() =>
                void act(
                  { action: 'start' },
                  `다시 켰어요. 골라 둔 것이 돌아와요. ${words.MINUTES}`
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
                  : '몇 분 걸려요. 하나가 바뀔 수도 있어요. 하루에 몇 번만 돼요.'}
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
                누르면 AI가 쉬어요. 손님은 처음 화면을 보고, 새 만화와 글은 눌러 줘야 올라가요.
                숫자는 계속 세요.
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

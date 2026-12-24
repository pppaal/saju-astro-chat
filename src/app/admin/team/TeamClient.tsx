'use client'

import { useState } from 'react'
import type { TeamCount, TeamNumber } from '@/lib/team/numbers'
import type { TeamData, TeamState } from '@/lib/team/state'
import {
  countingWords,
  HOW_WE_COUNT,
  NOTHING_YET,
  NOTHING_YET_MORE,
  NUMBER_LABEL,
  ONLY_LOOKS,
  peopleText,
  PERIODS,
  periodText,
  SIDE_BY_SIDE,
  stateWords,
} from '@/lib/team/words'
import { EmptyBox, FailedBox, LoadingBox, useAdminLoad } from '../LoadState'

const NUMBERS = Object.keys(NUMBER_LABEL) as TeamNumber[]

export default function TeamClient() {
  const [period, setPeriod] = useState<keyof TeamCount>('last7')
  const { data, loading, error, reload } = useAdminLoad<TeamData>(
    '/api/admin/team',
    (d) => !!d.day && !!d.state?.state && !!d.numbers && NUMBERS.every((n) => n in d.numbers!)
  )
  const nothingYet = !!data && NUMBERS.every((n) => data.numbers[n]?.last28 === 0)

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-stone-900">AI 팀</h1>
          <p className="mt-1 text-base leading-relaxed text-stone-600">{ONLY_LOOKS}</p>
        </div>
        <button
          type="button"
          onClick={reload}
          disabled={loading}
          className="min-h-[44px] whitespace-nowrap rounded-full border border-stone-300 bg-white px-5 text-base font-medium text-stone-700 transition hover:bg-stone-100 disabled:opacity-60"
        >
          {loading ? '새로고침 중…' : '새로고침'}
        </button>
      </div>

      {error && (
        <FailedBox
          what="AI 팀 숫자를"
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
      ) : nothingYet ? (
        <div className="space-y-6">
          <StateCard state={data.state} />
          <EmptyBox>
            <p className="font-semibold text-stone-800">{NOTHING_YET}</p>
            <p className="mt-2">{NOTHING_YET_MORE}</p>
          </EmptyBox>
        </div>
      ) : (
        <div className="space-y-6">
          <StateCard state={data.state} />

          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-stone-900">
                {periodText(period, data.day)}
              </h2>
              <div
                role="group"
                aria-label="기간"
                className="flex gap-1 rounded-full border border-stone-200 bg-white p-1"
              >
                {PERIODS.map((p) => (
                  <button
                    key={p.key}
                    type="button"
                    aria-pressed={period === p.key}
                    onClick={() => setPeriod(p.key)}
                    className={`min-h-[44px] whitespace-nowrap rounded-full px-4 text-base font-medium transition ${
                      period === p.key
                        ? 'bg-stone-900 text-white'
                        : 'text-stone-600 hover:bg-stone-100'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <dl className="mt-3 divide-y divide-stone-200 sm:mt-6 sm:grid sm:grid-cols-5 sm:gap-x-4 sm:divide-y-0">
              {NUMBERS.map((n) => (
                <div
                  key={n}
                  className="flex items-baseline justify-between gap-3 py-3 sm:flex-col sm:justify-start sm:gap-1 sm:py-0"
                >
                  <dt className="text-base text-stone-600">{NUMBER_LABEL[n]}</dt>
                  <dd
                    className={
                      data.numbers[n]
                        ? 'whitespace-nowrap text-2xl font-semibold tabular-nums text-stone-900'
                        : 'whitespace-nowrap text-base font-medium text-rose-700'
                    }
                  >
                    {peopleText(n, data.numbers[n], period)}
                  </dd>
                </div>
              ))}
            </dl>

            <div className="mt-5 space-y-1 border-t border-stone-200 pt-4 text-base leading-relaxed text-stone-600">
              <p>{SIDE_BY_SIDE}</p>
              {countingWords(data.counting).map((line) => (
                <p key={line}>{line}</p>
              ))}
            </div>

            <details className="mt-3 text-base leading-relaxed text-stone-600">
              <summary className="flex min-h-[44px] cursor-pointer items-center font-medium text-stone-800 underline underline-offset-4">
                이 숫자는 어떻게 세나요?
              </summary>
              <ul className="mt-1 list-disc space-y-2 pl-5">
                {HOW_WE_COUNT.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </details>
          </section>
        </div>
      )}
    </div>
  )
}

const TONE: Record<TeamState['state'], string> = {
  broken: 'border-rose-200 bg-rose-50 text-rose-900',
  cannot_see: 'border-amber-200 bg-amber-50 text-amber-900',
  // 초록으로 칠하지 않는다 — 고장을 못 찾았다는 것뿐이다.
  working: 'border-stone-200 bg-white text-stone-700',
}

function StateCard({ state }: { state: TeamState }) {
  const words = stateWords(state)
  return (
    <section
      className={`rounded-2xl border p-5 text-base leading-relaxed shadow-sm ${TONE[state.state]}`}
    >
      <h2 className="text-lg font-semibold text-stone-900">{words.title}</h2>
      {words.lines.map((line) => (
        <p key={line} className="mt-1">
          {line}
        </p>
      ))}
      {words.notChecked.length > 0 && (
        // 늘 같은 회색 — 빨간 칸 안에서 이것들도 고장 난 것처럼 읽히면 안 된다.
        <div className="mt-3 text-stone-600">
          <p className="font-medium">아직 이건 확인하지 않아요.</p>
          <ul className="list-disc pl-5">
            {words.notChecked.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

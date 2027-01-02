'use client'

// AI가 바꾼 것 — 여섯 자리에 지금 있는 것, 그 결과, 되돌리기. 그 아래 그 밖에 바뀐 것, 멈췄던 때, 지난 기록, 오늘 만화.

import { useState } from 'react'
import { CARD_NAME } from '@/lib/sales/cards'
import { FIXED_NAME, PLACE_NAME } from '@/lib/sales/names'
import {
  PLACES,
  UNDOABLE_FIXED,
  type Place,
  type SalesMode,
  type SalesReport,
  type SalesState,
} from '@/lib/sales/types'
import * as words from './changeWords'
import { Comics } from './Comics'
import { Fold, Inner, QUIET_BUTTON, SaidLine, type Said } from './parts'
import { dayText } from './words'

interface Undo {
  busy: string | null
  said: Said | null
  onUndo: (id: string) => void
}

export function Changes({
  state,
  mode,
  report,
  yearOnSale,
  ...undo
}: { state: SalesState; mode: SalesMode; report: SalesReport; yearOnSale: boolean } & Undo) {
  const [opened, setOpened] = useState(false)
  const standing = new Set(PLACES.map((place) => words.standingChange(state, place)))
  const past = state.changes.filter((change) => !standing.has(change))
  return (
    <Fold title="AI가 바꾼 것" hint={words.changesHint(state)} onOpen={() => setOpened(true)}>
      <p className="text-sm text-stone-600">
        {words.WHAT_IT_MAY}
        {state.changes.length > 0 && ' 본 사람은 지난 28일과 오늘을 센 거예요.'}
      </p>
      {mode !== 'on' && state.changes.length > 0 && (
        <p className="mt-2 text-sm text-amber-800">
          지금은 손님에게 처음 화면이 보여요. 다시 켜면 아래 것이 보여요.
        </p>
      )}
      {state.changes.length > 0 && (
        <div className="mt-2 divide-y divide-stone-100">
          {PLACES.map((place) => (
            <PlaceRow
              key={place}
              place={place}
              state={state}
              report={report}
              yearOnSale={yearOnSale}
              {...undo}
            />
          ))}
        </div>
      )}
      <Fixed state={state} {...undo} />
      {past.length > 0 && (
        <Inner title={`지난 기록 ${past.length}개`}>
          <ul className="space-y-2 pb-2 text-[13px]">
            {past.map((change) => {
              const ended = words.endedText(change)
              return (
                <li key={change.id}>
                  <span className="text-stone-500">
                    {dayText(change.at)} · {PLACE_NAME[change.place]}
                  </span>
                  <br />
                  {CARD_NAME[change.from]} → {CARD_NAME[change.to]}
                  {ended && <strong> ({ended})</strong>}
                </li>
              )
            })}
          </ul>
        </Inner>
      )}
      {opened && <Comics />}
    </Fold>
  )
}

function UndoButton({ id, name, busy, onUndo }: Undo & { id: string; name: string }) {
  return (
    <button
      type="button"
      onClick={() => onUndo(id)}
      disabled={busy !== null}
      aria-label={`${name} 되돌리기`}
      className={`${QUIET_BUTTON} shrink-0`}
    >
      {busy === id ? '되돌리는 중…' : '되돌리기'}
    </button>
  )
}

function PlaceRow({
  place,
  state,
  report,
  yearOnSale,
  ...undo
}: { place: Place; state: SalesState; report: SalesReport; yearOnSale: boolean } & Undo) {
  const change = words.standingChange(state, place)
  const shown = words.shownText(report, state, place)
  const instead = words.servedInstead(state, place, report.at, yearOnSale)
  return (
    <div className="py-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[13px] text-stone-500">{PLACE_NAME[place]}</p>
          <p className="text-[15px] font-semibold text-stone-900">
            {CARD_NAME[state.cards[place]]}
          </p>
        </div>
        {change && <UndoButton id={change.id} name={PLACE_NAME[place]} {...undo} />}
      </div>
      {instead && <p className="text-[13px] text-amber-800">{instead}</p>}
      {change && (
        <p className="mt-0.5 text-sm text-stone-700">
          {dayText(change.at)}에{change.start && ' AI가 시작하면서'} 바꿨어요. {change.why}
        </p>
      )}
      {shown && <p className="text-[13px] text-stone-600">{shown}</p>}
      {change && <p className="text-[13px] text-stone-600">{words.verdictText(change)}</p>}
      {state.changes
        .filter((c) => c.place === place)
        .map((c) => (
          <SaidLine key={c.id} said={undo.said} at={c.id} />
        ))}
    </div>
  )
}

/** 자리가 아닌 것이 바뀐 일과, 멈췄던 때. 이런 날이 끼면 결과를 "아직 몰라요"로 적는다. */
function Fixed({ state, ...undo }: { state: SalesState } & Undo) {
  if (state.fixed.length === 0 && state.pauses.length === 0) return null
  return (
    <div className="border-t border-stone-100 py-3">
      <h3 className="text-[13px] font-semibold text-stone-500">그 밖에 바뀐 것</h3>
      <ul className="mt-1 space-y-2 text-sm text-stone-800">
        {state.fixed.map((one) => (
          <li key={one.id}>
            <div className="flex items-center justify-between gap-3">
              <span>
                {dayText(one.at)}: {FIXED_NAME[one.what]}
                {one.undoneAt && <strong> ({dayText(one.undoneAt)}에 되돌림)</strong>}
              </span>
              {UNDOABLE_FIXED.includes(one.what) && !one.undoneAt && (
                <UndoButton id={one.id} name="멈춘 글" {...undo} />
              )}
            </div>
            <SaidLine said={undo.said} at={one.id} />
          </li>
        ))}
        {state.pauses.length > 0 && (
          <li>AI가 쉬었던 때: {state.pauses.map(words.pauseText).join(', ')}</li>
        )}
      </ul>
    </div>
  )
}

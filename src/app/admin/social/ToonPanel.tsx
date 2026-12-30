'use client'

// 만화 칸 — 자동 만화(SOCIAL_TOONS)의 하루치를 그림 그대로 보고 "올려도 돼요 / 빼기"를 누른다.
// 자료는 GET·POST /api/admin/social/toons (규칙은 src/lib/social/toon/pipeline/day.ts). 스위치가 꺼져 있고
// 그날 만화도 없으면 아무것도 그리지 않는다.

import { useCallback, useEffect, useRef, useState } from 'react'
import { socialDayKey } from '@/lib/social/dayKey'
import type { ToonDayView, ToonState, ToonView } from '@/lib/social/toon/pipeline/day'

const SERIES_NAME: Record<ToonView['series'], string> = {
  tarot: '타로 카드',
  animals: '열두 동물',
  sky: '별과 행성',
}

const STATE: Record<ToonState, { text: string; style: string }> = {
  waiting: { text: '기다리는 중', style: 'bg-amber-100 text-amber-800' },
  planned: { text: '올릴 예정', style: 'bg-emerald-100 text-emerald-800' },
  posted: { text: '올라감', style: 'bg-sky-100 text-sky-800' },
  dropped: { text: '뺐어요', style: 'bg-stone-200 text-stone-600' },
  check: { text: '올라갔는지 확인해 주세요', style: 'bg-rose-100 text-rose-700' },
  no: { text: '안 올라가요', style: 'bg-stone-200 text-stone-600' },
}

// 발행 시각(pick.ts TOON_SLOT_HOURS_UTC)을 한국 시각으로 — UTC+9.
const PLATFORM: Record<ToonView['on'], { name: string; times: string }> = {
  instagram: { name: '인스타그램', times: '한국 시각 밤 12시, 새벽 4시, 아침 8시쯤' },
  threads: { name: '쓰레드', times: '한국 시각 밤 10시, 새벽 2시, 아침 10시쯤' },
}

function shiftDay(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

function koDay(date: string): string {
  const [, m, d] = date.split('-').map(Number)
  return `${m}월 ${d}일`
}

/** 위에 한 줄로 — 지금 어떻게 돌아가는지. */
function modeLine(v: ToonDayView): string {
  if (!v.mode) return '만화가 꺼져 있어서 아무것도 올라가지 않아요.'
  if (!v.start) {
    return '시작하는 날이 아직 없어요. Vercel 에서 SOCIAL_TOONS_START 에 날짜를 넣으면 그날부터 만화가 나가요.'
  }
  if (v.day === null) return `만화는 ${koDay(v.start)}부터 나가요. 그날까지는 예전 글이 나가요.`
  if (!v.autoPublish) return '자동 게시가 꺼져 있어서 지금은 아무것도 올라가지 않아요.'
  return v.mode === 'hold'
    ? '미리 보신 첫 일주일 만화는 저절로 올라가요. 새로 만든 만화는 "올려도 돼요"를 눌러야 올라가요.'
    : '저절로 올라가요. 싫은 만화만 빼 주세요.'
}

/** 만화가 하나도 없는 날에 — 아직인지, 못 만든 것인지. */
function emptyLine(v: ToonDayView): string {
  if (v.date < socialDayKey()) return '이 날은 만화가 없었어요.'
  if (v.day === null || !v.runsOver) {
    return '이 날 만화는 아직 없어요. 매일 한국 시각 저녁 5시 반에서 7시 반 사이에 만들어져요.'
  }
  return '오늘 만화를 만들지 못했어요. 아래 단추로 다시 만들어 볼 수 있어요.'
}

export default function ToonPanel({
  date,
  onDate,
  refresh,
  making,
  onMakeNew,
}: {
  date: string
  onDate: (date: string) => void
  /** 바뀌면 다시 읽는다 (초안을 새로 만든 뒤) */
  refresh: number
  making: boolean
  onMakeNew: () => void
}) {
  const [view, setView] = useState<ToonDayView | null>(null)
  const [error, setError] = useState<string | null>(null)
  /** 답이 저장되지 않은 만화 */
  const [unsaved, setUnsaved] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const wanted = useRef(date)

  const load = useCallback(async (d: string) => {
    wanted.current = d
    try {
      const res = await fetch(`/api/admin/social/toons?date=${d}`, { cache: 'no-store' })
      const json = (await res.json().catch(() => null)) as { data?: { toons?: ToonDayView } } | null
      if (wanted.current !== d) return
      if (!res.ok) throw new Error('failed')
      setView(json?.data?.toons ?? null)
      setError(null)
      setUnsaved(null)
    } catch {
      if (wanted.current === d) setError('만화를 불러오지 못했어요.')
    }
  }, [])

  useEffect(() => {
    void load(date)
  }, [load, date, refresh])

  const choose = async (comic: ToonView, choice: 'ok' | 'drop') => {
    if (!view) return
    setBusy(comic.id)
    setUnsaved(null)
    try {
      const res = await fetch('/api/admin/social/toons', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date: view.date, id: comic.id, choice }),
      })
      const json = (await res.json().catch(() => null)) as { data?: { toons?: ToonDayView } } | null
      const next = json?.data?.toons
      if (!res.ok || !next) throw new Error('failed')
      if (wanted.current === next.date) setView(next)
    } catch {
      setUnsaved(comic.id)
    } finally {
      setBusy(null)
    }
  }

  const notRead = error ? (
    <p role="alert" className="mt-2 text-sm text-rose-700">
      {error}{' '}
      <button type="button" onClick={() => void load(date)} className="min-h-11 px-1 underline">
        다시 읽기
      </button>
    </p>
  ) : null

  if (!view) {
    return notRead ? (
      <div className="mb-6 rounded-xl border border-stone-200 bg-white px-4 pb-4 pt-2">
        {notRead}
      </div>
    ) : null
  }
  if (!view.mode && view.comics.length === 0) return null

  const canMake = view.day !== null && view.date >= socialDayKey()
  const dropped = view.comics.some((c) => c.state === 'dropped')
  return (
    <section
      aria-label="만화"
      className="mb-6 break-keep rounded-xl border border-stone-200 bg-white p-4 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-stone-900">
          {koDay(view.date)} 만화
          {view.day !== null ? (
            <span className="ml-2 text-sm font-normal text-stone-500">{view.day}일째</span>
          ) : null}
        </h2>
        <div className="flex gap-1.5">
          <DayButton onClick={() => onDate(shiftDay(view.date, -1))}>전날</DayButton>
          <DayButton onClick={() => onDate(socialDayKey())}>오늘</DayButton>
          <DayButton onClick={() => onDate(shiftDay(view.date, 1))}>다음 날</DayButton>
        </div>
      </div>
      <p className="mt-1 text-sm text-stone-600">{modeLine(view)}</p>
      {notRead}

      {view.comics.length === 0 ? (
        <p className="mt-4 rounded-lg bg-stone-50 px-4 py-6 text-center text-sm text-stone-500">
          {emptyLine(view)}
        </p>
      ) : (
        (['instagram', 'threads'] as const).map((on) => {
          const comics = view.comics.filter((c) => c.on === on)
          if (comics.length === 0) return null
          return (
            <div key={on} className="mt-5">
              <h3 className="text-sm font-semibold text-stone-800">
                {PLATFORM[on].name}
                <span className="ml-2 font-normal text-stone-500">{PLATFORM[on].times}</span>
              </h3>
              <p className="mb-2 text-xs text-stone-500">
                {on === 'instagram'
                  ? '여기서 누르면 이틀 뒤 쓰레드에도 똑같이 적용돼요.'
                  : '이틀 전 인스타그램에 나간 만화예요. 첫 이틀은 따로 준비한 만화예요.'}
              </p>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {comics.map((c) => (
                  <ToonCard
                    key={c.id}
                    comic={c}
                    busy={busy === c.id}
                    unsaved={unsaved === c.id}
                    onChoose={choose}
                  />
                ))}
              </div>
            </div>
          )
        })
      )}

      {canMake && (dropped || view.comics.length < 6) ? (
        <button
          type="button"
          onClick={onMakeNew}
          disabled={making}
          className="mt-4 min-h-11 rounded-full border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50"
        >
          {making ? '만드는 중… (최대 4분)' : '빈자리에 새 만화 만들기'}
        </button>
      ) : null}
    </section>
  )
}

function DayButton({ onClick, children }: { onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="min-h-11 rounded-full bg-stone-100 px-3 text-xs font-medium text-stone-700 hover:bg-stone-200"
    >
      {children}
    </button>
  )
}

function ToonCard({
  comic,
  busy,
  unsaved,
  onChoose,
}: {
  comic: ToonView
  busy: boolean
  unsaved: boolean
  onChoose: (comic: ToonView, choice: 'ok' | 'drop') => Promise<void>
}) {
  const [shown, setShown] = useState(1)
  const total = comic.pictures.length
  const state = STATE[comic.state]
  const open = comic.state === 'waiting' || comic.state === 'planned' || comic.state === 'dropped'
  // 이미 올라간 인스타그램 만화도 이틀 뒤 쓰레드에서는 뺄 수 있다.
  const laterThreads = comic.state === 'posted' && comic.on === 'instagram'
  return (
    <article className="flex flex-col overflow-hidden rounded-xl border border-stone-200">
      <div
        role="group"
        aria-label={`${comic.title} 그림 ${total}장`}
        tabIndex={0}
        onScroll={(e) => {
          const el = e.currentTarget
          setShown(Math.min(total, Math.round(el.scrollLeft / Math.max(1, el.clientWidth)) + 1))
        }}
        className={`flex snap-x snap-mandatory overflow-x-auto bg-stone-100 ${comic.state === 'dropped' ? 'opacity-40' : ''}`}
      >
        {comic.pictures.map((src, i) => (
          // eslint-disable-next-line @next/next/no-img-element -- 우리 서버가 그린 그림 그대로 봐야 한다
          <img
            key={src}
            src={src}
            alt={`${comic.title} ${i + 1}/${total}`}
            loading="lazy"
            width={1080}
            height={1350}
            className="aspect-[4/5] h-auto w-full shrink-0 snap-center"
          />
        ))}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${state.style}`}>
            {state.text}
          </span>
          <span className="text-xs text-stone-500">
            {total > 1 ? `${shown} / ${total} · 옆으로 넘기세요` : '그림 1장'}
          </span>
        </div>
        <p className="text-sm font-semibold text-stone-900">
          {SERIES_NAME[comic.series]}
          <span className="ml-1.5 font-normal text-stone-500">{comic.title}</span>
        </p>
        {comic.failed && comic.state === 'planned' ? (
          <p className="text-xs text-rose-700">한 번 못 올렸어요. 다음 시간에 다시 해 볼게요.</p>
        ) : null}
        {comic.url ? (
          <a
            href={comic.url}
            target="_blank"
            rel="noopener noreferrer"
            className="py-2 text-xs font-medium text-sky-700 underline"
          >
            올라간 글 보기
          </a>
        ) : null}
        {comic.story ? (
          <a
            href={comic.story}
            target="_blank"
            rel="noopener noreferrer"
            className="py-2 text-xs font-medium text-sky-700 underline"
          >
            스토리 그림 보기
          </a>
        ) : null}
        <details className="text-xs text-stone-600">
          <summary className="cursor-pointer select-none py-2">같이 올라가는 글</summary>
          <p className="mt-1 whitespace-pre-wrap break-words">
            {comic.caption}
            {comic.tags.length > 0 ? `\n\n${comic.tags.join(' ')}` : ''}
          </p>
        </details>
        {unsaved ? (
          <p role="alert" className="text-xs text-rose-700">
            저장하지 못했어요. 다시 눌러 주세요.
          </p>
        ) : null}
        {open ? (
          <div className="mt-auto flex gap-2 pt-1">
            <button
              type="button"
              disabled={busy || comic.choice === 'ok'}
              onClick={() => void onChoose(comic, 'ok')}
              className="min-h-11 flex-1 rounded-full bg-stone-900 px-3 text-sm font-semibold text-white hover:bg-stone-700 disabled:opacity-40"
            >
              올려도 돼요
            </button>
            <button
              type="button"
              disabled={busy || comic.state === 'dropped'}
              onClick={() => void onChoose(comic, 'drop')}
              className="min-h-11 rounded-full border border-stone-300 bg-white px-4 text-sm font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-40"
            >
              빼기
            </button>
          </div>
        ) : null}
        {laterThreads ? (
          <button
            type="button"
            disabled={busy || comic.choice === 'drop'}
            onClick={() => void onChoose(comic, 'drop')}
            className="mt-auto min-h-11 rounded-full border border-stone-300 bg-white px-4 text-sm font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-60"
          >
            {comic.choice === 'drop' ? '쓰레드에는 안 올라가요' : '쓰레드에는 빼기'}
          </button>
        ) : null}
      </div>
    </article>
  )
}

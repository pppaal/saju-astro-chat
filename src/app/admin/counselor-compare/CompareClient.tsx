'use client'

// 준비한 질문의 답은 cron/counselor-compare 가 저절로 받고, 여기서는 버튼으로도 받는다. 온 답을 읽고 돈이 아깝지
// 않은지 고른다. 자료와 규칙은 src/lib/admin/counselorCompare.

import { useCallback, useEffect, useRef, useState } from 'react'
import type { CompareView } from '@/lib/admin/counselorCompare/view'
import type { Letter } from '@/lib/admin/counselorCompare/questions'
import TalkCard from './TalkCard'

const ADDRESS = '/api/admin/counselor-compare'
const LOOK_EVERY_MS = 5000

export default function CompareClient() {
  const [view, setView] = useState<CompareView | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  /** 버튼을 눌렀거나, 열었을 때 이미 받는 중이면 끝까지 이어서 받는다. */
  const [going, setGoing] = useState(false)
  const line = useRef<Promise<unknown>>(Promise.resolve())
  const waiting = useRef(0)

  /** 한 번에 하나씩, 온 차례대로. 고른 것은 기다렸다가 꼭 보내고, 그냥 보는 것은 바쁘면 건너뛴다. */
  const talk = useCallback((wish?: object): Promise<CompareView | null> => {
    if (!wish && waiting.current) return Promise.resolve(null)
    waiting.current += 1
    const mine = line.current.then(async () => {
      try {
        const next = await send(wish)
        setView(next)
        setProblem(null)
        return next
      } catch (err) {
        setProblem(sayProblem(err))
        return null
      } finally {
        waiting.current -= 1
      }
    })
    line.current = mine
    return mine
  }, [])

  useEffect(() => {
    void talk().then((v) => v?.running && setGoing(true))
  }, [talk])

  useEffect(() => {
    if (!going) return
    let last = view
    const look = async () => {
      const next = await talk(last?.more ? { action: 'next' } : undefined)
      if (!next) return
      last = next
      if (!next.running && !next.more) setGoing(false)
    }
    const timer = setInterval(() => void look(), LOOK_EVERY_MS)
    const back = () => {
      if (document.visibilityState === 'visible') void look()
    }
    document.addEventListener('visibilitychange', back)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', back)
    }
    // view 는 시작할 때의 것만 쓴다. 그 뒤로는 look 이 받은 것을 이어 쓴다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [going, talk])

  useScreenAwake(going)

  const start = async () => {
    setGoing(true)
    const next = await talk({ action: 'start' })
    if (!next) setGoing(false)
  }

  const choose = async (id: string, good: Letter[]) =>
    (await talk({ action: 'choose', talk: id, good })) !== null

  return (
    <div className="break-keep [overflow-wrap:anywhere]">
      <h1 className="text-2xl font-semibold tracking-tight">상담사 비교</h1>
      <p className="mt-2 max-w-2xl leading-relaxed text-stone-600">
        지어낸 사람들의 질문 5개를 첫 비교 뒤에 고친 상담사에게 물어요. 답을 읽고 돈이 아깝지 않은지
        골라 주세요. 손님이 쓰는 상담사는 바뀌지 않아요.
      </p>

      {problem && (
        <p role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-4">
          {problem}
        </p>
      )}
      {!view && !problem && <p className="mt-6 text-stone-500">불러오는 중이에요.</p>}

      {view && (
        <>
          <Progress view={view} going={going} onStart={() => void start()} />
          <Chosen talks={view.talks} />
          {sameWords(view.talks) && (
            <p className="mt-6 text-stone-600">
              말이 똑같은 질문이 있어요. 사람마다 답이 달라지는지 보려는 거예요.
            </p>
          )}
          <div className="mt-8 space-y-6">
            {view.talks.map((t, i) => (
              <TalkCard key={t.id} no={i + 1} talk={t} onChoose={(good) => choose(t.id, good)} />
            ))}
          </div>
        </>
      )}
    </div>
  )
}

function Chosen({ talks }: { talks: CompareView['talks'] }) {
  const chosen = talks.flatMap((t) => t.choice ?? [])
  if (!chosen.length) return null
  return (
    <p className="mt-6 font-medium">
      질문 {talks.length}개 중에 {chosen.length}개를 골랐어요. 돈이 아깝지 않은 답은{' '}
      {chosen.filter((c) => c.good.length).length}개예요.
    </p>
  )
}

const sameWords = (talks: CompareView['talks']) =>
  new Set(talks.map((t) => t.say)).size < talks.length

function Progress({
  view,
  going,
  onStart,
}: {
  view: CompareView
  going: boolean
  onStart: () => void
}) {
  const over = view.done === view.all
  const limit = view.stop === 'limit'
  const begun = view.done > 0 || view.spentUsd > 0
  return (
    <section
      aria-label="답 받기"
      className="mt-6 rounded-2xl border border-stone-200 bg-white p-5 sm:p-6"
    >
      {!over && !going && !limit && (
        <button
          type="button"
          onClick={onStart}
          className="min-h-12 w-full rounded-xl bg-stone-900 px-6 text-base font-medium text-white hover:bg-stone-700 sm:w-auto"
        >
          {begun ? '못 받은 답 이어서 받기' : `답 ${view.all}개 받기`}
        </button>
      )}
      {!begun && !going && (
        <p className="mt-3 leading-relaxed text-stone-600">
          누르지 않아도 사이트가 정해진 시각에 저절로 받아요. 지금 바로 받고 싶을 때만 눌러 주세요.
          API 잔액에서 돈이 나가고, {view.maxUsd}달러를 넘기 전에 멈춰요.
        </p>
      )}
      {(begun || going) && (
        <>
          <p role="status" className={over || going ? 'font-medium' : 'mt-4 font-medium'}>
            {over
              ? '답을 다 받았어요. 아래에서 읽고 골라 주세요.'
              : going
                ? `답을 받고 있어요. ${view.all}개 중에 ${view.done}개가 왔어요.`
                : `${view.all}개 중에 ${view.done}개를 받았어요.`}
          </p>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-stone-100" aria-hidden="true">
            <div
              className="h-full rounded-full bg-stone-900 transition-[width]"
              style={{ width: `${(100 * view.done) / view.all}%` }}
            />
          </div>
          <p className="mt-2 text-sm text-stone-600">
            지금까지 많아야 {view.spentUsd.toFixed(2)}달러 (한도 {view.maxUsd}달러)
          </p>
        </>
      )}
      {going && !over && (
        <p className="mt-2 text-sm leading-relaxed text-stone-600">
          이 화면을 켜 두면 끝까지 받아요. 닫아도 괜찮아요. 다시 열어서 버튼을 누르면 못 받은 답만
          이어서 받아요. 맨 아래 질문의 답부터 와요. 먼저 온 답은 지금 읽어도 돼요.
        </p>
      )}
      {!going && view.stop && !over && <Stopped view={view} stop={view.stop} />}
      {view.done > 0 && !going && (
        <div className="mt-4">
          <a
            href={`${ADDRESS}?file=1`}
            download="answers.json"
            className="inline-flex min-h-11 items-center rounded-xl border border-stone-300 px-4 text-sm font-medium hover:bg-stone-50"
          >
            답 전부 파일로 받기
          </a>
        </div>
      )}
    </section>
  )
}

function Stopped({ view, stop }: { view: CompareView; stop: string }) {
  const [say, detail] =
    stop === 'limit'
      ? [`${view.maxUsd}달러에 닿기 전에 멈췄어요. 답은 더 오지 않으니 받은 답까지만 읽어 주세요.`]
      : stop === 'lost'
        ? ['답 하나가 중간에 끊겼어요. 버튼을 누르면 못 받은 답만 이어서 받아요.']
        : /credit balance/i.test(stop)
          ? ['API 잔액이 모자라요. platform.claude.com에서 충전한 다음 버튼을 눌러 주세요.', stop]
          : /rate_limit|overloaded|HTTP 5|HTTP 429/i.test(stop)
            ? ['AI 서비스가 지금 바빠요. 몇 분 뒤에 버튼을 다시 눌러 주세요.', stop]
            : ['답 하나가 끝까지 오지 않았어요. 버튼을 누르면 못 받은 답만 이어서 받아요.', stop]
  return (
    <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 leading-relaxed">
      <p>{say}</p>
      {detail && (
        <details className="mt-1 text-sm text-stone-600">
          <summary className="flex min-h-11 cursor-pointer items-center">자세한 까닭</summary>
          <p className="break-words">{detail}</p>
        </details>
      )}
    </div>
  )
}

async function send(wish?: object): Promise<CompareView> {
  const res = await fetch(ADDRESS, {
    cache: 'no-store',
    ...(wish && {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(wish),
    }),
  })
  const json = (await res.json().catch(() => null)) as {
    data?: { compare?: CompareView }
    error?: { message?: string }
  } | null
  const next = json?.data?.compare
  if (!res.ok || !next) throw new Error(json?.error?.message ?? String(res.status))
  return next
}

function sayProblem(err: unknown): string {
  const why = err instanceof Error ? err.message : ''
  if (why === 'no_key') return '사이트에 API 키가 없어서 물어볼 수 없어요.'
  if (why === 'no_book') return '지금까지 받은 답을 읽지 못했어요. 잠시 뒤에 새로고침해 주세요.'
  return '연결이 잠깐 끊겼어요. 새로고침하면 받은 답이 그대로 있어요.'
}

/** 답을 받는 동안 휴대폰 화면이 꺼지지 않게. 안 되는 브라우저에서는 그냥 지나간다. */
function useScreenAwake(on: boolean) {
  useEffect(() => {
    if (!on) return
    let lock: WakeLockSentinel | undefined
    let over = false
    const hold = async () => {
      if (document.visibilityState !== 'visible') return
      const got = await navigator.wakeLock?.request('screen').catch(() => undefined)
      if (over) void got?.release()
      else lock = got
    }
    void hold()
    document.addEventListener('visibilitychange', hold)
    return () => {
      over = true
      document.removeEventListener('visibilitychange', hold)
      void lock?.release()
    }
  }, [on])
}

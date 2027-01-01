'use client'

import { useRef, useState } from 'react'
import { AnswerText } from '@/components/counselor/chat/AnswerText'
import type { Choice } from '@/lib/admin/counselorCompare/book'
import type { Letter, Version } from '@/lib/admin/counselorCompare/questions'
import type { ReadAnswer, TalkView } from '@/lib/admin/counselorCompare/view'

export type Pick = Choice

export const LETTERS: Letter[] = ['가', '나', '다']
export const VERSION_NAME: Record<Version, string> = {
  a: '지금 상담사 (A)',
  e0: '새 상담사, 규칙을 줄임 (E0)',
  e1: '새 상담사, 규칙을 줄이고 자료를 더함 (E1)',
}

const button = (on: boolean) =>
  `min-h-12 rounded-xl border px-1 text-base font-medium disabled:cursor-default disabled:opacity-50 ${
    on ? 'border-stone-900 bg-stone-900 text-white' : 'border-stone-300 bg-white hover:bg-stone-50'
  }`

export default function TalkCard({
  no,
  talk,
  onChoose,
}: {
  no: number
  talk: TalkView
  onChoose: (pick: Pick) => Promise<boolean>
}) {
  const [open, setOpen] = useState<Letter | null>(null)
  const [answers, setAnswers] = useState<Partial<Record<Letter, ReadAnswer>>>({})
  const [notRead, setNotRead] = useState(false)
  const top = useRef<HTMLDivElement>(null)
  const ready = LETTERS.filter((l) => talk.answers[l] === 'done').length
  /** 누른 그대로. 저장한 것은 talk.choice. */
  const [pick, setPick] = useState<Partial<Pick>>(talk.choice ?? {})
  const kept =
    talk.choice?.best === pick.best && talk.choice?.good.join() === pick.good?.join() && !!pick.good

  const show = async (letter: Letter) => {
    setOpen(letter)
    setNotRead(false)
    top.current?.scrollIntoView?.({ block: 'start' })
    if (answers[letter]) return
    try {
      const res = await fetch(`/api/admin/counselor-compare?talk=${talk.id}`, { cache: 'no-store' })
      const json = (await res.json()) as { data?: { answers?: typeof answers } }
      if (!res.ok || !json.data?.answers) throw new Error('failed')
      setAnswers(json.data.answers)
      setNotRead(false)
    } catch {
      setNotRead(true)
    }
  }

  const tabs = (where: string) => (
    <div role="group" aria-label={`질문 ${no}의 답 ${where}`} className="grid grid-cols-3 gap-2">
      {LETTERS.map((l) => {
        const state = talk.answers[l]
        return (
          <button
            key={l}
            type="button"
            disabled={state !== 'done'}
            aria-pressed={open === l}
            onClick={() => void show(l)}
            className={button(open === l)}
          >
            {state === 'done' ? `답 ${l}` : state === 'running' ? '받는 중' : `답 ${l} 아직`}
          </button>
        )
      })}
    </div>
  )

  const answer = open && answers[open]
  return (
    <section
      aria-labelledby={`talk-${talk.id}`}
      className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6"
    >
      <h2 id={`talk-${talk.id}`} className="text-lg font-semibold">
        질문 {no}
        {(kept || talk.versions) && talk.choice && (
          <span className="ml-2 text-sm font-normal text-stone-500">골랐어요</span>
        )}
      </h2>
      <p className="mt-1 text-sm leading-relaxed text-stone-600">
        {talk.who}. {talk.askedOn}에 물은 것으로 했어요.
      </p>
      {talk.before?.map((b) => (
        <details key={b.say} className="mt-3 rounded-xl bg-stone-50 px-4">
          <summary className="flex min-h-12 cursor-pointer items-center text-sm font-medium">
            앞에서 나눈 말 보기 (세 답 모두 같아요)
          </summary>
          <p className="whitespace-pre-wrap border-l-4 border-stone-300 pl-3">{b.say}</p>
          <div className="py-4">
            <AnswerText text={b.answer} locale="ko" />
          </div>
        </details>
      ))}
      <blockquote className="mt-3 whitespace-pre-wrap border-l-4 border-stone-900 pl-3 text-[17px] leading-relaxed">
        {talk.say}
      </blockquote>

      <div ref={top} className="mt-4 scroll-mt-32">
        {tabs('고르기')}
      </div>
      {notRead && (
        <p role="alert" className="mt-3 text-rose-700">
          답을 불러오지 못했어요. 한 번 더 눌러 주세요.
        </p>
      )}
      {open && !answer && !notRead && <p className="mt-4 text-stone-500">불러오는 중이에요.</p>}
      {answer && (
        <article aria-label={`답 ${open}`} className="mt-5">
          {talk.versions && open && (
            <p className="mb-3 text-sm font-medium text-stone-600">
              {VERSION_NAME[talk.versions[open]]}
            </p>
          )}
          {answer.text ? (
            <AnswerText text={answer.text} locale="ko" />
          ) : (
            <p>상담사가 답하지 않았어요.</p>
          )}
          {answer.next.length > 0 && (
            <div className="mt-5 text-sm leading-relaxed text-stone-600">
              <p>이어서 물어보라고 내놓은 말</p>
              <ul className="mt-1 list-disc pl-5">
                {answer.next.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            </div>
          )}
          <div className="mt-6 border-t border-stone-200 pt-4">{tabs('이어서 고르기')}</div>
        </article>
      )}
      {ready === LETTERS.length && (
        <Choose
          no={no}
          over={Boolean(talk.versions)}
          pick={(talk.versions && talk.choice) || pick}
          kept={kept}
          onPick={setPick}
          onChoose={onChoose}
        />
      )}
    </section>
  )
}

function Choose({
  no,
  over,
  pick,
  kept,
  onPick,
  onChoose,
}: {
  no: number
  /** 다 고른 뒤에는 바꿀 수 없다. */
  over: boolean
  pick: Partial<Pick>
  kept: boolean
  onPick: (pick: Partial<Pick>) => void
  onChoose: (pick: Pick) => Promise<boolean>
}) {
  const { best, good } = pick
  const [say, setSay] = useState('')
  const touched = (change: Partial<Pick>) => {
    onPick({ ...pick, ...change })
    setSay('')
  }
  const keep = async () => {
    if (!best || !good) return
    setSay('저장하는 중이에요.')
    setSay(
      (await onChoose({ best, good })) ? '저장했어요.' : '저장하지 못했어요. 다시 눌러 주세요.'
    )
  }
  const toggled = (l: Letter) =>
    good?.includes(l) ? good.filter((x) => x !== l) : [...(good ?? []), l].sort()

  return (
    <div className="mt-6 rounded-xl bg-stone-50 p-4">
      <fieldset disabled={over}>
        <legend className="font-medium">어느 답이 제일 좋았어요?</legend>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {([...LETTERS, 'same'] as const).map((l) => (
            <button
              key={l}
              type="button"
              aria-pressed={best === l}
              onClick={() => touched({ best: l })}
              className={`${button(best === l)} ${l === 'same' ? 'col-span-3' : ''}`}
            >
              {l === 'same' ? '셋이 비슷해요' : l}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset disabled={over} className="mt-4">
        <legend className="font-medium">돈이 아깝지 않은 답은요? 여러 개도 돼요.</legend>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {LETTERS.map((l) => (
            <button
              key={l}
              type="button"
              aria-pressed={Boolean(good?.includes(l))}
              onClick={() => touched({ good: toggled(l) })}
              className={button(Boolean(good?.includes(l)))}
            >
              {l}
            </button>
          ))}
          <button
            type="button"
            aria-pressed={good?.length === 0}
            onClick={() => touched({ good: [] })}
            className={`${button(good?.length === 0)} col-span-3`}
          >
            하나도 없어요
          </button>
        </div>
      </fieldset>
      {!over && (
        <button
          type="button"
          disabled={!best || !good}
          onClick={() => void keep()}
          className="mt-4 min-h-12 w-full rounded-xl bg-stone-900 px-6 font-medium text-white disabled:opacity-40 sm:w-auto"
        >
          질문 {no} 저장
        </button>
      )}
      <p role="status" className="mt-2 text-sm text-stone-600">
        {say || (!over && !kept && (best || good) ? '아직 저장하지 않았어요.' : '')}
      </p>
    </div>
  )
}

'use client'

import { useState } from 'react'
import { AnswerText } from '@/components/counselor/chat/AnswerText'
import type { Letter } from '@/lib/admin/counselorCompare/questions'
import type { ReadAnswer, TalkView } from '@/lib/admin/counselorCompare/view'

/** 질문마다 답이 하나다. */
const ONLY: Letter = '가'

const button = (on: boolean) =>
  `min-h-12 w-full rounded-xl border px-4 text-base font-medium disabled:cursor-default disabled:opacity-50 ${
    on ? 'border-stone-900 bg-stone-900 text-white' : 'border-stone-300 bg-white hover:bg-stone-50'
  }`

export default function TalkCard({
  no,
  talk,
  onChoose,
}: {
  no: number
  talk: TalkView
  onChoose: (good: Letter[]) => Promise<boolean>
}) {
  const [answer, setAnswer] = useState<ReadAnswer | null>(null)
  const [reading, setReading] = useState<'going' | 'failed' | null>(null)
  const state = talk.answers[ONLY]

  const show = async () => {
    setReading('going')
    try {
      const res = await fetch(`/api/admin/counselor-compare?talk=${talk.id}`, { cache: 'no-store' })
      const json = (await res.json()) as {
        data?: { answers?: Partial<Record<Letter, ReadAnswer>> }
      }
      const got = json.data?.answers?.[ONLY]
      if (!res.ok || !got) throw new Error('failed')
      setAnswer(got)
      setReading(null)
    } catch {
      setReading('failed')
    }
  }

  return (
    <section
      aria-labelledby={`talk-${talk.id}`}
      className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6"
    >
      <h2 id={`talk-${talk.id}`} className="text-lg font-semibold">
        질문 {no}
        {talk.choice && <span className="ml-2 text-sm font-normal text-stone-500">골랐어요</span>}
      </h2>
      <p className="mt-1 text-sm leading-relaxed text-stone-600">
        {talk.who}. {talk.askedOn}에 물은 것으로 했어요.
      </p>
      {talk.before?.map((b) => (
        <details key={b.say} className="mt-3 rounded-xl bg-stone-50 px-4">
          <summary className="flex min-h-12 cursor-pointer items-center text-sm font-medium">
            앞에서 나눈 말 보기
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

      {!answer && (
        <button
          type="button"
          disabled={state !== 'done' || reading === 'going'}
          onClick={() => void show()}
          className={`mt-4 ${button(false)}`}
        >
          {state === 'running'
            ? '받는 중'
            : state !== 'done'
              ? '답이 아직 없어요'
              : reading === 'going'
                ? '불러오는 중'
                : '답 읽기'}
        </button>
      )}
      {reading === 'failed' && (
        <p role="alert" className="mt-3 text-rose-700">
          답을 불러오지 못했어요. 한 번 더 눌러 주세요.
        </p>
      )}
      {answer && (
        <article aria-label={`질문 ${no}의 답`} className="mt-5">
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
          <Choose good={talk.choice?.good.includes(ONLY)} onChoose={onChoose} />
        </article>
      )}
    </section>
  )
}

/** 누르면 바로 저장한다. 다시 누르면 바뀐다. */
function Choose({
  good,
  onChoose,
}: {
  good?: boolean
  onChoose: (good: Letter[]) => Promise<boolean>
}) {
  const [say, setSay] = useState('')
  const keep = async (letters: Letter[]) => {
    setSay('저장하는 중이에요.')
    setSay((await onChoose(letters)) ? '저장했어요.' : '저장하지 못했어요. 다시 눌러 주세요.')
  }
  return (
    <div className="mt-6 rounded-xl bg-stone-50 p-4">
      <fieldset>
        <legend className="font-medium">돈이 아깝지 않은 답이에요?</legend>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <button
            type="button"
            aria-pressed={good === true}
            onClick={() => void keep([ONLY])}
            className={button(good === true)}
          >
            네
          </button>
          <button
            type="button"
            aria-pressed={good === false}
            onClick={() => void keep([])}
            className={button(good === false)}
          >
            아니요
          </button>
        </div>
      </fieldset>
      <p role="status" className="mt-2 text-sm text-stone-600">
        {say}
      </p>
    </div>
  )
}

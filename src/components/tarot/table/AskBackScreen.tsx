'use client'

// 섞기 전에 되묻는 질문 하나. 두 가지를 한꺼번에 물었으면 그 전에 "어느 것부터?"를 먼저 묻는다.

import { useRef, useState } from 'react'
import { OWN_LABEL, SKIP_LABEL } from '@/lib/tarot/table/askBack'
import { LIMITS, say, type AskAnswer, type Pair } from '@/lib/tarot/table/types'
import { Arrow } from './Arrow'
import styles from './AskBackScreen.module.css'
import { usePileBox } from './PileCanvas'
import { isBeside } from './places'
import type { ScreenProps } from './props'
import scene from './scene.module.css'

const WHICH: Pair = {
  en: 'There are two questions in there. Which one first?',
  ko: '질문이 두 개네요. 어느 것부터 볼까요?',
}
const YOU_ASKED: Pair = { en: 'You asked', ko: '적어 준 질문' }
const DONE: Pair = { en: 'That’s it', ko: '이대로' }

export function AskBackScreen({ state, send, lang, size, pile }: ScreenProps) {
  const room = useRef<HTMLDivElement>(null)
  usePileBox(room, (box) => pile.join(box, size ? isBeside(size) : false), size)

  const { split, askBack } = state
  if (state.step !== 'split' && !askBack) return null
  const which = state.step === 'split' ? split : null
  const answer = (told: AskAnswer) => send({ type: 'TELL', answer: told })
  return (
    <section className={scene.scene}>
      <div ref={room} className={scene.hero} aria-hidden="true" />
      <p className={`${styles.recap} ${scene.after}`}>
        <span className={styles.heard}>{say(YOU_ASKED, lang)}: </span>
        {state.question}
      </p>
      <h1 className={`${styles.title} ${scene.after}`} tabIndex={-1} data-focus>
        {say(which ? WHICH : askBack!.question, lang)}
      </h1>
      <div className={styles.options}>
        {which
          ? which.map((question, i) => (
              <Option
                key={question}
                words={question}
                onPick={() => send({ type: 'FIRST_ONE', index: i === 0 ? 0 : 1, uiLang: lang })}
              />
            ))
          : askBack!.options.map((option) => (
              <Option
                key={option.id}
                words={say(option.label, lang)}
                onPick={() => answer({ kind: 'option', askId: askBack!.id, optionId: option.id })}
              />
            ))}
      </div>
      {!which && (
        <>
          <OwnWords
            label={say(OWN_LABEL, lang)}
            done={say(DONE, lang)}
            onDone={(text) => answer({ kind: 'own', askId: askBack!.id, text })}
          />
          <button
            type="button"
            className={styles.skip}
            onClick={() => answer({ kind: 'skip', askId: askBack!.id })}
          >
            {say(SKIP_LABEL, lang)}
          </button>
        </>
      )}
    </section>
  )
}

function Option({ words, onPick }: { words: string; onPick: () => void }) {
  return (
    <button type="button" className={styles.option} onClick={onPick}>
      <span>{words}</span>
      <Arrow />
    </button>
  )
}

function OwnWords(props: { label: string; done: string; onDone: (text: string) => void }) {
  const [text, setText] = useState('')
  const written = text.trim().length > 1
  const done = () => {
    if (written) props.onDone(text)
  }
  return (
    <form
      className={styles.own}
      onSubmit={(e) => {
        e.preventDefault()
        done()
      }}
    >
      <textarea
        aria-label={props.label}
        placeholder={props.label}
        maxLength={LIMITS.ownAnswer}
        rows={1}
        enterKeyHint="go"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return
          e.preventDefault()
          done()
        }}
      />
      <button className={styles.send} disabled={!written}>
        {props.done}
      </button>
    </form>
  )
}

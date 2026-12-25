'use client'

// 간직하는 한 장. 리딩은 이미 내 리딩에 저장되어 있다. 여기서는 도장을 찍고, 다시 볼 날을 손님의 달력에
// 넣을 파일을 만들어 준다. 서버에 날짜를 남기지 않으므로 "이 페이지가 돌아온다"고 말하지 않는다.

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Button, ButtonLink } from '@/components/site/Button'
import { isInAppBrowser } from '@/lib/auth/detectInAppBrowser'
import { keptWords, offersPicture, shareCards } from '@/lib/tarot/table/answerPage'
import { KEEP_LINE_MAX, type Kept, type TableState } from '@/lib/tarot/table/machine'
import { isHeavy } from '@/lib/tarot/table/topic'
import {
  say,
  type DrawnCard,
  type Pair,
  type TableAnswer,
  type TableLang,
} from '@/lib/tarot/table/types'
import { dayFrom, daysAfter, dayWords, monthAfter, ymdOf } from './days'
import { buzz, play } from './feel'
import { InkFace } from './InkFace'
import { downloadIcs, lookBackIcs } from './keepCalendar'
import styles from './KeepScreen.module.css'
import longPage from './longPage.module.css'
import { PHONE, rowOrder } from './places'
import { SealPress } from './Press'
import type { ScreenProps } from './props'
import { Seal } from './Seal'
import { SharePicture } from './SharePicture'

const WHEN: Pair = { en: 'When do you want to look back at it?', ko: '언제 다시 볼까요?' }
const IN_TWO_WEEKS: Pair = { en: 'In two weeks', ko: '2주 뒤' }
const IN_A_MONTH: Pair = { en: 'In a month', ko: '한 달 뒤' }
const PICK_A_DAY: Pair = { en: 'Pick a day', ko: '날짜 고르기' }
const NO_NEED: Pair = { en: 'No need', ko: '괜찮아요' }
const PROOF: Pair = {
  en: 'What would tell you this was right?',
  ko: '무엇을 보면 이 말이 맞았다고 할까요?',
}
const PROOF_EXAMPLE: Pair = {
  en: 'Like: I stopped going over it at night.',
  ko: '예: 밤마다 그 생각을 하지 않게 됐다.',
}
const PROOF_GOES: Pair = {
  en: 'This goes in your calendar note and nowhere else.',
  ko: '이 말은 내 달력 메모에만 들어가요.',
}
const STAMP: Pair = { en: 'Stamp it and keep it', ko: '도장 찍고 간직하기' }

const KEPT: Pair = { en: 'Kept', ko: '간직함' }
const IN_READINGS: Pair = { en: 'Kept. It’s in your saved readings.', ko: '내 리딩에 간직했어요.' }
const SEE_READINGS: Pair = { en: 'See my saved readings', ko: '저장된 리딩 보기' }
const NOT_SAVED: Pair = {
  en: 'I couldn’t put it in your saved readings this time. Take a screenshot to hold on to it.',
  ko: '이번에는 내 리딩에 저장하지 못했어요. 화면을 캡처해 두세요.',
}
const putInCalendar = (day: string): Pair => ({
  en: `Put ${day} in my calendar`,
  ko: `내 달력에 ${day} 넣기`,
})
const OPEN_FILE: Pair = {
  en: 'Open the file and your calendar will add the day.',
  ko: '받은 파일을 열면 달력에 그날이 들어가요.',
}
/** 다른 앱 안의 브라우저는 파일을 말없이 막기도 한다. */
const maybeBlocked = (day: string): Pair => ({
  en: `Open the file to add the day. If nothing opened, this app blocks files. Write down ${day} instead.`,
  ko: `받은 파일을 열면 그날이 들어가요. 아무것도 열리지 않으면 이 앱이 파일을 막은 거예요. ${day}을 따로 적어 두세요.`,
})
const YOU_TOLD_ME: Pair = { en: 'You told me:', ko: '내가 한 말:' }
const SHARE: Pair = { en: 'Make a picture to share', ko: '공유할 그림 만들기' }
const ASK_ELSE: Pair = { en: 'Ask something else', ko: '다른 질문 하기' }

type When = 'weeks' | 'month' | 'day' | 'none'

interface StampFormProps {
  readonly now: Date
  readonly lang: TableLang
  /** 떠난 사람이나 많이 아픈 사람 이야기. 날을 권하지 않고, 맞았는지도 묻지 않는다. */
  readonly heavy: boolean
  readonly onStamp: (kept: Kept) => void
}

function StampForm({ now, lang, heavy, onStamp }: StampFormProps) {
  const [when, setWhen] = useState<When>(heavy ? 'none' : 'weeks')
  const [picked, setPicked] = useState(() => ymdOf(daysAfter(now, 21)))
  const [line, setLine] = useState('')
  const days: Record<When, Date | null> = {
    weeks: daysAfter(now, 14),
    month: monthAfter(now),
    day: dayFrom(picked),
    none: null,
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const on = days[when]
    onStamp({ on: on && ymdOf(on), line: on ? line : '' })
  }
  const option = (value: When, words: Pair, day: Date | null) => (
    <label className={styles.option}>
      <input
        type="radio"
        name="when"
        value={value}
        checked={when === value}
        onChange={() => setWhen(value)}
      />
      {say(words, lang)}
      {day && <i>{dayWords(day, lang)}</i>}
    </label>
  )
  return (
    <form onSubmit={submit}>
      <fieldset className={styles.when}>
        <legend>{say(WHEN, lang)}</legend>
        {option('weeks', IN_TWO_WEEKS, days.weeks)}
        {option('month', IN_A_MONTH, days.month)}
        <div className={styles.pick}>
          {option('day', PICK_A_DAY, null)}
          <input
            type="date"
            aria-label={say(PICK_A_DAY, lang)}
            min={ymdOf(daysAfter(now, 1))}
            max={ymdOf(daysAfter(now, 365))}
            required={when === 'day'}
            value={picked}
            // 글쇠로 지나가기만 해도 골라지면 안 되므로 초점(onFocus)으로는 고르지 않는다.
            onClick={() => setWhen('day')}
            onChange={(e) => {
              setPicked(e.target.value)
              setWhen('day')
            }}
          />
        </div>
        {option('none', NO_NEED, null)}
      </fieldset>
      {when !== 'none' && !heavy && (
        <label className={styles.proof}>
          {say(PROOF, lang)}
          <textarea
            rows={2}
            maxLength={KEEP_LINE_MAX}
            value={line}
            placeholder={say(PROOF_EXAMPLE, lang)}
            onChange={(e) => setLine(e.target.value)}
          />
          <small>{say(PROOF_GOES, lang)}</small>
        </label>
      )}
      <div className={styles.stamp}>
        <SealPress type="submit">{say(STAMP, lang)}</SealPress>
      </div>
    </form>
  )
}

interface StampedProps {
  readonly state: TableState
  readonly kept: Kept
  readonly lang: TableLang
  /** 방금 찍었다 → 이 글로 초점을 옮겨 읽어 준다. */
  readonly fresh: boolean
}

function Stamped({ state, kept, lang, fresh }: StampedProps) {
  const words = useRef<HTMLDivElement>(null)
  const [given, setGiven] = useState(false)
  useEffect(() => {
    if (fresh) words.current?.focus({ preventScroll: true })
  }, [fresh])
  const on = kept.on === null ? null : dayFrom(kept.on)
  const day = on && dayWords(on, lang)
  const give = () => {
    if (!on) return
    downloadIcs(lookBackIcs({ on, line: kept.line, lang, id: state.turnId ?? ymdOf(on) }))
    setGiven(true)
  }
  return (
    <div ref={words} className={styles.kept} tabIndex={-1}>
      {kept.line && (
        <div className={styles.said}>
          <b>{say(PROOF, lang)}</b>
          <p className={styles.mine}>{kept.line}</p>
        </div>
      )}
      {state.saved !== null && <p>{say(state.saved ? IN_READINGS : NOT_SAVED, lang)}</p>}
      {day && (
        <Button kind="second" wide onClick={give}>
          {say(putInCalendar(day), lang)}
        </Button>
      )}
      <p className={styles.note} role="status">
        {given && day ? say(isInAppBrowser() ? maybeBlocked(day) : OPEN_FILE, lang) : ''}
      </p>
      {state.saved && (
        <ButtonLink href="/tarot/history" kind="quiet">
          {say(SEE_READINGS, lang)}
        </ButtonLink>
      )}
    </div>
  )
}

/** 도장이 종이에 닿는 때(KeepScreen.module.css 의 hit). */
const STAMP_LANDS_MS = 650

interface PageProps extends ScreenProps {
  readonly answer: TableAnswer
  readonly drawn: readonly DrawnCard[]
}

function Page({ state, send, lang, size, calm, answer, drawn }: PageProps) {
  const { kept, readerLang, count } = state
  const [now] = useState(() => new Date())
  // 이미 찍힌 페이지로 돌아온 것이면 도장이 다시 내려오지 않는다.
  const [before] = useState(kept !== null)
  // 저장이 안 됐으면 "간직함" 도장도 찍지 않는다.
  const sealed = kept !== null && state.saved !== false
  const stamped = sealed && !before
  useEffect(() => {
    if (!stamped) return
    const timer = window.setTimeout(
      () => {
        play('stamp')
        buzz(26)
      },
      calm ? 0 : STAMP_LANDS_MS
    )
    return () => window.clearTimeout(timer)
  }, [stamped, calm])
  const [sharing, setSharing] = useState(false)
  const order = rowOrder(state.seats, size ?? PHONE)
  const inside = Math.min(460, (size ?? PHONE).width - 40) - 40
  const small =
    count === 1
      ? Math.min(120, inside * 0.34)
      : count <= 3
        ? Math.min(104, inside * 0.27)
        : Math.min(74, inside * 0.21)
  const heavy = isHeavy(state.question)
  const { headline, body } = keptWords(answer, heavy)

  const stamp = (page: Kept) => {
    send({ type: 'STAMP', ...page })
    window.scrollTo?.({ top: 0, behavior: calm ? 'auto' : 'smooth' })
  }
  return (
    <section className={longPage.long}>
      <div className={styles.sheet} data-hit={stamped || undefined}>
        <p className={styles.date}>
          <span>{dayWords(now, lang)}</span>{' '}
          {/* "September 23 Wednesday" 는 320px 전화에 한 줄로 안 들어간다. */}
          <i>{dayWords(now, lang, { weekday: inside < 276 ? 'short' : 'long' })}</i>
        </p>
        <div className={styles.place}>
          {sealed && (
            <div className={styles.seal}>
              <Seal
                top={say(KEPT, lang)}
                bottom={
                  lang === 'ko'
                    ? `${now.getMonth() + 1}. ${now.getDate()}.`
                    : dayWords(now, lang, { month: 'short', day: 'numeric' })
                }
              />
            </div>
          )}
        </div>
        <p className={styles.question} lang={readerLang}>
          {state.question}
        </p>
        <div className={styles.cards} data-many={count > 3 || undefined}>
          {order
            .map((i) => drawn[i])
            .map(({ card, isReversed }) => (
              <div key={card.id} style={{ width: small }}>
                <InkFace card={card} isReversed={isReversed} width={small} lang={lang} />
              </div>
            ))}
        </div>
        <h1
          className={styles.headline}
          lang={readerLang}
          tabIndex={-1}
          data-focus=""
          data-long={headline.length > 90 || undefined}
        >
          {headline}
        </h1>
        <div className={styles.advice} lang={readerLang}>
          {body.map((paragraph, i) => (
            <p key={i}>{paragraph}</p>
          ))}
        </div>
        {state.replies
          .filter((r) => r.status === 'done')
          .map((r, i) => (
            <div key={i} className={styles.said}>
              <b>
                {say(YOU_TOLD_ME, lang)} <span lang={readerLang}>{r.said}</span>
              </b>
              <p lang={readerLang}>{r.answer}</p>
            </div>
          ))}
        {kept ? (
          <Stamped state={state} kept={kept} lang={lang} fresh={!before} />
        ) : (
          <StampForm now={now} lang={lang} heavy={heavy} onStamp={stamp} />
        )}
      </div>
      {kept && (
        <div className={styles.after}>
          {offersPicture(state) && (
            <Button wide onClick={() => setSharing(true)}>
              {say(SHARE, lang)}
            </Button>
          )}
          <Button kind="quiet" onClick={() => send({ type: 'START_OVER' })}>
            {say(ASK_ELSE, lang)}
          </Button>
        </div>
      )}
      {sharing && (
        <SharePicture
          {...shareCards(state, order)}
          question={state.question}
          lang={lang}
          onClose={() => setSharing(false)}
        />
      )}
    </section>
  )
}

export function KeepScreen(props: ScreenProps) {
  const { answer } = props.state.reading
  const { drawn } = props.state
  return answer && drawn ? <Page {...props} answer={answer} drawn={drawn} /> : null
}

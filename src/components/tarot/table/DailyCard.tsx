'use client'

// 오늘의 무료 카드(TAROT_TABLE). 테이블과 같은 카드 · 같은 뒤집기에, 크레딧도 로그인도 없다. 카드와 글은
// 예전 주소에서 그대로 온다(useDaily). 오늘 이미 뒤집어 본 카드면 앞면이 보이는 채로 시작한다.

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Button, ButtonLink, IconLink } from '@/components/site/Button'
import { preloadSiteFonts, siteFonts } from '@/components/site/fonts'
import { BackMark } from '@/components/site/icons'
import { NextCardLink, useNextCard, type NextCardState } from '@/components/site/NextCard'
import { MAIN_ID } from '@/components/site/RootParts'
import ground from '@/components/site/site.module.css'
import { pickKeyMessage } from '@/components/tarot/shareCardData'
import { useI18n } from '@/i18n/I18nProvider'
import { enabledLocale } from '@/i18n/localeSwitch'
import { findCardImageBySavedName } from '@/lib/tarot/cardNameIndex'
import { bumpStreakForToday } from '@/lib/tarot/dailyStreak'
import { paragraphsOf } from '@/lib/tarot/table/looks'
import { initialTable } from '@/lib/tarot/table/machine'
import { say, type FaceCard, type Pair, type Seat, type TableLang } from '@/lib/tarot/table/types'
import styles from './DailyCard.module.css'
import { dayWords } from './days'
import { play, useCalm } from './feel'
import { inkItalic } from './fonts'
import { cardNameOf } from './InkFace'
import { aroundCard, isBeside, placeOf, type Place, type TableSize } from './places'
import read from './ReadScreen.module.css'
import { SharePicture } from './SharePicture'
import { Stage, type StageState } from './Stage'
import { Bar } from './TableBar'
import { ASK_A_QUESTION, TableMenu } from './TableMenu'
import table from './TarotTable.module.css'
import { rememberOpened, useDaily, type Daily } from './useDaily'
import { useOpening } from './useOpening'
import { useTableSize } from './useTableSize'
import { Waiting } from './Waiting'
import { TRY_AGAIN } from './words'
import { useKeepFocus, WordsBox } from './WordsBox'

const BACK: Pair = { en: 'Back to the tarot table', ko: '타로로 돌아가기' }
/** 두 줄이 되면 마지막 말만 아래로 내려간다. */
const FREE: Pair = {
  en: 'One\u00a0a\u00a0day, free',
  ko: '하루\u00a0한\u00a0장 무료',
}
const TODAY: Pair = { en: 'Your card for today.', ko: '오늘 내 카드예요.' }
const TURN_FOR_ME: Pair = { en: 'Turn it for me', ko: '대신 뒤집어 주세요' }
const NO_COST: Pair = { en: 'free', ko: '무료' }
const COULDNT: Pair = {
  en: 'I couldn’t get today’s card. It’s free, so try again whenever you like.',
  ko: '오늘의 카드를 가져오지 못했어요. 무료니까 언제든 다시 해 보세요.',
}
const ASK: Pair = { en: 'Ask a question', ko: '질문하기' }
const SHARE: Pair = { en: 'Share it', ko: '공유하기' }
const TOMORROW: Pair = { en: 'There’s a new one tomorrow.', ko: '내일은 새 카드가 있어요.' }
const inARow = (days: number): Pair => ({
  en: `${days} days in a row. ${TOMORROW.en}`,
  ko: `${days}일째 이어서 보고 있어요. ${TOMORROW.ko}`,
})

const SEAT: Seat = { id: 'today', name: TODAY, pick: TODAY }
const NO_ORIGINS: ReadonlyMap<number, Place> = new Map()
/** 카드를 본 다음의 한 걸음이 갈 수 있는 곳. 2027 을 팔지 않는 동안에는 서버가 그 카드를 주지 않는다. */
const NEXT_TO = { cards: '/tarot', year: '/2027' }

interface TodayProps {
  readonly daily: Daily
  readonly again: () => void
  readonly lang: TableLang
  readonly size: TableSize
  readonly calm: boolean
  readonly next: NextCardState
}

function Today({ daily, again, lang, size, calm, next }: TodayProps) {
  const { card: nextCard, watch: watchNext, press: pressNext } = next
  const watchButton = useCallback(
    (step: HTMLElement | null) => watchNext(step && (step.firstElementChild as HTMLElement)),
    [watchNext]
  )
  const reading = daily.status === 'here' ? daily.reading : null
  const seen = daily.status === 'here' && daily.seen
  // 카드가 오기 전에 뒤집었으면, 오는 대로 넘어간다.
  const [asked, setAsked] = useState(seen)
  const open = asked && reading !== null
  const drawn = useMemo<FaceCard | null>(
    () =>
      reading && {
        card: findCardImageBySavedName(reading.card, 0),
        isReversed: reading.card.isReversed,
      },
    [reading]
  )
  const state: StageState = {
    ...initialTable,
    step: open ? 'read' : 'turn',
    count: 1,
    seats: [SEAT],
    picks: [0],
    drawn: drawn && [drawn],
    turned: open ? 1 : 0,
  }
  useEffect(() => {
    if (open && !seen) play('flip')
  }, [open, seen])
  const opening = useOpening(state, calm)
  const reads = open && !opening.opening

  const [days, setDays] = useState(0)
  const date = reading?.date
  useEffect(() => {
    if (!open || !date) return
    rememberOpened(date)
    setDays(bumpStreakForToday(date))
  }, [open, date])

  const [sharing, setSharing] = useState(false)
  const [today] = useState(() => new Date())
  const title = useRef<HTMLHeadingElement>(null)
  // 막 들어온 페이지에서는 초점을 옮기지 않는다. 단추를 누른 다음부터다.
  useKeepFocus(title, asked && !seen ? `${daily.status} ${open} ${reads}` : '')
  const parts = useMemo(
    () => paragraphsOf(reading?.message ?? '').map((text) => ({ pieces: [{ text }] })),
    [reading]
  )

  const place = placeOf(0, 'open', state.seats, size, { at: 0, reading: reads })
  const around = aroundCard(place, size, reads)
  let line = ''
  if (opening.opening === 'look' && drawn) line = cardNameOf(drawn.card, drawn.isReversed, lang)
  else if (!opening.opening) line = say(daily.status === 'failed' ? COULDNT : TODAY, lang)
  return (
    <>
      <Stage
        state={state}
        lang={lang}
        size={size}
        calm={calm}
        origins={NO_ORIGINS}
        spot={null}
        turnNext={() => setAsked(true)}
        {...opening}
      />
      <section
        className={read.read}
        data-beside={isBeside(size) || undefined}
        style={{ '--under': `${around.words}px` } as CSSProperties}
      >
        <h1
          ref={title}
          tabIndex={-1}
          data-focus=""
          className={read.seat}
          style={{ top: around.title, left: place.x }}
        >
          {dayWords(today, lang, { weekday: 'long', month: 'long', day: 'numeric' })}
        </h1>
        {reads && reading ? (
          <WordsBox
            title={reading.hook}
            parts={parts}
            fresh={!seen}
            lang={lang}
            readerLang={lang}
            calm={calm}
            after={
              <>
                <p className={styles.fine}>{say(days > 1 ? inARow(days) : TOMORROW, lang)}</p>
                {nextCard && (
                  <div className={styles.next} data-next-card={nextCard.id}>
                    <h3>{nextCard.title}</h3>
                    <p>{nextCard.text}</p>
                    <p className={styles.cost}>{nextCard.note}</p>
                  </div>
                )}
              </>
            }
          >
            <Button kind="second" wide onClick={() => setSharing(true)}>
              {say(SHARE, lang)}
            </Button>
            {/* 다음 걸음의 단추. 말은 글 끝에 있고, 센 것도 이 단추다. */}
            <div
              key={nextCard?.id}
              ref={watchButton}
              className={styles.step}
              data-long={nextCard ? '' : undefined}
            >
              {nextCard ? (
                <NextCardLink card={nextCard} press={pressNext} />
              ) : (
                <ButtonLink href="/tarot" wide onClick={pressNext}>
                  {say(ASK, lang)}
                </ButtonLink>
              )}
            </div>
          </WordsBox>
        ) : (
          <div className={read.turn}>
            {asked && !open && daily.status !== 'failed' ? (
              <Waiting lang={lang} />
            ) : (
              <p className={read.line} role="status">
                {line}
              </p>
            )}
            {daily.status === 'failed' ? (
              <Button wide onClick={again}>
                {say(TRY_AGAIN, lang)}
              </Button>
            ) : (
              !asked && (
                <Button wide onClick={() => setAsked(true)}>
                  <span>
                    {say(TURN_FOR_ME, lang)} <small>{say(NO_COST, lang)}</small>
                  </span>
                </Button>
              )
            )}
          </div>
        )}
      </section>
      {sharing && reading && drawn && (
        <SharePicture
          cards={[{ ...drawn, lines: [reading.hook, pickKeyMessage(reading.message)] }]}
          lang={lang}
          onClose={() => setSharing(false)}
        />
      )}
    </>
  )
}

export default function DailyCard() {
  preloadSiteFonts()
  const { locale } = useI18n()
  const lang = enabledLocale(locale)
  const calm = useCalm()
  const { daily, again } = useDaily()
  // 카드를 뒤집기 전에 물어 둔다. 단추가 보인 다음에는 바뀌지 않는다.
  const next = useNextCard('daily', lang, NEXT_TO)

  const room = useRef<HTMLDivElement>(null)
  const size = useTableSize(room)
  return (
    <div
      className={`${siteFonts} ${ground.ground} ${table.table} ${inkItalic}`}
      data-paper=""
      data-step="daily"
      data-calm={calm || undefined}
      lang={lang}
    >
      <div ref={room} className={table.room}>
        <i aria-hidden="true" />
      </div>
      <Bar
        lang={lang}
        before={
          <IconLink href="/tarot" label={say(BACK, lang)}>
            <BackMark />
          </IconLink>
        }
        note={say(FREE, lang)}
        menuTop={(close) => (
          <TableMenu lang={lang} calm={calm} close={close} other={ASK_A_QUESTION} />
        )}
      />
      <main id={MAIN_ID} className={table.screen}>
        {/* 이미 본 카드인지 알기 전에는 뒷면을 내밀지 않는다. */}
        {size && daily.status !== 'asking' && (
          <Today daily={daily} again={again} lang={lang} size={size} calm={calm} next={next} />
        )}
      </main>
    </div>
  )
}

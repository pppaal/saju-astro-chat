'use client'

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { useSession } from 'next-auth/react'
import { Button, IconButton } from '@/components/site/Button'
import { Dialog } from '@/components/site/Dialog'
import { CloseMark, PlusMark } from '@/components/site/icons'
import type { SiteLocale } from '@/components/site/links'
import { useBottomCardsStepAside } from '@/hooks/useBottomCardsStepAside'
import { preloadHelpCheck } from '@/hooks/useHelpFirst'
import { signupQuestions } from '@/lib/config/signupBonus'
import { ChatButton } from './ChatButton'
import { SourceSheet, sourceOf, sourceWords, type ChatSources } from './SourceSheet'
import { CHAT_WORDS, QUESTION_COST, type ChatKind } from './words'
import styles from './chat.module.css'

export interface ComposerProps {
  kind: ChatKind
  locale: SiteLocale
  value: string
  onChange: (value: string) => void
  onSend: () => void
  /** From sending until the answer is complete. Writing the next question is fine, sending it is not. */
  busy: boolean
  sources: ChatSources
  onSources: (sources: ChatSources) => void
  /** Somebody's birth time is known, so both sources together are read with the Zi Wei chart. */
  timeKnown?: boolean
  /** One file that goes with the question. */
  file: {
    name: string
    reading: boolean
    onPick: (event: ChangeEvent<HTMLInputElement>) => void
    onTakeOff: () => void
  }
  onTarot: () => void
  onChart: () => void
  onFlow?: () => void
  /** Two people are missing: the cards and the chart have nothing to work with. */
  noPeople?: boolean
  /** The two charts are still on their way. */
  chartWaiting?: boolean
  /** One short sentence: what went wrong, or what to do first. */
  notice?: string | null
  /** The last question got no answer because the connection was lost. */
  offline?: boolean
  /** The chat is still getting ready: the box has its place, but nothing in it can be used yet. */
  waiting?: boolean
  /** Stands above the box: the offer after the last free question. */
  above?: ReactNode
  /** The box takes the keyboard when this changes, where there is a real one. */
  focusKey?: string | number
}

const FILES = '.txt,.md,.csv,.pdf'

/** The box to write in, with what a question costs right below it. */
export function Composer({
  kind,
  locale,
  value,
  onChange,
  onSend,
  busy,
  sources,
  onSources,
  timeKnown = false,
  file,
  onTarot,
  onChart,
  onFlow,
  noPeople = false,
  chartWaiting = false,
  notice,
  offline = false,
  waiting = false,
  above,
  focusKey,
}: ComposerProps) {
  const w = CHAT_WORDS[locale]
  const place = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLTextAreaElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState<'tools' | 'sources' | null>(null)
  const guest = useSession().status === 'unauthenticated'
  const close = () => setOpen(null)
  const source = sourceOf(sources)
  const [sourceName] = sourceWords(source, locale, timeKnown)
  const problem = offline && !busy ? w.offline : notice
  useBottomCardsStepAside(place)

  // As high as its words, up to two fifths of what the keyboard leaves of the screen; then it scrolls.
  useLayoutEffect(() => {
    const field = box.current
    if (!field) return
    field.style.height = 'auto'
    const most = Math.round((window.visualViewport?.height ?? window.innerHeight) * 0.4)
    field.style.height = `${Math.min(field.scrollHeight, most)}px`
    field.style.overflowY = field.scrollHeight > most ? 'auto' : 'hidden'
  }, [value])

  // The list of the help check comes while the visitor writes, so sending does not wait for it.
  useEffect(() => {
    if (value.trim()) void preloadHelpCheck()
  }, [value])

  // On a phone this would open the keyboard over the page.
  useEffect(() => {
    if (focusKey !== undefined && !waiting && !isTouch()) box.current?.focus()
  }, [focusKey, waiting])

  const send = () => {
    if (busy || !value.trim()) return
    // The answer needs the room: puts the keyboard of a phone away, and the box back to one line.
    if (isTouch() && document.activeElement instanceof HTMLElement) document.activeElement.blur()
    onSend()
  }

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter also ends a Korean or Japanese syllable. That is not "send" yet.
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
    event.preventDefault()
    send()
  }

  const tool = (use: () => void) => () => {
    close()
    use()
  }

  const pickFile = () => {
    close()
    picker.current?.click()
  }

  return (
    <div ref={place} className={styles.composer} inert={waiting}>
      <div className={styles.above}>{above}</div>
      {problem && (
        <p role="alert" className={styles.notice}>
          {problem}
        </p>
      )}
      <div className={styles.box} data-filled={value || file.name ? '' : undefined}>
        {(file.name || file.reading) && (
          <div className={styles.file}>
            <span aria-hidden={file.reading}>{file.reading ? w.readingFile : file.name}</span>
            {!file.reading && (
              <IconButton label={w.takeOff(file.name)} onClick={file.onTakeOff}>
                <CloseMark />
              </IconButton>
            )}
          </div>
        )}
        <textarea
          ref={box}
          rows={1}
          maxLength={8000}
          enterKeyHint="send"
          value={value}
          placeholder={w.box}
          aria-label={w.box}
          aria-describedby="chat-cost"
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={onKeyDown}
        />
        <div className={styles.toolsPlace}>
          <IconButton
            label={w.tools}
            aria-haspopup="dialog"
            aria-expanded={open === 'tools'}
            onClick={() => setOpen('tools')}
          >
            <PlusMark />
          </IconButton>
        </div>
        <div className={styles.sourcePlace}>
          <ChatButton
            look="line"
            aria-haspopup="dialog"
            aria-expanded={open === 'sources'}
            disabled={busy}
            onClick={() => setOpen('sources')}
          >
            <span className={styles.unseen}>{w.source}: </span>
            {sourceName}
          </ChatButton>
        </div>
        <div className={styles.sendPlace}>
          <Button
            compact
            busy={busy}
            busyLabel={w.writing}
            disabled={!busy && !value.trim()}
            onClick={send}
          >
            {w.send}
          </Button>
        </div>
      </div>
      <p id="chat-cost" className={styles.cost}>
        {w.cost(QUESTION_COST[kind])}
        {guest && ` ${w.newAccounts(signupQuestions(QUESTION_COST[kind]))}`}
        {source !== 'both' && <span className={styles.costSource}> {sourceName}.</span>}
      </p>
      <p role="status" className={styles.unseen}>
        {file.reading ? w.readingFile : file.name && w.attached(file.name)}
      </p>
      <input
        ref={picker}
        type="file"
        hidden
        accept={FILES}
        aria-label={w.file}
        onChange={file.onPick}
      />

      {open === 'tools' && (
        <Dialog
          title={w.tools}
          onClose={close}
          actions={
            <Button kind="second" onClick={close}>
              {w.close}
            </Button>
          }
        >
          <ul className={styles.rows}>
            <li>
              <ChatButton look="row" note={w.fileNote} onClick={pickFile}>
                {w.file}
              </ChatButton>
            </li>
            <li>
              <ChatButton
                look="row"
                note={noPeople ? w.needPeople : w.tarotNote}
                disabled={noPeople || busy}
                onClick={tool(onTarot)}
              >
                {w.tarot}
              </ChatButton>
            </li>
            <li>
              <ChatButton
                look="row"
                note={noPeople ? w.needPeople : chartWaiting ? w.chartWaiting : w.chartNote[kind]}
                disabled={noPeople || chartWaiting}
                onClick={tool(onChart)}
              >
                {w.chart[kind]}
              </ChatButton>
            </li>
            {onFlow && (
              <li>
                <ChatButton look="row" note={w.flowNote} onClick={tool(onFlow)}>
                  {w.flow}
                </ChatButton>
              </li>
            )}
          </ul>
        </Dialog>
      )}
      {open === 'sources' && (
        <SourceSheet
          locale={locale}
          timeKnown={timeKnown}
          sources={sources}
          onSources={onSources}
          onClose={close}
        />
      )}
    </div>
  )
}

const isTouch = () => window.matchMedia?.('(pointer: coarse)').matches ?? false

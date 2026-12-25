'use client'

// /tarot: 질문을 적고(또는 예시를 누르고) 카드를 뽑으러 간다. 카드 뽑기와 풀이는
// /tarot/[categoryName]/[spreadId] 가 맡고, 이 화면은 질문 · 장수 · 카드 뒷면만 정한다.

import { useState, useEffect, useRef, type KeyboardEvent } from 'react'
import { useRouter } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { useI18n } from '@/i18n/I18nProvider'
import { apiFetch } from '@/lib/api'
import { savePendingChat, loadPendingChat, clearPendingChat } from '@/lib/chat/pendingChat'
import { DECK_STYLES, DECK_STYLE_INFO, type DeckStyle } from '@/lib/tarot/tarot.types'
import { tarotThemes, tarotCreditCostFor } from '@/lib/tarot/tarot-spreads-data'
import type { Spread } from '@/lib/tarot/tarot.types'
import { ChatButton } from '@/components/counselor/chat/ChatButton'
import { CrisisWindow } from '@/components/counselor/chat/CrisisWindow'
import { Button } from '@/components/site/Button'
import { TextBoxField } from '@/components/site/Field'
import { Section } from '@/components/site/Section'
import { SitePage } from '@/components/site/SitePage'
import { TextLink } from '@/components/site/TextLink'
import { preloadHelpCheck, useHelpFirst } from '@/hooks/useHelpFirst'
import { ChoiceWindow } from './ChoiceWindow'
import { EXAMPLE_QUESTIONS, START_WORDS } from './startWords'
import styles from './TarotChatScreen.module.css'

// 카테고리(테마) 안의 모든 spread 를 flat 하게 펼침 — 창 하나에서 고른다.
const ALL_SPREADS: Array<{ spread: Spread; categoryId: string }> = tarotThemes.flatMap((theme) =>
  theme.spreads.map((spread) => ({ spread, categoryId: theme.id }))
)

const DEFAULT_DECK: DeckStyle = DECK_STYLES[0]
const DEFAULT_SPREAD =
  ALL_SPREADS.find((s) => s.spread.id === 'past-present-future') ?? ALL_SPREADS[0]

export default function TarotChatScreen() {
  const router = useRouter()
  const { status: authStatus } = useSession()
  const { locale } = useI18n()
  const isKo = locale === 'ko'
  const words = START_WORDS[locale]
  // 로그인 후 복귀 시 직전에 물어본 리딩을 자동으로 이어가기 위한 1회 가드.
  const tarotResumeDoneRef = useRef(false)

  const [question, setQuestion] = useState('')
  const [selectedDeck, setSelectedDeck] = useState<DeckStyle>(DEFAULT_DECK)
  const [selectedSpread, setSelectedSpread] = useState(DEFAULT_SPREAD)
  const [choosing, setChoosing] = useState<'count' | 'backs' | null>(null)
  const [isChecking, setIsChecking] = useState(false)
  const help = useHelpFirst(locale)
  const { focusToken } = help
  const boxRef = useRef<HTMLTextAreaElement>(null)

  // On a slow phone somebody can write before this page has woken up. Those words are in the box but not
  // in our state yet; without this line the next drawing of the page would wipe them.
  useEffect(() => {
    const early = boxRef.current?.value
    if (early) setQuestion(early)
  }, [])

  // 도움 창이 닫히면 질문 칸이 다시 초점을 받는다.
  useEffect(() => {
    if (focusToken !== undefined) boxRef.current?.focus()
  }, [focusToken])

  // 카드 이미지는 여기서 미리 받지 않는다(FX-06). 예전엔 마운트 즉시 덱 뒷면 8장 원본 +
  // idle 때 78장 앞면 전부를 받아, 카드 한 장 안 뽑은 첫 방문이 ~73MB(애니메이션 webp)를
  // 내려받았다. 뒷면은 고르는 창을 열 때 next/image 가 필요한 크기로 받고, 앞면은 리딩 화면에서
  // 뽑힌 카드만 받는다(useTarotGame 의 preloadDrawnCardImages).

  // 실제 리딩 시작 로직 — 질문을 *명시 인자* 로 받는다. 보내기 버튼과 예시 질문이 같은 경로를 탄다.
  const startReading = async (rawQuestion: string) => {
    const q0 = rawQuestion.trim()
    if (!q0 || isChecking) return
    setIsChecking(true)
    // 도움 전화가 먼저 — 위기 질문이면 카드도 로그인 창도 없고, 글을 주소에 싣지도 않는다.
    if (await help.ask(q0)) {
      setIsChecking(false)
      return
    }
    const readingPath = `/tarot/${selectedSpread.categoryId}/${selectedSpread.spread.id}?question=${encodeURIComponent(q0)}&deck=${selectedDeck}`

    // 비로그인 손님은 prefetch(로그인 사용자의 크레딧 사전 확인)를 건너뛰고 바로 리딩 화면으로 보낸다.
    // 예전엔 prefetch 401 → 전역 로그인 모달이 카드 한 장 고르기도 전에 떴다. 리딩 화면은 손님도 카드를
    // 고르게 하고, 다 고른 뒤에야 '고른 카드는 저장해 뒀어요' 가입 안내를 띄운다 — 로그인 왕복에도
    // ?picks= 로 같은 카드로 돌아온다(useTarotGame · pendingPicks). 그래서 여기선 질문을 저장하지 않는다
    // (저장하면 나중에 /tarot 에 로그인한 채 들를 때 같은 리딩이 저절로 다시 시작된다).
    // 세션 확인 중('loading')은 로그인 사용자처럼 prefetch 를 탄다 — 401 이면 아래 경로가 그대로 처리.
    if (authStatus === 'unauthenticated') {
      router.push(readingPath)
      return
    }

    try {
      const res = await apiFetch('/api/tarot/prefetch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          categoryId: selectedSpread.categoryId,
          spreadId: selectedSpread.spread.id,
        }),
      })
      if (!res.ok) {
        // 401 = 비로그인 → apiFetch 가 전역 로그인 모달을 띄운다. 이때 질문/덱/
        // 스프레드를 저장해 두면, 로그인(풀 리로드) 후 아래 restore effect 가
        // 같은 리딩을 autostart 로 자동 이어간다. 안 그러면 question 은 state 라
        // 리로드 때 날아가 사용자가 처음부터 다시 골라야 한다.
        if (res.status === 401) {
          savePendingChat('tarot', {
            question: q0,
            deck: selectedDeck,
            categoryId: selectedSpread.categoryId,
            spreadId: selectedSpread.spread.id,
          })
        }
        setIsChecking(false)
        return
      }
    } catch {
      // prefetch 실패는 차단 사유 아님 — reading 단계에서 재게이팅.
    }

    router.push(readingPath)
    // isChecking 은 라우트 전환 후 페이지 언마운트되며 자연 해제.
  }

  // 로그인 후 복귀 — 401 로 막히기 직전 저장해둔 질문/덱/스프레드가 있으면,
  // 인증이 확인되는 즉시 리딩 페이지로 자동 이동(autostart=1)해 "물어본 게
  // 바로 이어지게" 한다. 1회만 실행하고 draft 는 즉시 정리.
  useEffect(() => {
    if (tarotResumeDoneRef.current) return
    if (authStatus !== 'authenticated') return
    const draft = loadPendingChat<{
      question: string
      deck: string
      categoryId: string
      spreadId: string
    }>('tarot')
    if (!draft?.question || !draft.categoryId || !draft.spreadId) return
    tarotResumeDoneRef.current = true
    clearPendingChat('tarot')
    const q = encodeURIComponent(draft.question.trim())
    router.push(
      `/tarot/${draft.categoryId}/${draft.spreadId}?question=${q}&deck=${draft.deck || DEFAULT_DECK}&autostart=1`
    )
  }, [authStatus, router])

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter → submit. Shift+Enter → newline. IME 한글 조합 중 skip.
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
      e.preventDefault()
      if (question.trim()) void startReading(question)
    }
  }

  const { spread } = selectedSpread
  const deckInfo = DECK_STYLE_INFO[selectedDeck]
  const spreadTitle = (s: Spread) => (isKo ? (s.titleKo ?? s.title) : s.title)
  const cost = (s: Spread) => words.credits(tarotCreditCostFor(s.cardCount))

  return (
    <SitePage locale={locale} title={words.title} lead={words.lead} art="moon">
      <div className={styles.ask}>
        <CrisisWindow help={help} note />
        <TextBoxField
          ref={boxRef}
          label={words.box.label}
          placeholder={words.box.example}
          value={question}
          maxLength={8000}
          readOnly={isChecking}
          onChange={(e) => {
            setQuestion(e.target.value)
            // 글이 들어오기 시작하면 위기 확인 목록을 미리 받아 둔다 — 보낼 때 기다리지 않게.
            if (e.target.value.trim()) void preloadHelpCheck()
          }}
          onKeyDown={handleKeyDown}
        />
        <div className={styles.choices}>
          <ChatButton
            look="row"
            note={`${spreadTitle(spread)}, ${cost(spread)}`}
            aria-haspopup="dialog"
            onClick={() => setChoosing('count')}
          >
            {words.count.row}
          </ChatButton>
          <ChatButton
            look="row"
            note={isKo ? deckInfo.nameKo : deckInfo.name}
            aria-haspopup="dialog"
            onClick={() => setChoosing('backs')}
          >
            {words.backs.row}
          </ChatButton>
        </div>
        <Button
          busy={isChecking}
          busyLabel={words.box.sending}
          disabled={!question.trim()}
          onClick={() => void startReading(question)}
        >
          {words.box.send}
        </Button>
        {authStatus === 'unauthenticated' && <p className={styles.note}>{words.guest}</p>}
      </div>

      <Section title={words.examples}>
        <ul className={styles.examples}>
          {EXAMPLE_QUESTIONS.map((example) => (
            <li key={example.en}>
              <ChatButton
                look="row"
                disabled={isChecking}
                onClick={() => void startReading(example[locale])}
              >
                {example[locale]}
              </ChatButton>
            </li>
          ))}
        </ul>
      </Section>

      <Section title={words.today.title} lead={words.today.text}>
        <TextLink href="/tarot/daily">{words.today.link}</TextLink>
      </Section>

      {choosing === 'count' && (
        <ChoiceWindow
          title={words.count.title}
          choices={ALL_SPREADS.map(({ spread: s }) => ({
            id: s.id,
            label: spreadTitle(s),
            note: `${cost(s)}. ${(isKo ? s.descriptionKo : s.description) ?? s.description}`,
          }))}
          value={spread.id}
          onPick={(id) =>
            setSelectedSpread(ALL_SPREADS.find((s) => s.spread.id === id) ?? DEFAULT_SPREAD)
          }
          done={words.done}
          onClose={() => setChoosing(null)}
        />
      )}
      {choosing === 'backs' && (
        <ChoiceWindow
          title={words.backs.title}
          choices={DECK_STYLES.map((id) => {
            const info = DECK_STYLE_INFO[id]
            return {
              id,
              label: isKo ? info.nameKo : info.name,
              note: isKo ? info.descriptionKo : info.description,
              picture: info.backImage,
            }
          })}
          value={selectedDeck}
          onPick={(id) => setSelectedDeck(id as DeckStyle)}
          done={words.done}
          onClose={() => setChoosing(null)}
        />
      )}
    </SitePage>
  )
}

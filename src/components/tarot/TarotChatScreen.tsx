'use client'

// 타로 서비스 메인페이지 — 공용 AppShell 위에 타로 골드 톤 + 덱·스프레드
// 콘텐츠가 얹힌 구조. 셸(cosmic backdrop / AppHeader / MenuDrawerPanel /
// body 컨테이너)은 AppShell 이 책임지고, 페이지는 액센트 레이어(골드 후광)
// 와 본문(히어로 + ChatInputArea + 모달)만 신경쓴다.

import { useState, useEffect, useRef } from 'react'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { Sparkles, Layers, X, MoonStar, ChevronRight, ChevronDown } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { useI18n } from '@/i18n/I18nProvider'
import { apiFetch } from '@/lib/api'
import { savePendingChat, loadPendingChat, clearPendingChat } from '@/lib/chat/pendingChat'
import { DECK_STYLES, DECK_STYLE_INFO, type DeckStyle } from '@/lib/tarot/tarot.types'
import { tarotThemes, tarotCreditCostFor } from '@/lib/tarot/tarot-spreads-data'
import type { Spread } from '@/lib/tarot/tarot.types'
import { AppShell } from '@/components/ui/AppShell'
import { ChatInputArea } from '@/components/destiny-map/chat-panels'
import { CrisisWindow } from '@/components/counselor/chat/CrisisWindow'
import { useHelpFirst } from '@/hooks/useHelpFirst'
import inputAreaStyles from '@/components/destiny-map/chat-panels/ChatInputArea.module.css'
import styles from './TarotChatScreen.module.css'

// 공용 입력창(ChatInputArea)의 클래스는 하나도 바꾸지 않고 그대로 쓰되, 타로 전용 고리(class)만 덧붙인다.
// 아주 낮은 화면(가로로 눕힌 폰 · 높이 440px 이하)에서 덱 · 스프레드 버튼을 질문 칸 위 줄에서 보내기 버튼
// 줄 왼쪽으로 내려 입력 박스를 한 줄(약 46px) 낮추고, 높이 345px 이하에선 버튼 · 질문 칸 · 보내기를 한 줄에
// 놓는다 — 입력창이 히어로 밑에서 멈춰도 쿠키 배너 위에 질문 칸과 보내기 버튼이 든다
// (TarotChatScreen.module.css .composerBox). 그보다 높은 화면에선 덧붙인 고리에 규칙이 없어 모양이 예전과
// 똑같다. 모듈 상수라 memo 된 입력창이 다시 그려지지 않는다.
const TAROT_INPUT_STYLES: Record<string, string> = {
  ...inputAreaStyles,
  inputBox: `${inputAreaStyles.inputBox} ${styles.composerBox}`,
  inputBoxTop: `${inputAreaStyles.inputBoxTop} ${styles.composerTop}`,
  textarea: `${inputAreaStyles.textarea} ${styles.composerText}`,
  inputBoxActions: `${inputAreaStyles.inputBoxActions} ${styles.composerActions}`,
}

// 카테고리(테마) 안의 모든 spread 를 flat 하게 펼침 — chip 1개로 선택
const ALL_SPREADS: Array<{ spread: Spread; categoryKo: string; categoryId: string }> = []
for (const theme of tarotThemes) {
  for (const s of theme.spreads) {
    ALL_SPREADS.push({
      spread: s,
      categoryKo: theme.categoryKo ?? theme.category,
      categoryId: theme.id,
    })
  }
}

const DEFAULT_DECK: DeckStyle = DECK_STYLES[0]
const DEFAULT_SPREAD =
  ALL_SPREADS.find((s) => s.spread.id === 'past-present-future') ?? ALL_SPREADS[0]

// 유도 질문(추천 질문) — 입력창 위 가로 스크롤 칩. 클릭 = 그 질문으로 바로
// 리딩 시작. 빈 입력창 앞에서 멈칫하는 사용자를 첫 리딩까지 한 번에 데려간다.
const SEED_QUESTIONS: Array<{ ko: string; en: string }> = [
  { ko: '헤어진 그 사람, 다시 연락 올까요?', en: 'Will my ex reach out again?' },
  { ko: '지금 이 사람과 잘 될 수 있을까요?', en: 'Will it work out with this person?' },
  { ko: '썸 타는 그 사람 속마음이 궁금해요', en: 'What are they really feeling about me?' },
  { ko: '이직, 지금이 타이밍일까요?', en: 'Is now the time to change jobs?' },
  { ko: '이번 달 금전운은 어떤가요?', en: "How's my money luck this month?" },
  { ko: '고민 중인 이 선택, 어디로 가야 할까요?', en: 'Which way on this choice?' },
  { ko: '올해 나에게 올 가장 큰 변화는?', en: 'My biggest change this year?' },
  { ko: '지금 내 연애운 흐름은?', en: "Where's my love life headed?" },
]

// 타로 페이지의 골드 후광 — AppShell 의 accentLayer 슬롯으로 주입. 부모
// 컨테이너가 absolute inset-0/overflow-hidden/pointer-events-none 을 이미
// 잡아주므로 안쪽은 flex 가운데 정렬만 신경쓰면 된다.
function TarotGoldHalo() {
  return (
    <div className="flex justify-center items-center w-full h-full">
      <div className="w-96 h-96 bg-[#a07a3c] rounded-full blur-3xl opacity-20" />
    </div>
  )
}

export default function TarotChatScreen() {
  const router = useRouter()
  const { status: authStatus } = useSession()
  const { locale } = useI18n()
  const isKo = locale === 'ko'
  // 로그인 후 복귀 시 직전에 물어본 리딩을 자동으로 이어가기 위한 1회 가드.
  const tarotResumeDoneRef = useRef(false)

  const [question, setQuestion] = useState('')
  const [selectedDeck, setSelectedDeck] = useState<DeckStyle>(DEFAULT_DECK)
  const [selectedSpread, setSelectedSpread] = useState(DEFAULT_SPREAD)
  const [isDeckModalOpen, setIsDeckModalOpen] = useState(false)
  const [isSpreadModalOpen, setIsSpreadModalOpen] = useState(false)
  const [optionsOpen, setOptionsOpen] = useState(false)
  const optionsRef = useRef<HTMLDivElement>(null)
  const [expandedSpreadId, setExpandedSpreadId] = useState<string | null>(null)
  const [isChecking, setIsChecking] = useState(false)
  const help = useHelpFirst(locale)

  // 덱·스프레드 칩 팝오버 — 바깥 클릭/Esc 로 닫기.
  useEffect(() => {
    if (!optionsOpen) return
    const onPointer = (e: MouseEvent | TouchEvent) => {
      if (optionsRef.current && !optionsRef.current.contains(e.target as Node)) {
        setOptionsOpen(false)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOptionsOpen(false)
    }
    document.addEventListener('mousedown', onPointer)
    document.addEventListener('touchstart', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onPointer)
      document.removeEventListener('touchstart', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [optionsOpen])

  // 카드 이미지는 여기서 미리 받지 않는다(FX-06). 예전엔 마운트 즉시 덱 뒷면 8장 원본 +
  // idle 때 78장 앞면 전부를 받아, 카드 한 장 안 뽑은 첫 방문이 ~73MB(애니메이션 webp)를
  // 내려받았다. 뒷면은 화면의 next/image 가 필요한 크기로 받고, 앞면은 리딩 화면에서
  // 뽑힌 카드만 받는다(useTarotGame 의 preloadDrawnCardImages).

  // 실제 리딩 시작 로직 — 질문을 *명시 인자* 로 받는다. 입력창 전송과 추천
  // 칩이 같은 경로를 타되, handleSend 는 인자 없이(이벤트 무시) 호출되고 칩은
  // startReading(질문) 으로 호출한다. (이전 회귀: handleSend 가 질문을 첫 인자로
  // 받게 바꿨더니 ChatInputArea 의 onClick={onSend} 가 넘기는 이벤트가 질문 자리에
  // 들어가 .trim() 에서 터졌음 → 그 구멍을 닫기 위해 분리.)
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

  // 입력창 전송 — 인자 없음(onSend/onClick 이벤트는 무시). 현재 입력값으로 시작.
  const handleSend = () => {
    void startReading(question)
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

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter → submit. Shift+Enter → newline. IME 한글 조합 중 skip.
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
      e.preventDefault()
      if (question.trim()) void handleSend()
    }
  }

  const deckInfo = DECK_STYLE_INFO[selectedDeck]
  const spreadTitle = isKo
    ? (selectedSpread.spread.titleKo ?? selectedSpread.spread.title)
    : selectedSpread.spread.title

  return (
    <>
      {/* 본문 위 여백(AppShell 기본 pt-14 / md:pt-20)은 히어로 안의 .heroTop 으로 옮겼다 — 키가 낮은
          화면에서 그 여백부터 줄어들도록(TarotChatScreen.module.css). 나머지는 AppShell 기본값 그대로. */}
      <AppShell
        accentLayer={<TarotGoldHalo />}
        bodyClassName="relative z-10 flex-1 flex flex-col w-full mx-auto px-5 pt-0 pb-0 min-h-0 box-border"
      >
        {/* 히어로는 남는 높이에 맞춰 접힌다(아이콘 → 간격 → 덱 그림 크기 → 덱 그림 → 안내 문장 순) —
            칩 줄 · 입력창을 덮지 않는다. */}
        <div className={styles.hero} data-tarot-hero>
          <div className={styles.heroTop} aria-hidden />
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            className={styles.heroInner}
          >
            <div className={styles.icon}>
              <div className="p-3 bg-[rgba(212,181,114,0.1)] rounded-full border border-[rgba(212,181,114,0.2)] shadow-[0_0_30px_rgba(212,181,114,0.2)]">
                <MoonStar className="w-9 h-9 text-[#d4b572]" />
              </div>
            </div>
            <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-slate-100">
              {isKo ? '타로 마스터가 기다리고 있습니다' : 'The Tarot Master Awaits'}
            </h1>
            <p className={`${styles.sub} text-sm text-slate-400`}>
              {isKo
                ? '아래에서 덱과 스프레드를 골라 질문을 입력하세요'
                : 'Pick a deck and spread below, then type your question'}
            </p>

            {/* 오늘의 타로 진입 — 하루 1장 무료 맛보기. 습관 루프 + 공유거리. */}
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => router.push('/tarot/daily')}
                className="inline-flex items-center gap-1.5 text-xs px-4 py-2 rounded-full text-[#e8cc8a] bg-[rgba(212,181,114,0.1)] border border-[rgba(212,181,114,0.28)] hover:bg-[rgba(212,181,114,0.2)] active:scale-95 transition"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {isKo ? '오늘의 타로 · 하루 1장 무료' : "Today's Tarot · 1 free card daily"}
              </button>
            </div>

            <div className={styles.deckArea}>
              {/* .deck 은 z-index 0 — 카드 인라인 zIndex(8~10)를 이 안에 가둬, 위로 열리는
                  덱·스프레드 메뉴(입력창 z-index:6 안)가 카드에 가려지지 않게 한다. 높이는
                  히어로 칸에 맞춰 줄고, 아주 낮은 칸에선 숨는다(TarotChatScreen.module.css). */}
              <div className={styles.deck} data-tarot-deck aria-hidden>
                {Array.from({ length: Math.min(selectedSpread.spread.cardCount, 5) }).map(
                  (_, i, arr) => {
                    const n = arr.length
                    const mid = (n - 1) / 2
                    const rot = (i - mid) * 7
                    const tx = (i - mid) * 24
                    const ty = Math.abs(i - mid) * 5
                    return (
                      <div
                        key={i}
                        className={`${styles.card} rounded-lg overflow-hidden ring-1 ring-white/15 shadow-xl shadow-black/40`}
                        style={{
                          transform: `translateX(calc(-50% + ${tx}px)) translateY(${ty}px) rotate(${rot}deg)`,
                          zIndex: 10 - Math.abs(i - mid),
                        }}
                      >
                        <Image
                          src={deckInfo.backImage}
                          alt=""
                          fill
                          sizes="80px"
                          className="object-cover"
                        />
                      </div>
                    )
                  }
                )}
              </div>
              <p className="text-[11px] text-slate-500">
                {isKo
                  ? `${deckInfo.nameKo} · ${spreadTitle} ${selectedSpread.spread.cardCount}장 준비됨`
                  : `${deckInfo.name} · ${spreadTitle} (${selectedSpread.spread.cardCount})`}
              </p>
            </div>
          </motion.div>
        </div>

        {/* 칩 줄 + 입력창 묶음 — 입력창(sticky bottom:0)이 화면 바닥에 붙으려고 올라서도 이 묶음
            위끝(칩 줄 위)보다 위로는 못 간다. 가로로 눕힌 폰처럼 낮은 화면에서 배너가 떠 있어도, 긴
            질문을 써도 히어로(제목 · 오늘의 타로)를 덮지 않는다(TarotChatScreen.module.css .dock). */}
        <div className={styles.dock} data-tarot-dock>
          {/* 유도 질문 칩 — 입력창 바로 위. 한 줄 가로 스크롤(오른쪽 끝이 흐려 옆에 더 있다는 걸
            보인다), 클릭 = 그 질문으로 바로 리딩 시작(startReading). */}
          <div className="w-full max-w-xl mx-auto px-3 mb-2">
            <CrisisWindow help={help} note />
            <div
              className={`${styles.chipScroller} flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden`}
              data-tarot-chips
            >
              {SEED_QUESTIONS.map((seed) => (
                <button
                  key={seed.en}
                  type="button"
                  disabled={isChecking}
                  onClick={() => void startReading(isKo ? seed.ko : seed.en)}
                  className="shrink-0 whitespace-nowrap text-xs px-3.5 py-2 rounded-full text-[#e8cc8a] bg-[rgba(212,181,114,0.1)] border border-[rgba(212,181,114,0.28)] hover:bg-[rgba(212,181,114,0.2)] active:scale-95 transition disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isKo ? seed.ko : seed.en}
                </button>
              ))}
            </div>
          </div>

          {/* 공용 ChatInputArea — 메인/운명/궁합과 동일한 컴포넌트. 덱·스프레드
            칩은 topSlot 으로 입력박스 안쪽 상단에 끼움. ⋮ 도구 메뉴는 핸들러
            미지정 → 자동 숨김. */}
          <ChatInputArea
            input={question}
            loading={isChecking}
            cvName=""
            parsingPdf={false}
            usedFallback={false}
            labels={{
              placeholder: isKo ? '어떤 고민이 있으신가요?' : "What's on your mind?",
              send: isKo ? '리딩 시작' : 'Start reading',
              uploadCv: '',
              parsingPdf: '',
            }}
            lang={isKo ? 'ko' : 'en'}
            // 빈 목록 — 안 넘기면 사주 상담 채팅의 예시 문구가 나온다.
            placeholderPrompts={[]}
            onInputChange={setQuestion}
            onKeyDown={handleKeyDown}
            onSend={handleSend}
            focusToken={help.focusToken}
            theme="dark"
            styles={TAROT_INPUT_STYLES}
            topSlot={
              <div className="relative" ref={optionsRef}>
                <button
                  type="button"
                  onClick={() => setOptionsOpen((o) => !o)}
                  aria-haspopup="menu"
                  aria-expanded={optionsOpen}
                  className="flex items-center gap-1.5 px-2.5 py-1 bg-slate-800/60 hover:bg-slate-700/70 border border-slate-700 rounded-full text-[11px] text-slate-300 transition-colors whitespace-nowrap"
                >
                  <Layers className="w-3 h-3" style={{ color: deckInfo.accent }} />
                  <span>{isKo ? '덱·스프레드 선택' : 'Deck & Spread'}</span>
                  <ChevronDown
                    className={`w-3 h-3 opacity-50 transition-transform ${optionsOpen ? 'rotate-180' : ''}`}
                  />
                </button>

                <AnimatePresence>
                  {optionsOpen && (
                    <motion.div
                      role="menu"
                      initial={{ opacity: 0, scale: 0.96, y: 6 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.96, y: 6 }}
                      transition={{ duration: 0.15, ease: 'easeOut' }}
                      style={{ transformOrigin: 'bottom left' }}
                      // 위로 열린다. 키가 낮은 화면(가로로 눕힌 폰)에선 위에 메뉴 높이만큼 칸이 없어
                      // 버튼 오른쪽으로, 버튼 아래끝에 맞춰 연다(.optionsMenu).
                      className={`${styles.optionsMenu} absolute bottom-full left-0 mb-2 w-64 rounded-xl border border-slate-700 bg-slate-900 p-1.5 shadow-xl shadow-black/50 z-30`}
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setOptionsOpen(false)
                          setIsDeckModalOpen(true)
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-slate-800 transition-colors text-left"
                      >
                        <Layers className="w-4 h-4 shrink-0" style={{ color: deckInfo.accent }} />
                        <span className="flex-1 min-w-0">
                          <span className="block text-sm text-slate-100">
                            {isKo ? '덱 선택' : 'Deck'}
                          </span>
                          <span className="block text-xs text-slate-400 truncate">
                            {isKo ? deckInfo.nameKo : deckInfo.name}
                          </span>
                        </span>
                        <ChevronRight className="w-3.5 h-3.5 opacity-50 shrink-0" />
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setOptionsOpen(false)
                          setIsSpreadModalOpen(true)
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-slate-800 transition-colors text-left"
                      >
                        <Sparkles className="w-4 h-4 shrink-0 text-amber-400" />
                        <span className="flex-1 min-w-0">
                          <span className="block text-sm text-slate-100">
                            {isKo ? '스프레드 선택' : 'Spread'}
                          </span>
                          <span className="block text-xs text-slate-400 truncate">
                            {spreadTitle} ({selectedSpread.spread.cardCount})
                          </span>
                        </span>
                        <ChevronRight className="w-3.5 h-3.5 opacity-50 shrink-0" />
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            }
          />
        </div>
      </AppShell>

      {/* 덱 선택 모달 — AppShell 형제로 렌더(fixed inset-0 자체 포지셔닝) */}
      <AnimatePresence>
        {isDeckModalOpen && (
          <motion.div
            initial={{ opacity: 0, y: '100%' }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="fixed inset-0 z-[var(--z-modal)] bg-[#07091a] flex flex-col"
          >
            <div className="flex items-center justify-between gap-3 px-4 pl-16 pt-[max(env(safe-area-inset-top),1rem)] pb-4 border-b border-slate-800 bg-slate-900/50">
              <h2 className="text-lg font-semibold flex items-center gap-2 min-w-0">
                <Layers className="w-5 h-5 text-[#d4b572] shrink-0" />
                <span className="truncate">{isKo ? '타로 덱 선택' : 'Choose a Deck'}</span>
              </h2>
              <button
                onClick={() => setIsDeckModalOpen(false)}
                className="p-2 bg-slate-800 rounded-full text-slate-400 hover:text-white shrink-0"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 md:p-6">
              <div className="max-w-3xl mx-auto grid grid-cols-2 md:grid-cols-3 gap-4">
                {DECK_STYLES.map((id) => {
                  const info = DECK_STYLE_INFO[id]
                  const selected = selectedDeck === id
                  return (
                    <button
                      key={id}
                      onClick={() => {
                        setSelectedDeck(id)
                        setIsDeckModalOpen(false)
                      }}
                      className={`flex flex-col items-center text-center p-3 rounded-2xl border transition-all ${
                        selected
                          ? 'border-[#d4b572] shadow-[0_0_20px_rgba(212,181,114,0.3)]'
                          : 'border-slate-800 hover:border-slate-600'
                      }`}
                      style={{ background: info.gradient }}
                    >
                      <div className="relative w-24 h-36 md:w-28 md:h-44 rounded-lg overflow-hidden mb-3 ring-1 ring-white/10">
                        <Image
                          src={info.backImage}
                          alt={info.name}
                          fill
                          sizes="(max-width: 768px) 96px, 112px"
                          className="object-cover"
                          priority
                          loading="eager"
                        />
                      </div>
                      <span
                        className="text-sm font-medium mb-1"
                        style={{ color: selected ? info.accent : '#e2e8f0' }}
                      >
                        {isKo ? info.nameKo : info.name}
                      </span>
                      <span className="text-[11px] text-slate-400 line-clamp-2 leading-tight">
                        {isKo ? info.descriptionKo : info.description}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 스프레드 선택 모달 — 카테고리별 grouping */}
      <AnimatePresence>
        {isSpreadModalOpen && (
          <motion.div
            initial={{ opacity: 0, y: '100%' }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="fixed inset-0 z-[var(--z-modal)] bg-[#07091a] flex flex-col"
          >
            <div className="flex items-center justify-between gap-3 px-4 pl-16 pt-[max(env(safe-area-inset-top),1rem)] pb-4 border-b border-slate-800 bg-slate-900/50">
              <h2 className="text-lg font-semibold flex items-center gap-2 min-w-0">
                <Sparkles className="w-5 h-5 text-amber-400 shrink-0" />
                <span className="truncate">{isKo ? '카드 매수 선택' : 'Choose Card Count'}</span>
              </h2>
              <button
                onClick={() => setIsSpreadModalOpen(false)}
                className="p-2 bg-slate-800 rounded-full text-slate-400 hover:text-white shrink-0"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 md:p-6">
              <div className="max-w-3xl mx-auto space-y-6">
                {tarotThemes.map((theme) => (
                  <div key={theme.id}>
                    <ul className="rounded-2xl bg-slate-900 border border-slate-800 divide-y divide-slate-800 overflow-hidden">
                      {theme.spreads.map((sp) => {
                        const selected = selectedSpread.spread.id === sp.id
                        const expanded = expandedSpreadId === sp.id
                        const title = isKo ? (sp.titleKo ?? sp.title) : sp.title
                        const desc = isKo ? (sp.descriptionKo ?? sp.description) : sp.description
                        const cost = tarotCreditCostFor(sp.cardCount)
                        const costLabel = isKo
                          ? `${cost} 크레딧`
                          : `${cost} ${cost === 1 ? 'credit' : 'credits'}`
                        return (
                          <li key={sp.id} className={selected ? 'bg-amber-500/5' : ''}>
                            <div className="flex items-center gap-2 px-3 py-2.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedSpread({
                                    spread: sp,
                                    categoryKo: theme.categoryKo ?? theme.category,
                                    categoryId: theme.id,
                                  })
                                  setIsSpreadModalOpen(false)
                                }}
                                className="flex-1 flex items-center gap-3 text-left min-w-0 !px-0"
                              >
                                <span
                                  className={`inline-flex items-center justify-center min-w-12 px-2 py-0.5 rounded-full text-[11px] font-semibold tracking-wide ${
                                    selected
                                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                                      : 'bg-slate-800 text-slate-300 border border-slate-700'
                                  }`}
                                >
                                  {isKo
                                    ? `${sp.cardCount}장`
                                    : `${sp.cardCount} ${sp.cardCount === 1 ? 'Card' : 'Cards'}`}
                                </span>
                                <span className="min-w-0 flex-1">
                                  <span
                                    className={`block text-[15px] font-medium ${
                                      selected ? 'text-amber-300' : 'text-slate-100'
                                    }`}
                                  >
                                    {title}
                                  </span>
                                  <span
                                    className={`block text-[11px] tracking-wide ${
                                      selected ? 'text-amber-300/80' : 'text-slate-400'
                                    }`}
                                  >
                                    {costLabel}
                                  </span>
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  setExpandedSpreadId(expanded ? null : sp.id)
                                }}
                                className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-800/60 hover:bg-slate-700 border border-slate-700 text-[11px] text-slate-400 transition-colors whitespace-nowrap"
                                aria-expanded={expanded}
                                aria-label={isKo ? '자세히 보기' : 'See details'}
                              >
                                {isKo ? '자세히' : 'Details'}
                                <ChevronDown
                                  className={`w-3 h-3 transition-transform ${expanded ? 'rotate-180' : ''}`}
                                />
                              </button>
                            </div>
                            <AnimatePresence initial={false}>
                              {expanded && (
                                <motion.div
                                  initial={{ height: 0, opacity: 0 }}
                                  animate={{ height: 'auto', opacity: 1 }}
                                  exit={{ height: 0, opacity: 0 }}
                                  transition={{ duration: 0.2 }}
                                  className="overflow-hidden"
                                >
                                  <div className="px-4 pb-4 pt-1 space-y-3 bg-slate-900/40">
                                    <p className="text-sm text-slate-300 leading-relaxed">{desc}</p>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSelectedSpread({
                                          spread: sp,
                                          categoryKo: theme.categoryKo ?? theme.category,
                                          categoryId: theme.id,
                                        })
                                        setIsSpreadModalOpen(false)
                                      }}
                                      className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-200 text-xs font-medium transition-colors"
                                    >
                                      {isKo ? '이걸로 시작하기' : 'Start with this'}
                                      <ChevronRight className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}

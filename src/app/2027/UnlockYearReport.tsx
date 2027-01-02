'use client'

/* /2027 — 구매 카드("Unlock for N credits", 산 뒤 받는 것 목록)와 구매 직후 스트리밍 미리보기.
   - 비로그인 → 기존 로그인 모달(돌아올 곳 = 지금 이 미리보기 URL) — 맥락 'year_report' 라 모달 글이
     이 리포트 이야기다(가격 · 덮는 팩 · 무료 미리보기는 그대로). 이메일 코드 로그인이 켜져 있으면
     (AUTH_EMAIL_CODE) 같은 패널에 'Continue with email' 이 뜬다 — 인앱 브라우저에선 그게 먼저.
   - 잔액 부족(402) → apiFetch 가 기존 크레딧 모달을 띄운다(여기선 한 줄 안내만).
   - 멱등 키는 같은 출생 입력이면 탭 세션 동안 같은 값 — 두 번 눌러도, 새로고침 뒤 다시 눌러도
     서버가 같은 리포트를 돌려주고 다시 과금하지 않는다. 다른 탭(다른 키)이 같은 입력으로 동시에
     눌러도 서버의 입력 잠금이 두 번째를 차감 없이 첫 리포트로 돌린다.
   - 409(그 키의 리포트가 아직 없음 — 첫 요청이 진행 중이거나 그 시도가 정리돼 키가 풀림)면 키를
     버린다. 다음 누름은 새 키로 가고, 서버가 진행 중·완성 리포트를 찾아 주거나 새로 판다.
   - 새로 쓰면 SSE 로 받는 동안 진행을 보여 주고(v2 는 JSON 이라 원문 대신 다 쓰인 제목·한 줄과
     단어 수 — previewYearReportStream), 끝나면 보관된 리포트 페이지로 옮긴다.
   - 버튼 바로 위에 누구 생일로 만드는지 적는다(birthInWords). '바꾸기'는 첫 화면(YearLanding)과 같은 생년
     폼을 카드가 말한 값으로 채워 열고, 저장하면 미리보기가 그 생일로 다시 열린다. 화면의 말과 이동만
     더한다 — 구매 요청(본문 · 키)은 그대로고, 새 미리보기가 열리는 동안 구매 버튼은 쉰다.
   - 로그인하고 돌아오면 이 버튼으로 내려와 다음 누름이 무엇을 하는지 말한다(returnToBuy). 저절로 사지 않는다.
     로그인 상태를 읽는 동안 버튼은 기다린다고 말한다. */

import { useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { apiFetch } from '@/lib/api/ApiClient'
import { useLoginModal } from '@/contexts/LoginModalContext'
import BirthInfoModal from '@/app/(main)/components/BirthInfoModal'
import {
  buildReportBirthQuery,
  getStoredBirthInfo,
  type StoredBirthInfo,
} from '@/app/(main)/birthInfoStorage'
import { birthQueryKey, sameBirthQuery } from '@/components/birth/birthRouteFailure'
import ReportMarkdown from '@/components/yearReport/ReportMarkdown'
import { previewYearReportStream } from '@/lib/destiny/yearReport/streamPreview'
import type { YearReportBirthBody } from '@/lib/destiny/yearReport/input'
import { Button } from '@/components/site/Button'
import { CheckMark } from '@/components/site/icons'
import { Press, cx } from '@/components/yearReport/ui'
import styles from '@/components/yearReport/yearCalendar.module.css'
import { birthForForm, birthInWords } from './birthInWords'
import { packCoverLine } from './packCover'
import { rememberBuyCard, useReturnToBuy } from './returnToBuy'
import { BUY_CARD_ID } from './YearOffer'
import { yearLandingCopy } from './yearLandingCopy'
import { trackFunnel } from '@/lib/metrics/trackFunnel'

type Lang = 'ko' | 'en'
type Phase =
  | { k: 'idle' }
  | { k: 'working' }
  | { k: 'writing'; text: string }
  | { k: 'note'; text: string }

const IDEM_PREFIX = 'year-report:idem:'

/** 같은 출생 입력 → 같은 저장 슬롯(입력 문자열의 짧은 해시). */
function slotFor(body: string): string {
  let h = 5381
  for (let i = 0; i < body.length; i++) h = ((h << 5) + h + body.charCodeAt(i)) | 0
  return `${IDEM_PREFIX}${(h >>> 0).toString(36)}`
}

function newKey(): string {
  try {
    return crypto.randomUUID()
  } catch {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
  }
}

function idemKeyFor(slot: string): string {
  try {
    const prev = window.sessionStorage.getItem(slot)
    if (prev) return prev
    const k = newKey()
    window.sessionStorage.setItem(slot, k)
    return k
  } catch {
    return newKey()
  }
}

function forgetKey(slot: string): void {
  try {
    window.sessionStorage.removeItem(slot)
  } catch {
    /* 저장소를 못 쓰면 다음 시도가 새 키를 만든다 */
  }
}

/** 카드가 내 생일로 열렸는가 — 주소에 생일이 없거나(계정의 생일) 이 기기의 내 정보와 같다. 아니면(남의 링크)
    폼에서 고쳐도 내 정보는 그대로 둔다 — BirthPageError 의 editingMine 과 같은 규칙. */
function isMyBirthday(lang: Lang): boolean {
  const search = window.location.search
  return (
    birthQueryKey(search) === null ||
    sameBirthQuery(search, buildReportBirthQuery(getStoredBirthInfo(), lang))
  )
}

export default function UnlockYearReport({
  lang,
  price,
  year,
  inside,
  birth,
  place,
  viewerTz,
}: {
  lang: Lang
  price: number
  year: number
  /** 산 뒤 받는 것 — 엔진 개수로 만든 목록(미리보기 페이지가 넘긴다). */
  inside: string[]
  birth: YearReportBirthBody
  /** 출생지를 화면에서 부르는 말(도시 이름) — 표시 · 폼 채우기에만, 요청에는 싣지 않는다. */
  place: string | null
  viewerTz: string | null
}) {
  const L = (ko: string, en: string) => (lang === 'ko' ? ko : en)
  const router = useRouter()
  const { status } = useSession()
  const { showLogin } = useLoginModal()
  const [phase, setPhase] = useState<Phase>({ k: 'idle' })
  const busy = useRef(false)
  const [formOpen, setFormOpen] = useState(false)
  const formBirth = formOpen ? birthForForm(birth, place, getStoredBirthInfo()) : null
  const [moving, startMove] = useTransition()
  const buyButton = useRef<HTMLButtonElement>(null)
  const returned = useReturnToBuy(buyButton, status === 'authenticated', price)

  /** 고친 생일로 미리보기를 다시 연다 — 첫 화면의 폼과 같은 주소(보는 사람 tz 는 지금 것 그대로). */
  function openPreview(info: StoredBirthInfo) {
    setFormOpen(false)
    setPhase({ k: 'idle' })
    const q = new URLSearchParams(buildReportBirthQuery(info, lang))
    if (viewerTz) q.set('vtz', viewerTz)
    startMove(() => router.push(`/2027?${q}`))
  }

  async function unlock() {
    if (busy.current) return
    if (status === 'loading') return
    if (status !== 'authenticated') {
      // 'year_report' — 상담 크레딧 이야기 대신 이 리포트 가격 · 덮는 팩 · '무료 미리보기는 그대로'
      // (loginPrompt.yearReportPromptCopy, 성장 계획 #1). 돌아올 곳은 그대로 이 미리보기 주소.
      showLogin(`${window.location.pathname}${window.location.search}`, 'year_report')
      return
    }
    busy.current = true
    setPhase({ k: 'working' })
    const payload = JSON.stringify({ birth, ...(viewerTz ? { userTimezone: viewerTz } : {}) })
    const slot = slotFor(JSON.stringify(birth))
    try {
      const res = await apiFetch('/api/year-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-idempotency-key': idemKeyFor(slot) },
        body: payload,
      })
      const type = res.headers.get('content-type') ?? ''
      if (res.ok && type.includes('text/event-stream') && res.body) {
        const reportId = res.headers.get('X-Year-Report-Id')
        await readStream(res.body, reportId, slot)
        return
      }
      const data = (await res.json().catch(() => ({}))) as { reportId?: string; error?: string }
      if (res.ok && data.reportId) {
        router.push(`/year-report/${data.reportId}`)
        return
      }
      if (res.status === 402) {
        setPhase({
          k: 'note',
          text: L(
            `이 리포트는 ${price}크레딧이에요. 크레딧을 채우면 바로 열 수 있어요.`,
            `This report takes ${price} credits. Top up and you can open it right away.`
          ),
        })
      } else if (res.status === 401) {
        setPhase({ k: 'idle' })
      } else if (res.status === 409) {
        // 이 키로는 리포트를 찾을 수 없다 — 다음 누름은 새 키로(서버 입력 잠금이 이중 차감을 막는다).
        forgetKey(slot)
        setPhase({
          k: 'note',
          text: L(
            '리포트를 이미 쓰고 있어요. 몇 초 뒤 다시 눌러 주세요.',
            'Your report is already being written. Try again in a few seconds.'
          ),
        })
      } else if (res.status === 503) {
        setPhase({
          k: 'note',
          text: L(
            '지금은 리포트를 쓸 수 없어요. 크레딧은 차감되지 않았어요.',
            'The report can’t be written right now. No credits were taken.'
          ),
        })
      } else {
        forgetKey(slot)
        setPhase({
          k: 'note',
          text: L(
            '문제가 생겨 리포트를 만들지 못했어요. 차감된 크레딧이 있으면 자동으로 돌려드려요.',
            'Something went wrong and the report wasn’t created. Any credits taken for it are returned automatically.'
          ),
        })
      }
    } catch {
      setPhase({
        k: 'note',
        text: L(
          '연결이 끊겼어요. 다시 눌러도 두 번 차감되지 않아요.',
          'The connection dropped. Pressing again won’t charge you twice.'
        ),
      })
    } finally {
      busy.current = false
    }

    async function readStream(
      body: ReadableStream<Uint8Array>,
      reportId: string | null,
      slotKey: string
    ) {
      const reader = body.getReader()
      const decoder = new TextDecoder()
      let buf = ''
      let text = ''
      let ended: { error?: string; incomplete?: boolean } | null = null
      setPhase({ k: 'writing', text: '' })
      try {
        for (;;) {
          const { value, done } = await reader.read()
          if (done) break
          buf += decoder.decode(value, { stream: true })
          let idx: number
          while ((idx = buf.indexOf('\n\n')) >= 0) {
            const frame = buf.slice(0, idx)
            buf = buf.slice(idx + 2)
            for (const line of frame.split('\n')) {
              if (!line.startsWith('data:')) continue
              try {
                const msg = JSON.parse(line.slice(5).trim()) as {
                  content?: string
                  done?: boolean
                  error?: string
                  incomplete?: boolean
                }
                if (msg.content) {
                  text += msg.content
                  setPhase({ k: 'writing', text })
                }
                if (msg.done) ended = { error: msg.error, incomplete: msg.incomplete }
              } catch {
                /* 하트비트·부분 프레임 무시 */
              }
            }
          }
        }
      } catch {
        // 연결만 끊겼다 — 서버는 끝까지 써서 저장한다. 보관 페이지로 가서 기다린다.
        if (reportId) {
          router.push(`/year-report/${reportId}`)
          return
        }
      }
      if (ended && !ended.error && !ended.incomplete && reportId) {
        router.push(`/year-report/${reportId}`)
        return
      }
      if (!ended && reportId) {
        router.push(`/year-report/${reportId}`)
        return
      }
      forgetKey(slotKey)
      setPhase({
        k: 'note',
        text: L(
          '리포트를 끝까지 쓰지 못했어요. 크레딧은 자동으로 돌려드려요. 다시 시도할 수 있어요.',
          'The report couldn’t be finished. Your credits are returned automatically — you can try again.'
        ),
      })
    }
  }

  const working = phase.k === 'working' || phase.k === 'writing'
  const cover = packCoverLine(lang, price)
  const who = birthInWords(birth, place, lang)
  const form = yearLandingCopy(lang, year, price)

  return (
    <section id={BUY_CARD_ID} className={styles.pay} aria-live="polite" aria-labelledby="yr-pay">
      <h2 id="yr-pay">{L(`나의 ${year} 달력 전체 받기`, `Get your whole ${year} calendar`)}</h2>
      <ul>
        {inside.map((x) => (
          <li key={x}>
            <CheckMark />
            <span>{x}</span>
          </li>
        ))}
      </ul>
      <p className={styles.payFor} data-testid="year-unlock-for">
        {moving ? (
          L('여는 중…', 'Opening…')
        ) : (
          <>
            {L('이 생일로 만들어요', 'For')}: {who.replace(/\.$/, '')}.{' '}
            <span className={styles.payAsk}>
              {L('다른가요?', 'Not right?')}{' '}
              <Press
                className={styles.payLink}
                aria-label={L('생일 바꾸기', 'Change birthday')}
                onClick={() => setFormOpen(true)}
                disabled={working}
              >
                {L('바꾸기', 'Change')}
              </Press>
            </span>
          </>
        )}
      </p>
      <Button
        ref={buyButton}
        wide
        busy={status === 'loading'}
        busyLabel={L('잠시만요…', 'One moment…')}
        onClick={() => {
          // 퍼널(성장 계획 #3) — '열기'를 누름(로그인 전 클릭 포함). 이름만 — 구매 흐름은 그대로.
          // unlock() 이 아무것도 안 하는 누름(진행 중 · 세션 확인 중)은 세지 않는다.
          if (!busy.current && status !== 'loading') trackFunnel('year.unlock_click')
          if (status === 'unauthenticated') rememberBuyCard()
          void unlock()
        }}
        disabled={working || moving}
      >
        {working
          ? L('달력을 만드는 중…', 'Making your calendar…')
          : L(`${price}크레딧으로 열기`, `Unlock for ${price} credits`)}
      </Button>
      {returned && phase.k === 'idle' ? (
        <p className={styles.payNote}>
          {returned === 'opens'
            ? L('로그인했어요. 한 번 더 누르면 열려요.', 'You’re signed in. One more tap opens it.')
            : L(
                '로그인했어요. 한 번 더 누르면 이어져요.',
                'You’re signed in. Tap once more to go on.'
              )}
        </p>
      ) : null}
      {/* 크레딧이 실제로 얼마인지 — pricing.ts 의 팩 값(표시만, 결제 흐름과 무관). */}
      {cover ? (
        <p className={cx(styles.payCover, styles.payCoverCenter)} data-testid="year-price-cover">
          {cover}
        </p>
      ) : null}
      <p className={styles.fine}>
        {L(
          '한 번 결제, 구독 없음. 계정에 보관돼 언제든 다시 열 수 있어요. 끝까지 만들지 못하면 크레딧은 자동으로 돌려드려요.',
          'One time. No subscription. Saved to your account to reopen any time. If it can’t be finished, the credits go back automatically.'
        )}
      </p>
      {phase.k === 'note' && <p className={styles.payNote}>{phase.text}</p>}
      {phase.k === 'writing' && (
        <div className={styles.stream}>
          <p>
            {L(
              '지금 쓰고 있어요. 끝나면 보관된 달력으로 옮겨요 — 창을 닫아도 계속 써서 저장해요.',
              'It’s being written now. When it’s done you’ll move to your saved calendar — if you close this tab, it keeps writing and saves.'
            )}
          </p>
          <StreamProgress text={phase.text} lang={lang} />
        </div>
      )}
      {/* 열 때마다 새로 만든다 — 폼은 처음 그릴 때의 값으로 채워진다. */}
      {formBirth && (
        <BirthInfoModal
          open
          initial={formBirth}
          persist={isMyBirthday(lang)}
          // 좌표로만 아는 출생지는 도시 칸을 비우고, 그 좌표를 연한 글씨로 보여 준다.
          cityExample={formBirth.city ? undefined : (place ?? undefined)}
          locale={lang}
          onClose={() => setFormOpen(false)}
          onSaved={openPreview}
          onDeleted={() => {
            setFormOpen(false)
            startMove(() => router.push('/2027'))
          }}
          title={form.formTitle}
          submitLabel={L('바꾸기', 'Update')}
          signedIn={status !== 'unauthenticated'}
        />
      )}
    </section>
  )
}

/** 쓰는 중 미리보기 — JSON 이면 다 쓰인 머리 한 줄 · 첫 문장과 단어 수, 아니면 원문 그대로. */
function StreamProgress({ text, lang }: { text: string; lang: Lang }) {
  if (!text) return null
  const p = previewYearReportStream(text)
  if (!p.json) return <ReportMarkdown content={text} />
  return (
    <div>
      {p.title ? <b>{p.title}</b> : null}
      {p.oneLine ? <p>{p.oneLine}</p> : null}
      <p>
        {lang === 'ko'
          ? `지금까지 약 ${p.words.toLocaleString('en-US')}단어`
          : `About ${p.words.toLocaleString('en-US')} words so far`}
      </p>
    </div>
  )
}

'use client'

/* /2027 — "Unlock the full 2027 report — N credits" 버튼과 구매 직후 스트리밍 미리보기.
   - 비로그인 → 기존 로그인 모달(돌아올 곳 = 지금 이 미리보기 URL).
   - 잔액 부족(402) → apiFetch 가 기존 크레딧 모달을 띄운다(여기선 한 줄 안내만).
   - 멱등 키는 같은 출생 입력이면 탭 세션 동안 같은 값 — 두 번 눌러도, 새로고침 뒤 다시 눌러도
     서버가 같은 리포트를 돌려주고 다시 과금하지 않는다. 다른 탭(다른 키)이 같은 입력으로 동시에
     눌러도 서버의 입력 잠금이 두 번째를 차감 없이 첫 리포트로 돌린다.
   - 409(그 키의 리포트가 아직 없음 — 첫 요청이 진행 중이거나 그 시도가 정리돼 키가 풀림)면 키를
     버린다. 다음 누름은 새 키로 가고, 서버가 진행 중·완성 리포트를 찾아 주거나 새로 판다.
   - 새로 쓰면 SSE 로 받는 동안 진행을 보여 주고(v2 는 JSON 이라 원문 대신 다 쓰인 제목·한 줄과
     단어 수 — previewYearReportStream), 끝나면 보관된 리포트 페이지로 옮긴다. */

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { apiFetch } from '@/lib/api/ApiClient'
import { useLoginModal } from '@/contexts/LoginModalContext'
import ReportMarkdown from '@/components/yearReport/ReportMarkdown'
import { previewYearReportStream } from '@/lib/destiny/yearReport/streamPreview'
import type { YearReportBirthBody } from '@/lib/destiny/yearReport/input'
import styles from './year.module.css'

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

export default function UnlockYearReport({
  lang,
  price,
  year,
  lengthLabel,
  birth,
  viewerTz,
}: {
  lang: Lang
  price: number
  year: number
  /** 분량 숫자('1,600–2,000' / '4,000~5,500') — config 의 YEAR_REPORT_LENGTH(프롬프트와 같은 값). */
  lengthLabel: string
  birth: YearReportBirthBody
  viewerTz: string | null
}) {
  const L = (ko: string, en: string) => (lang === 'ko' ? ko : en)
  const router = useRouter()
  const { status } = useSession()
  const { showLogin } = useLoginModal()
  const [phase, setPhase] = useState<Phase>({ k: 'idle' })
  const busy = useRef(false)

  async function unlock() {
    if (busy.current) return
    if (status === 'loading') return
    if (status !== 'authenticated') {
      showLogin(`${window.location.pathname}${window.location.search}`)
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

  return (
    <section className={styles.cta} aria-live="polite">
      <button type="button" className={styles.ctaButton} onClick={unlock} disabled={working}>
        {working
          ? L('리포트를 쓰는 중…', 'Writing your report…')
          : L(
              `${year} 전체 리포트 열기 — ${price}크레딧`,
              `Unlock the full ${year} report — ${price} credits`
            )}
      </button>
      <ul className={styles.ctaList}>
        <li>
          {L(
            `사주의 달과 나의 하늘을 한 달력에 — 두 체계가 만나는 때를 짚는 네 계절의 장, 주요 날짜, 다섯 삶의 영역. 내 명식으로 쓴 약 ${lengthLabel}자.`,
            `Your saju months and your personal sky on one calendar — four seasonal chapters on where the two systems meet, your key dates, and five areas of life. About ${lengthLabel} words written from your own chart.`
          )}
        </li>
        <li>
          {L(
            '한 번 구매. 계정에 보관돼요 — 이 페이지나 /year-report 에서 언제든 다시 열고 인쇄할 수 있어요. 같은 출생 정보로 이미 산 리포트는 다시 차감 없이 열려요.',
            'One-time purchase, saved to your account — reopen or print it any time from this page or from /year-report. If you already bought it for this birth profile, it opens without a second charge.'
          )}
        </li>
        <li>
          {L(
            '리포트를 끝까지 쓰지 못하면 크레딧은 자동으로 돌려드려요.',
            'If the report can’t be finished, the credits are returned automatically.'
          )}
        </li>
      </ul>
      {phase.k === 'note' && <p className={styles.note}>{phase.text}</p>}
      {phase.k === 'writing' && (
        <div className={styles.streamBox}>
          <p className={styles.streamHint}>
            {L(
              '지금 쓰고 있어요. 끝나면 보관된 리포트로 옮겨요 — 창을 닫아도 계속 써서 저장해요.',
              'It’s being written now. When it’s done you’ll move to your saved report — if you close this tab, it keeps writing and saves.'
            )}
          </p>
          <StreamProgress text={phase.text} lang={lang} />
        </div>
      )}
    </section>
  )
}

/** 쓰는 중 미리보기 — JSON 이면 다 쓰인 제목·한 줄과 단어 수, 아니면 원문 그대로. */
function StreamProgress({ text, lang }: { text: string; lang: Lang }) {
  if (!text) return null
  const p = previewYearReportStream(text)
  if (!p.json) return <ReportMarkdown content={text} />
  return (
    <div>
      {p.title ? <h2>{p.title}</h2> : null}
      {p.oneLine ? (
        <p>
          <em>{p.oneLine}</em>
        </p>
      ) : null}
      <p className={styles.streamHint}>
        {lang === 'ko'
          ? `지금까지 약 ${p.words.toLocaleString('en-US')}단어`
          : `About ${p.words.toLocaleString('en-US')} words so far`}
      </p>
    </div>
  )
}

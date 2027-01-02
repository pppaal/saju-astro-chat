'use client'

/* /2027 무료 미리보기 — 엔진만(모델 호출 · 과금 없음). 성장 계획 #6 순서(개인적이고 확인할 수 있는 것부터):
   머리(한 줄 해 표시 · 내 시간의 사주 새해 · 입춘을 한 번 쉬운 말로 + 해 막대, 막대 밑 작은 글은 뜻만) →
   첫 중요한 몇 주(무료, 세 줄이 열린 채로) → 출생 시각이 없을 때의 한계 → 전체 달력과 값 한 줄(offer 슬롯,
   매출 AI 가 고른 때만) → 무료 'My 2027' 카드 저장(#5) →
   2월 작은 달력 → 잠긴 한 장 달력 → 구매(pay 슬롯 — 기존 UnlockYearReport) → 나의 그림(첫 화면 밖) → 만드는 방법. */

import { useEffect, type ReactNode } from 'react'
import Link from 'next/link'
import { currentViewKey, trackFunnelOnce } from '@/lib/metrics/funnelOnce'
import { trackFunnel } from '@/lib/metrics/trackFunnel'
import type { YearPreviewView } from '@/lib/destiny/yearReport/calendarViewTypes'
import FirstWeeksCard from './FirstWeeksCard'
import Year2027Card from './Year2027Card'
import HowMade from './HowMade'
import { YearCalendarProvider } from './YearCalendarContext'
import { SealRow } from './YearHero'
import { MiniMonth, WhoseYear, cx, pick, sealFor } from './ui'
import styles from './yearCalendar.module.css'

export default function YearPreview({
  view,
  tz,
  serverToday,
  offer,
  pay,
  ownedNote,
}: {
  view: YearPreviewView
  tz: string
  serverToday: string
  /** 전체 달력이 무엇이고 얼마인지 한 줄(app/2027/YearOffer). 이미 샀으면 없다. */
  offer?: ReactNode
  /** 구매 카드(또는 이미 산 리포트 열기). */
  pay: ReactNode
  /** 계정에 다른 리포트가 있을 때의 작은 안내. */
  ownedNote?: ReactNode
}) {
  const { lang } = view
  const L = (ko: string, en: string) => pick(lang, ko, en)
  const n = view.count
  const ny = view.newYear
  const lead = view.lead
  // 퍼널(성장 계획 #3) — 무료 미리보기가 보임. 같은 주소에서 다시 그려져도 한 번(이름만).
  useEffect(() => {
    trackFunnelOnce('year.preview_view', currentViewKey())
  }, [])
  return (
    <div className={styles.root} data-testid="year-preview">
      <div className={styles.app}>
        <WhoseYear lang={lang} year={view.year} tzName={view.tzName} />
        <YearCalendarProvider
          lang={lang}
          tz={tz}
          stamp={view.stamp}
          days={view.days}
          serverToday={serverToday}
        >
          <div>
            <section className={styles.hero} aria-labelledby="yr-headline">
              {/* 한 줄(목업 2): 작은 도장 + 'Fire Goat year · A free look before you unlock'. 위 막대가 이미
                  'Your 2027' 이라 여기서는 해 이름만 — 첫 화면에 첫 몇 주가 더 올라오게. */}
              <SealRow
                compact
                seal={sealFor(lang, view.seal, view.year)}
                title={
                  lang === 'ko' ? (
                    <>
                      {`${view.yearName}의 해`} <span className={styles.cjk}>{view.yearKo}</span>
                    </>
                  ) : (
                    `${view.yearName} year`
                  )
                }
                sub={L('열기 전에 무료로 보기', 'A free look before you unlock')}
              />
              <p className={styles.nyPre}>{lead.kicker}</p>
              <h1 id="yr-headline" className={styles.nyH1}>
                {lead.date},{' '}
                <span className={styles.nw}>
                  <em>{lead.time}</em> <small>{lead.timeNote}</small>
                </span>
              </h1>
              <p className={styles.nyLede} data-testid="year-preview-ipchun">
                {lead.ipchun}
              </p>
              {n > 0 ? (
                <div className={styles.ystrip} aria-hidden="true">
                  <span className={styles.base} />
                  {view.strip.blocks.map((b, i) => (
                    <span
                      key={i}
                      className={cx(styles.blk, b.free && styles.free)}
                      style={{ left: `${b.left}%`, width: `${b.width}%` }}
                    />
                  ))}
                  <span className={styles.ticks}>
                    {view.strip.ticks.map((t, i) => (
                      <span key={i}>{t}</span>
                    ))}
                  </span>
                </div>
              ) : null}
              <p className={styles.stripNote} data-testid="year-preview-count">
                {lead.stripNote}
              </p>
            </section>

            {view.first && view.cross ? (
              <FirstWeeksCard
                s={view.first}
                cross={view.cross}
                label={lead.firstWeeks}
                lang={lang}
                stamp={view.stamp}
              />
            ) : null}

            {/* 출생 시각이 없을 때의 정직한 한계 — 사기 전에, 그러나 첫 몇 주 밑에(폰 첫 화면에서 첫 몇 주를
                밀어내지 않게). 막대는 위, '한 장의 그림'은 아래라고 글이 가리킨다. */}
            {view.unknown ? (
              <p className={styles.limitNote} data-testid="year-preview-unknown">
                <b>{view.unknown.title}:</b> {view.unknown.line}
              </p>
            ) : null}

            {offer}

            {/* 성장 계획 #5 — 무료 'My 2027' 카드(이름 · 출생 정보 · 가격 없음). */}
            <Year2027Card card={view.card} seal={sealFor(lang, view.seal, view.year)} lang={lang} />

            <section className={styles.card} aria-labelledby="yr-newyear">
              <p className={styles.kicker}>{L('나의 해가 시작될 때', 'When your year starts')}</p>
              <h2 id="yr-newyear" className={cx(styles.h2, styles.mt6)}>
                {L(`${view.year}년 2월, 내 달력에서`, `February ${view.year}, on your calendar`)}
              </h2>
              {/* 입춘 · 설날 표기는 KO 만 한글 · 한자로 — EN 은 이 화면이 이미 쓰는 영어 이름(Ipchun · Seollal). */}
              <div className={styles.tags}>
                {lang === 'ko' ? (
                  <>
                    <span className={styles.cjk}>입춘 立春 {ny.dateLong}</span>
                    {ny.seollal ? <span className={styles.cjk}>설날 {ny.seollal}</span> : null}
                  </>
                ) : (
                  <>
                    <span>Ipchun {ny.dateLong}</span>
                    {ny.seollal ? <span>Seollal {ny.seollal}</span> : null}
                  </>
                )}
              </div>
              {ny.febNote ? (
                <p className={styles.febNote} data-testid="year-preview-febnote">
                  {ny.febNote}
                </p>
              ) : null}
              {view.feb ? (
                <div className={styles.minifeb}>
                  <MiniMonth month={view.feb} lang={lang} />
                  {view.feb.cells.some((c) => c.tone && c.tone !== 'lockd') ? (
                    <p className={cx(styles.fine, styles.fineShort)}>
                      {L(
                        '색칠한 날: 위의 첫 중요한 몇 주(무료)',
                        'Shaded: your first key weeks, free above.'
                      )}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </section>

            {view.locked.length ? (
              <section className={styles.lock} aria-label={L('잠긴 달력', 'Locked calendar')}>
                <div className={styles.wallGrid} aria-hidden="true">
                  {view.locked.map((m) => (
                    <MiniMonth key={m.key} month={m} lang={lang} />
                  ))}
                </div>
                <div className={styles.over}>
                  <b>
                    {view.counts.more > 0
                      ? L(
                          `중요한 몇 주가 ${view.counts.more}번 더 달력에 있어요`,
                          `${view.counts.more} more ${view.counts.more === 1 ? 'set of key weeks is' : 'sets of key weeks are'} on your calendar`
                        )
                      : L('나의 달력 전체가 준비돼 있어요', 'Your whole calendar is ready')}
                  </b>
                  <span>
                    {L(
                      '회색으로 칠한 주가 그때예요. 열면 각각의 뜻, 동그라미 칠 날, 그 이유를 볼 수 있어요.',
                      'The gray weeks are where they fall. Unlock to see what each one means, the days to circle, and why.'
                    )}
                  </span>
                </div>
              </section>
            ) : null}

            {ownedNote}
            {pay}
            <section className={styles.card} aria-labelledby="yr-sig">
              <p className={styles.kicker}>
                {L('한 장의 그림으로 보는 나', 'You, in one picture')}
              </p>
              <p id="yr-sig" className={styles.sigLabel}>
                {view.signature.label}
              </p>
              <p className={styles.sigLine}>{view.signature.line}</p>
              {view.signature.extra ? (
                <p className={styles.sigExtra}>{view.signature.extra}</p>
              ) : null}
            </section>

            {/* 성장 계획 #2 — 2027 미리보기 → 무료 달력(이달의 날). 로그인 · 크레딧 없음. */}
            <p className={styles.fineGap}>
              <Link
                href="/calendar"
                data-cross="calendar"
                prefetch={false}
                referrerPolicy="origin"
                onClick={() => trackFunnel('year.calendar_click')}
              >
                {L('이달의 날도 무료로 보기', "See this month's days, free")}
              </Link>
            </p>
            <HowMade lang={lang} tzName={view.tzName} year={view.year} preview />
          </div>
        </YearCalendarProvider>
      </div>
    </div>
  )
}

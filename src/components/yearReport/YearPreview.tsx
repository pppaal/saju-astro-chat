'use client'

/* /2027 무료 미리보기 — 엔진만(모델 호출 · 과금 없음). 시안 preview-A 순서:
   머리(만나는 횟수 + 해 막대) → 나의 그림 → 사주의 새해(내 시간) + 2월 작은 달력 → 첫 구간(무료) →
   잠긴 한 장 달력 → 구매(pay 슬롯 — 기존 UnlockYearReport) → 만드는 방법. */

import { useEffect, type ReactNode } from 'react'
import Link from 'next/link'
import { currentViewKey, trackFunnelOnce } from '@/lib/metrics/funnelOnce'
import { trackFunnel } from '@/lib/metrics/trackFunnel'
import type { YearPreviewView } from '@/lib/destiny/yearReport/calendarViewTypes'
import HowMade from './HowMade'
import StretchCard from './StretchCard'
import { YearCalendarProvider } from './YearCalendarContext'
import { SealRow } from './YearHero'
import { MiniMonth, Topbar, cx, pick, sealFor } from './ui'
import styles from './yearCalendar.module.css'

export default function YearPreview({
  view,
  tz,
  serverToday,
  pay,
  ownedNote,
}: {
  view: YearPreviewView
  tz: string
  serverToday: string
  /** 구매 카드(또는 이미 산 리포트 열기). */
  pay: ReactNode
  /** 계정에 다른 리포트가 있을 때의 작은 안내. */
  ownedNote?: ReactNode
}) {
  const { lang } = view
  const L = (ko: string, en: string) => pick(lang, ko, en)
  const n = view.count
  const ny = view.newYear
  // 퍼널(성장 계획 #3) — 무료 미리보기가 보임. 같은 주소에서 다시 그려져도 한 번(이름만).
  useEffect(() => {
    trackFunnelOnce('year.preview_view', currentViewKey())
  }, [])
  return (
    <div className={styles.root} data-testid="year-preview">
      <div className={styles.app}>
        <Topbar lang={lang} year={view.year} tzName={view.tzName} />
        <YearCalendarProvider
          lang={lang}
          tz={tz}
          stamp={view.stamp}
          days={view.days}
          serverToday={serverToday}
        >
          <main>
            <section className={styles.hero} aria-labelledby="yr-headline">
              <SealRow
                seal={sealFor(lang, view.seal, view.year)}
                title={
                  lang === 'ko' ? (
                    <>
                      {`나의 ${view.year} · ${view.yearName}의 해`}{' '}
                      <span className={styles.cjk}>{view.yearKo}</span>
                    </>
                  ) : (
                    `Your ${view.year} · ${view.yearName} year`
                  )
                }
                sub={L('열기 전에 무료로 보기', 'A free look before you unlock')}
              />
              <h1 id="yr-headline">
                {n > 0 ? (
                  lang === 'ko' ? (
                    <>
                      나의 {view.year}, 사주와 내 별이 <em>{n}번</em> 만나요.
                    </>
                  ) : (
                    <>
                      Saju and your stars meet <em>{n === 1 ? 'once' : `${n} times`}</em> in your{' '}
                      {view.year}.
                    </>
                  )
                ) : (
                  L(`나의 ${view.year}을 한 달력에`, `Your ${view.year}, on one calendar`)
                )}
              </h1>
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
              <p className={styles.what}>
                {L(
                  '사주는 태어난 날로 한 해를 읽는 한국의 오래된 방법이에요. 별은 서양의 출생 차트예요. 막대 하나가 둘이 같은 삶의 쪽에 닿는 몇 주예요. 첫 막대는 아래에서 무료로 볼 수 있어요.',
                  'Saju is Korea’s old way of reading a year from your birth date. Your stars are your Western birth chart. Each bar is a few weeks when both land on the same part of your life. The first one is free below.'
                )}
              </p>
              {view.unknown ? (
                <p className={styles.limitNote} data-testid="year-preview-unknown">
                  <b>{view.unknown.title}:</b> {view.unknown.line}
                </p>
              ) : null}
            </section>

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

            <section className={styles.card} aria-labelledby="yr-newyear">
              <p className={styles.kicker}>{L('나의 해가 시작될 때', 'When your year starts')}</p>
              <h2 id="yr-newyear" className={cx(styles.h2, styles.mt6)}>
                {L(
                  `나의 사주 새해는 ${ny.dateLong} ${ny.time}이에요.`,
                  `Your Korean new year is ${ny.dateLong} at ${ny.time}.`
                )}
              </h2>
              <p className={styles.lede}>
                {L(
                  '1월 1일이 아니에요. 사주에서 해는 봄이 시작되는 입춘에 바뀌어요.',
                  'Not Jan 1. In saju the year turns at Ipchun, the first day of spring.'
                )}
                {ny.koreaDate
                  ? L(
                      ` 한국은 이미 ${ny.koreaDate}이에요.`,
                      ` In Korea it’s already ${ny.koreaDate}.`
                    )
                  : ''}
                {ny.lunarNewYear && ny.seollal && ny.lunarNewYear !== ny.seollal
                  ? L(
                      ` 음력설은 ${ny.lunarNewYear}, 한국의 설날은 ${ny.seollal}이에요.`,
                      ` Lunar New Year is ${ny.lunarNewYear}, and Korea’s Seollal is ${ny.seollal}.`
                    )
                  : ny.lunarNewYear
                    ? L(
                        ` 음력설은 ${ny.lunarNewYear}이에요.`,
                        ` Lunar New Year is ${ny.lunarNewYear}.`
                      )
                    : ''}
              </p>
              {/* 입춘 · 설날 표기는 KO 만 한글 · 한자로 — EN 은 이 화면이 이미 쓰는 영어 이름(Ipchun · Seollal). */}
              <div className={styles.tags}>
                {lang === 'ko' ? (
                  <>
                    <span className={styles.cjk}>입춘 立春</span>
                    {ny.seollal ? <span className={styles.cjk}>설날 {ny.seollal}</span> : null}
                  </>
                ) : (
                  <>
                    <span>Ipchun</span>
                    {ny.seollal ? <span>Seollal {ny.seollal}</span> : null}
                  </>
                )}
              </div>
              {view.feb ? (
                <div className={styles.minifeb}>
                  <MiniMonth month={view.feb} lang={lang} />
                  {view.feb.cells.some((c) => c.tone && c.tone !== 'lockd') ? (
                    <p className={styles.fine} style={{ marginTop: 8 }}>
                      {L(
                        '색칠한 날: 아래 무료로 보는 첫 구간',
                        'Shaded: your first stretch, free below.'
                      )}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </section>

            {view.first ? (
              <section aria-labelledby={`${view.first.anchor}-t`}>
                <p className={styles.kicker}>{L('첫 구간, 무료', 'Your first stretch, free')}</p>
                <div className={styles.stack}>
                  <StretchCard s={view.first} lang={lang} stamp={view.stamp} />
                </div>
              </section>
            ) : null}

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
                          `구간 ${view.counts.more}개가 더 달력에 있어요`,
                          `${view.counts.more} more ${view.counts.more === 1 ? 'stretch is' : 'stretches are'} on your calendar`
                        )
                      : L('나의 달력 전체가 준비돼 있어요', 'Your whole calendar is ready')}
                  </b>
                  <span>
                    {L(
                      '회색으로 칠한 주가 그 구간들이에요. 열면 각 구간의 뜻, 동그라미 칠 날, 그 이유를 볼 수 있어요.',
                      'The gray weeks are where they fall. Unlock to see what each one means, the days to circle, and why.'
                    )}
                  </span>
                </div>
              </section>
            ) : null}

            {ownedNote}
            {pay}
            {/* 성장 계획 #2 — 2027 미리보기 → 무료 달력(이달의 날). 로그인 · 크레딧 없음. */}
            <p className={styles.fine} style={{ marginTop: 28, textAlign: 'center' }}>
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
          </main>
        </YearCalendarProvider>
      </div>
    </div>
  )
}

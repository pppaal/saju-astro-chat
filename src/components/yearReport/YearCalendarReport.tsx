'use client'

/* 보관된 v3 리포트 "Your 2027 Calendar" — 시안 순서, 단 "지금" 카드는 머리 바로 아래:
   머리 → 지금 → 세 문장 → 한 장 달력 → 만나는 구간 · your call → 한 줄 → 동그라미 칠 날 →
   달마다 → 정직한 한계 → 나의 그림 + 공유 카드 → 맺음 → 전부 달력에 → 만든 방법.
   첫 화면(휴대폰 한 장)에서 5초 안에 "지금 무슨 구간이고 뭘 하면 되나"가 보이게(오너 지시) —
   이유와 사주 · 별의 세부는 카드마다 "Why …?" 한 번 누르면 나온다. */

import type { YearCalendarView } from '@/lib/destiny/yearReport/calendarViewTypes'
import AddAll from './AddAll'
import CarryCard from './CarryCard'
import DatesToCircle from './DatesToCircle'
import HowMade from './HowMade'
import MonthByMonth from './MonthByMonth'
import NextUpCard from './NextUpCard'
import ShareCard from './ShareCard'
import StretchCard from './StretchCard'
import ThreeSentences from './ThreeSentences'
import UnknownTimeCard from './UnknownTimeCard'
import WallCalendar from './WallCalendar'
import { YearCalendarProvider } from './YearCalendarContext'
import YearHero from './YearHero'
import YourCallCard from './YourCallCard'
import { WhoseYear, cx, pick } from './ui'
import styles from './yearCalendar.module.css'

export default function YearCalendarReport({
  view,
  reportId,
  tz,
  serverToday,
  now,
}: {
  view: YearCalendarView
  /** 보관된 리포트 id — .ics 버튼이 서버 라우트(주인만)에서 파일을 받는다. 없으면 기기에서 만든다. */
  reportId?: string
  /** 리포트 날짜의 tz(구매 때 보는 사람 tz) — "오늘"을 이 tz 로 고른다. */
  tz: string
  serverToday: string
  /** 테스트 · 스크린샷용 고정 시각. */
  now?: Date
}) {
  const { lang } = view
  const L = (ko: string, en: string) => pick(lang, ko, en)
  const stamp = view.files.stamp
  const n = view.counts.stretches
  return (
    <div className={styles.root} data-testid="year-calendar">
      <div className={styles.app}>
        <WhoseYear lang={lang} year={view.year} tzName={view.tzName} />
        <YearCalendarProvider
          lang={lang}
          tz={tz}
          stamp={stamp}
          reportId={reportId}
          days={view.days}
          serverToday={serverToday}
          now={now}
        >
          <div>
            <YearHero view={view} />
            <NextUpCard view={view} tz={tz} now={now} />
            <ThreeSentences lang={lang} sentences={view.sentences} />
            <WallCalendar lang={lang} year={view.year} months={view.months} />
            <section id="yr-stretches" aria-labelledby="yr-stretches-h">
              <h2 id="yr-stretches-h" className={styles.h2}>
                {n
                  ? L(
                      `두 읽기가 만나는 때: ${n}구간`,
                      `Where they meet: ${n} ${n === 1 ? 'stretch' : 'stretches'}`
                    )
                  : L('두 읽기가 만나는 때', 'Where they meet')}
              </h2>
              <p className={styles.lede}>
                {n
                  ? L(
                      '구간마다 사주와 내 별이 같은 삶의 쪽에 닿는 몇 주예요.',
                      'Each one is a few weeks when saju and your stars land on the same part of your life.'
                    )
                  : L(
                      '올해는 두 읽기가 같은 몇 주에 같은 쪽을 보는 때가 없어요.',
                      'This year the two readings don’t land on the same part of life in the same weeks.'
                    )}
              </p>
              {n ? (
                <div className={styles.stack}>
                  {view.stretches.map((s) => (
                    <StretchCard key={s.ref} s={s} lang={lang} stamp={stamp} />
                  ))}
                </div>
              ) : null}
              {view.yourCall ? (
                <>
                  <h2 className={cx(styles.h2, styles.landingGap)}>
                    {L('만나지 않는 때', 'Where they don’t')}
                  </h2>
                  <p className={styles.lede}>
                    {L(
                      '한 읽기만 바쁘거나, 둘이 다른 것을 보는 몇 주예요.',
                      'Weeks when only one reading is busy, or they look at different things.'
                    )}
                  </p>
                  <div className={styles.stack}>
                    <YourCallCard yc={view.yourCall} lang={lang} />
                  </div>
                </>
              ) : null}
            </section>
            <CarryCard carry={view.carry} lang={lang} />
            <DatesToCircle view={view} lang={lang} stamp={stamp} />
            <MonthByMonth view={view} lang={lang} />
            {view.unknown ? <UnknownTimeCard unknown={view.unknown} lang={lang} /> : null}
            <ShareCard view={view} />
            <section className={styles.endSec}>
              <p className={styles.closing}>{view.closing}</p>
            </section>
            <AddAll view={view} lang={lang} />
            <HowMade lang={lang} tzName={view.tzName} year={view.year} />
          </div>
        </YearCalendarProvider>
      </div>
    </div>
  )
}

'use client'

/* 한 파일로 전부 달력에 — 표시한 날(생일 빼고) + 모든 구간. Apple · Outlook · 컴퓨터의 Google.
   보관된 리포트면 서버 라우트 링크(?ref=all — 주인만), 아니면 기기에서 파일을 만든다. */

import { Button, buttonLook } from '@/components/site/Button'
import type { ViewLang, YearCalendarView } from '@/lib/destiny/yearReport/calendarViewTypes'
import { useYearCalendar } from './YearCalendarContext'
import { PenMark, downloadIcs, pick } from './ui'
import styles from './yearCalendar.module.css'

export default function AddAll({
  view,
  lang,
}: {
  view: Pick<YearCalendarView, 'files' | 'counts'>
  lang: ViewLang
}) {
  const { icsHref } = useYearCalendar()
  const L = (ko: string, en: string) => pick(lang, ko, en)
  const { files, counts } = view
  const meet = counts.stretches
  const calls = counts.calls
  const daysPart = files.birthdayLeftOut
    ? L(
        `표시한 날 ${counts.days}개 중 ${counts.daysInFiles}개(생일은 빼서 파일에 출생 정보가 없어요)`,
        `${counts.daysInFiles} of your ${counts.days} marked days (all but your birthday, so the file carries no birth data)`
      )
    : L(
        `표시한 날 ${counts.days}개 전부(파일에 출생 정보가 없어요)`,
        `all ${counts.days} marked days (it carries no birth data)`
      )
  const stretchPart = L(
    `구간 ${counts.stretchesInFiles}개 전부(만나는 구간 ${meet}개, 내가 정하는 구간 ${calls}개)`,
    `all ${counts.stretchesInFiles} stretches: ${meet} where they meet, ${calls} your call`
  )
  return (
    <section className={styles.addall} id="yr-addall" aria-labelledby="yr-addall-h">
      <h2 id="yr-addall-h" className={styles.h2}>
        {L('전부 내 달력에 넣기', 'Put it all in your calendar')}
      </h2>
      <p>
        {L(
          `파일 하나에 ${daysPart}과 ${stretchPart}가 들어 있어요. Apple 캘린더와 Outlook에서 열리고, Google 캘린더는 컴퓨터에서 가져올 수 있어요.`,
          `One file with ${daysPart} and ${stretchPart}. It opens in Apple Calendar and Outlook, and in Google Calendar on a computer.`
        )}
      </p>
      <p>
        {L(
          '휴대폰의 Google 캘린더라면 날짜마다 있는 Google 버튼을 쓰세요.',
          'On a phone with Google Calendar, use the Google button on each date instead.'
        )}
      </p>
      {icsHref ? (
        // 파일을 받는 서버 주소 — 앱 안 이동(next/link)이 아니라 보통 링크.
        <a className={buttonLook({})} href={icsHref('all')}>
          <PenMark id="add" className={styles.mark} />
          {L('날짜 전부 받기 (.ics)', 'Download all dates (.ics)')}
        </a>
      ) : (
        <Button onClick={() => downloadIcs(files.all, files.stamp, files.name)}>
          <PenMark id="add" className={styles.mark} />
          {L('날짜 전부 받기 (.ics)', 'Download all dates (.ics)')}
        </Button>
      )}
    </section>
  )
}

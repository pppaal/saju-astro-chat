'use client'

/* /2027 — 출생 입력이 없을 때의 첫 화면과, 미리보기 계산 실패 화면.
   예전엔 첫 화면이 공용 생년 모달뿐이라 '2027'·무료 미리보기·가격이 모달 뒤에 가려졌고, 닫기(Cancel)를
   누르면 홈으로 튕겨 나갔다. 계산이 실패하면 문장 하나만 남아 다시 해 보거나 정보를 고칠 길이 없었다
   (FX-07). 이제:
     - landing: 무엇을 받는지 · 무료로 보는 것 · 전체 달력과 가격(기존 값 그대로)을 먼저 보여 주고,
       버튼으로 생년 입력 폼을 연다. 닫으면 폼만 닫히고 이 화면에 남는다. 이 기기에 저장된 정보가 있으면
       한 번 눌러 그 정보로 바로 보고(자동 이동은 하지 않는다 — 지난번 실패한 주소로 다시 끌려가지 않게),
       다른 정보로 볼 수도 있다.
     - error: 같은 안내에 '다시 시도'(서버 다시 계산)와 '생년 정보 고치기'(저장된 값으로 채운 폼)를 단다.
   가격·크레딧·구매 흐름은 건드리지 않는다 — 가격은 표시만(YEAR_REPORT_PRICE_CREDITS), 구매는 미리보기
   화면의 기존 UnlockYearReport 그대로. */

import { useEffect, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import BirthInfoModal from '@/app/(main)/components/BirthInfoModal'
import {
  buildReportBirthQuery,
  getStoredBirthInfo,
  type StoredBirthInfo,
} from '@/app/(main)/birthInfoStorage'
import { siteFonts } from '@/components/site/fonts'
import { Button } from '@/components/site/Button'
import { CheckMark } from '@/components/site/icons'
import { InkArt } from '@/components/site/InkArt'
import { TwelveFaces } from '@/components/twoReports/TwelveFaces'
import { WhoseYear, cx, pick } from '@/components/yearReport/ui'
import styles from '@/components/yearReport/yearCalendar.module.css'
import { deviceTimeZone } from '@/lib/datetime/dayBasisShared'
import { cityZoneOrNull, newYearClockIn } from '@/lib/destiny/yearReport/newYearClock'
import paperWindow from './paperWindow.module.css'
import { ipchunLine, yearLandingCopy } from './yearLandingCopy'
import { yearReportLandingCopy } from './yearReportCopy'
import { currentViewKey, trackFunnelOnce } from '@/lib/metrics/funnelOnce'

type Lang = 'ko' | 'en'

export default function YearLanding({
  lang,
  year,
  price,
  signedIn,
  newYear,
  mode = 'landing',
  report = false,
}: {
  lang: Lang
  year: number
  /** 전체 달력 가격(크레딧) — 표시만. 값은 서버의 YEAR_REPORT_PRICE_CREDITS. */
  price: number
  /** 서버가 비로그인으로 판정했으면 false — 폼이 로그인 전용 목록 fetch(401)를 건너뛴다. 모르면 생략. */
  signedIn?: boolean
  /**
   * 사주 새해(입춘) 순간(UTC, 엔진 — 출생 정보 없음)과 서버가 짐작한 보는 사람 존(dp_tz 쿠키 → IP 존 →
   * 기본 존). 서버 존으로 먼저 그리고(하이드레이션이 어긋나지 않게), 마운트 뒤 기기 존으로 바꾼다.
   */
  newYear?: { utc: string; serverZone: string } | null
  mode?: 'landing' | 'error'
  /** The new yearly report is on sale (TWO_REPORTS): its words, and the twelve faces in place of the goat. */
  report?: boolean
}) {
  const router = useRouter()
  const L = (ko: string, en: string) => pick(lang, ko, en)
  const news = report ? yearReportLandingCopy(lang, year, price) : null
  const copy = news ?? yearLandingCopy(lang, year, price)
  const [formOpen, setFormOpen] = useState(false)
  // 이 기기에 저장된 출생 정보 — 마운트 뒤에만 읽는다(서버 렌더와 어긋나지 않게).
  const [stored, setStored] = useState<StoredBirthInfo | null>(null)
  const [going, setGoing] = useState(false)
  const [retrying, startRetry] = useTransition()
  // 입춘 한 줄의 존 — 서버 존으로 시작해 마운트 뒤 기기 존(Intl)으로. 기기 존을 못 읽거나 모르는 존이면 서버 존.
  const [zone, setZone] = useState(newYear?.serverZone ?? null)
  const clock =
    newYear && zone
      ? (newYearClockIn(newYear.utc, zone, lang) ??
        newYearClockIn(newYear.utc, newYear.serverZone, lang))
      : null
  const ny = clock ? ipchunLine(lang, clock) : null

  useEffect(() => {
    const info = getStoredBirthInfo()
    if (info?.birthDate) setStored(info)
  }, [])

  useEffect(() => {
    if (!newYear) return
    const device = cityZoneOrNull(deviceTimeZone())
    if (device && device !== newYear.serverZone) setZone(device)
  }, [newYear, lang])

  // 퍼널(성장 계획 #3) — 생일 폼이 보임(이름만, 출생 정보 없음). 달력 폼(calendar.form_view)과 같이
  // 한 화면에 한 번 — 닫았다 다시 열거나 같은 탭에서 다시 와도 또 세지 않는다(funnelOnce).
  useEffect(() => {
    if (formOpen) trackFunnelOnce('year.form_view', currentViewKey())
  }, [formOpen])

  const openPreview = (info: StoredBirthInfo) => {
    setFormOpen(false)
    setGoing(true)
    router.push(`/2027?${buildReportBirthQuery(info, lang)}`)
  }

  const storedLabel = stored
    ? stored.name?.trim()
      ? L(`${stored.name.trim()} 정보로 보기`, `Continue as ${stored.name.trim()}`)
      : L(`${stored.birthDate} 생일로 보기`, `Continue with ${stored.birthDate}`)
    : null

  // 생년월일 창은 .root 밖에 둔다 — .root 의 제목 · 문단 규칙이 창까지 덮지 않게.
  return (
    <>
      <div className={styles.root} data-testid={mode === 'error' ? 'year-error' : 'year-landing'}>
        <div className={cx(styles.app, news && styles.wholeWords)}>
          {news ? null : <WhoseYear lang={lang} year={year} />}
          <div>
            {mode === 'error' && (
              <section aria-labelledby="yr-error" role="alert">
                <h1 id="yr-error" className={styles.status}>
                  {L(
                    `지금은 ${year} 미리보기를 계산하지 못했어요.`,
                    `We couldn’t compute your ${year} preview just now.`
                  )}
                </h1>
                <p className={styles.what}>
                  {L(
                    '잠시 뒤 다시 해 보거나, 생년 정보를 확인해 주세요. 크레딧은 쓰이지 않았어요.',
                    'Try again in a moment, or check your birth details. No credits were used.'
                  )}
                </p>
                <div className={styles.statusLinks}>
                  <Button onClick={() => startRetry(() => router.refresh())} disabled={retrying}>
                    {retrying
                      ? L('다시 계산하는 중…', 'Trying again…')
                      : L('다시 시도', 'Try again')}
                  </Button>
                  <Button kind="second" onClick={() => setFormOpen(true)}>
                    {L('생년 정보 고치기', 'Edit birth info')}
                  </Button>
                </div>
              </section>
            )}

            {mode === 'landing' && (
              <section
                className={cx(styles.hero, news ? styles.withFaces : styles.withArt)}
                aria-labelledby="yr-landing"
              >
                {news ? (
                  <TwelveFaces label={news.facesAlt} />
                ) : (
                  <span className={styles.goat}>
                    <InkArt name="goat" height={232} first />
                  </span>
                )}
                <div>
                  <p className={styles.kicker}>{copy.kicker}</p>
                  <h1 id="yr-landing">{copy.headline}</h1>
                  <p className={styles.what}>{copy.what}</p>
                  {ny ? (
                    <p className={styles.landingIpchun} data-testid="year-landing-ipchun">
                      {ny.before}
                      <b>{ny.when}</b>
                      {ny.after} <span>{ny.note}</span>
                    </p>
                  ) : null}
                  <div className={styles.landingCta}>
                    {stored && storedLabel ? (
                      <>
                        <Button onClick={() => openPreview(stored)} disabled={going}>
                          {going ? L('여는 중…', 'Opening…') : storedLabel}
                        </Button>
                        <Button kind="second" onClick={() => setFormOpen(true)}>
                          {L('다른 생년 정보로 보기', 'Use different birth info')}
                        </Button>
                      </>
                    ) : (
                      <Button onClick={() => setFormOpen(true)} disabled={going}>
                        {going ? L('여는 중…', 'Opening…') : copy.cta}
                      </Button>
                    )}
                    <p className={styles.fine}>{copy.ctaNote}</p>
                    {news ? <p className={styles.fine}>{news.others}</p> : null}
                  </div>
                </div>
              </section>
            )}

            <section className={`${styles.card} ${styles.landingGap}`} aria-labelledby="yr-free">
              <p className={styles.kicker} id="yr-free">
                {copy.freeTitle}
              </p>
              <ul className={styles.landingList}>
                {copy.free.map((t) => (
                  <li key={t}>
                    <CheckMark />
                    <span>{t}</span>
                  </li>
                ))}
              </ul>
            </section>

            <section className={`${styles.pay} ${styles.landingGap}`} aria-labelledby="yr-full">
              <h2 id="yr-full">{copy.fullTitle}</h2>
              <ul>
                {copy.full.map((t) => (
                  <li key={t}>
                    <CheckMark />
                    <span>{t}</span>
                  </li>
                ))}
              </ul>
              <p className={styles.landingPrice}>{copy.price}</p>
              {copy.priceCover ? (
                <p className={styles.payCover} data-testid="year-price-cover">
                  {copy.priceCover}
                </p>
              ) : null}
              <p className={styles.fine}>{copy.priceNote}</p>
            </section>
          </div>
        </div>
      </div>

      <div className={`${siteFonts} ${paperWindow.paper}`}>
        <BirthInfoModal
          open={formOpen}
          initial={null}
          locale={lang}
          onClose={() => setFormOpen(false)}
          onSaved={openPreview}
          title={copy.formTitle}
          submitLabel={copy.formSubmit}
          signedIn={signedIn}
        />
      </div>
    </>
  )
}

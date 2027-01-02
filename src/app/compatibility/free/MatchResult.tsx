'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { Bar, MatchBars } from '@/components/compatibility/MatchBars'
import {
  ShareCompatibilityButton,
  type CompatShareData,
} from '@/components/compatibility/ShareCompatibilityButton'
import { Accordion } from '@/components/site/Accordion'
import { Button, buttonLook } from '@/components/site/Button'
import { InkArt, type InkArtName } from '@/components/site/InkArt'
import type { SiteLocale } from '@/components/site/links'
import { NextCard, useNextCard } from '@/components/site/NextCard'
import { Section } from '@/components/site/Section'
import site from '@/components/site/site.module.css'
import { SmartLink } from '@/components/site/SmartLink'
import { compatVerdictText, compatVerdictTotal } from '@/lib/compatibility/compatBandVerdict'
import type { CompatReport } from '@/lib/compatibility/compatReport'
import {
  buildFreeCompatNarrative,
  freeCompatShareCopy,
} from '@/lib/compatibility/freeReport/buildNarrative'
import type { FreeReportTheme } from '@/lib/compatibility/freeReport/types'
import { trackFunnel } from '@/lib/metrics/trackFunnel'
import type { CompatInviter } from '@/lib/tarot/shareLink'
import styles from './free.module.css'
import { MATCH_WORDS } from './words'

const THEME_ART: Record<string, InkArtName> = {
  spark: 'flame',
  sex: 'moon',
  talk: 'cups',
  love: 'rose',
  friction: 'sword',
  life: 'lantern',
  money: 'coin',
  future: 'rings',
}

interface MatchResultProps {
  report: CompatReport
  headlineReason: string | null
  labelA: string
  labelB: string
  locale: SiteLocale
  /** What we had to guess or leave out, because a field was empty (missingDetails). */
  missing: string[]
  onAddMissing: () => void
  /** The couple counselor, with both people along (counselorHandoff). */
  counselorHref: string
  cameFromInvite: boolean
  inviter?: CompatInviter
  /** The button that invites a friend to the site. */
  invite: ReactNode
  onReset: () => void
}

/** The free reading of two birthdays: the score and why, one question after the other, then the ways on. */
export function MatchResult({
  report,
  headlineReason,
  labelA,
  labelB,
  locale,
  missing,
  onAddMissing,
  counselorHref,
  cameFromInvite,
  inviter,
  invite,
  onReset,
}: MatchResultProps) {
  const words = MATCH_WORDS[locale]
  const pair = useRef<HTMLHeadingElement>(null)
  const view = buildFreeCompatNarrative(report, { labelA, labelB, lang: locale })
  const { overallScore, scoreDrivers, verdict } = view
  // While the year report is closed, the server never answers with the card that leads there.
  const { card, watch, press } = useNextCard('couple', locale, {
    couple: counselorHref,
    year: '/2027',
  })
  const toCounselor = () => trackFunnel('compat_free.counselor_cta')

  // 퍼널 — 결과 화면 노출(폼이 아니라 풀이가 실제로 렌더된 시점). 한 번만 전송.
  useEffect(() => {
    trackFunnel('compat_free.report_viewed')
  }, [])

  // The button that brought us here stood far down the form: begin at the top of the reading.
  useEffect(() => {
    pair.current?.focus()
  }, [])

  // 공유카드 자극적 카피 — 점수·톤 기반 결정적 등급 + 헤드라인(강조구). 한 번만 계산.
  const shareCopy =
    overallScore != null
      ? freeCompatShareCopy(report, locale, overallScore, verdict?.tone ?? 'neutral')
      : null
  const shareData: CompatShareData = {
    isKo: locale === 'ko',
    nameA: labelA,
    nameB: labelB,
    // crossVerdict 가 없는 리포트(사주 cross·별자리 aspect 둘 다 없음)도 공유
    // 가능해야 한다 — 빈 verdict 는 공유 API zod(min1)에서 400 으로 막혀 바이럴
    // 루프가 조용히 끊겼다. 신호 없을 때만 중립 한 줄로 폴백.
    verdict: verdict?.text || words.even,
    verdictTone: verdict?.tone || 'neutral',
    headline: headlineReason || '',
    score: overallScore,
    grade: shareCopy?.grade ?? view.overallGrade,
    punch: shareCopy?.punch ?? null,
    accent: shareCopy?.accent ?? null,
    // 상위 테마 점수 칩 — 마찰 제외, 점수 높은 3개(끌림 88 · 케미 82 · 소통 79).
    chips: view.themes
      .filter((th) => th.id !== 'friction' && typeof th.score === 'number')
      .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
      .slice(0, 3)
      .map((th) => ({ label: th.scoreCaption ?? '', value: th.score as number })),
  }

  // 판정 말은 헤드라인 총점과 같은 점수로 쓴다(FX-04). 막대는 엔진 값 그대로.
  const total = compatVerdictTotal(overallScore, report.band)

  const listed = (drivers: { label: string; score: number }[]) =>
    drivers.map((d) => `${d.label} ${d.score}`).join(', ')

  return (
    <div className={styles.result}>
      <h2 ref={pair} tabIndex={-1} className={`${site.h2} ${styles.pair}`}>
        {words.pair(labelA, labelB)}
      </h2>

      {overallScore != null && (
        <div className={styles.score}>
          <span className={`${site.h1} ${styles.number}`}>{overallScore}</span>
          <div>
            <p>{words.score}</p>
            <p className={styles.grade}>{view.overallGrade}</p>
            <p className={styles.of}>{words.of}</p>
          </div>
        </div>
      )}

      {/* 점수 "왜" — 무엇이 점수를 올리고 내렸는지. */}
      {scoreDrivers && (
        <p>
          {words.lifted(listed(scoreDrivers.lifts))}
          {scoreDrivers.weighs.length > 0 && ` ${words.weighed(listed(scoreDrivers.weighs))}`}
        </p>
      )}

      <p>{view.intro}</p>

      {/* 비운 칸(시각 · 도시 · 성별) — 무엇을 짐작하거나 뺐는지, 그리고 채우러 돌아가는 길. */}
      {missing.length > 0 && (
        <section aria-labelledby="compat-missing" className={site.card}>
          <h3 id="compat-missing" className={site.h3}>
            {words.missing.title}
          </h3>
          <div className={`${site.cardBody} ${styles.missing}`}>
            <ul>
              {missing.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            <p>{words.missing.text}</p>
            <Button kind="second" onClick={onAddMissing}>
              {words.missing.button}
            </Button>
          </div>
        </section>
      )}

      {total != null && (
        <Section title={compatVerdictText(total, locale)}>
          {verdict && (
            <>
              <p className={styles.hook}>{verdict.text}</p>
              <p>{verdict.expansion}</p>
            </>
          )}
          <MatchBars band={report.band} locale={locale} />
        </Section>
      )}

      {view.themes.length > 0 && (
        <Section title={words.themes} lead={words.themesLead(view.themes.length)}>
          {view.themes.map((theme) => (
            <Theme key={theme.id} theme={theme} more={words.more} />
          ))}
        </Section>
      )}

      {view.glossary.length > 0 && (
        <Accordion
          items={[
            {
              title: words.glossary,
              art: 'book',
              body: (
                <dl className={styles.terms}>
                  {view.glossary.map(({ term, body }) => (
                    <div key={term}>
                      <dt>{term}</dt>
                      <dd>{body}</dd>
                    </div>
                  ))}
                </dl>
              ),
            },
          ]}
        />
      )}

      {/* 공유 — 바이럴 루프. 초대(?invite=)로 들어온 사람에겐 "초대한 사람에게 결과 되돌려
          보내기"로 프레이밍 — 같은 채널(카톡 등)로 루프가 A에게 되돌아가 K가 배가된다. */}
      <Section
        title={cameFromInvite ? words.sendBack.title(labelA) : words.share.title}
        lead={cameFromInvite ? words.sendBack.text(labelA) : words.share.text}
      >
        <div className={styles.send}>
          {/* 이름이 비면 카드가 "A · B" 로 나가 남 얘기처럼 보인다. */}
          {(labelA === 'A' || labelB === 'B') && <p className={styles.note}>{words.share.names}</p>}
          <ShareCompatibilityButton data={shareData} inviter={inviter} />
          {invite}
        </div>
      </Section>

      {/* 깊은 해석(처방·시기·1:1)은 유료 궁합 상담사. */}
      {card ? (
        <NextCard
          card={card}
          watch={watch}
          press={press}
          onPress={(goal) => goal === 'couple' && toCounselor()}
        />
      ) : (
        <section ref={watch} aria-labelledby="compat-ask" className={site.card}>
          <h2 id="compat-ask" className={site.h3}>
            {words.ask.title}
          </h2>
          <div className={site.cardBody}>
            <p>{view.closing}</p>
            <SmartLink
              href={counselorHref}
              // 생년 정보가 실린 링크 — 화면에 보인다고 미리 요청(prefetch)하지 않는다.
              prefetch={false}
              className={buttonLook({})}
              onClick={() => {
                toCounselor()
                press()
              }}
            >
              {words.ask.button}
            </SmartLink>
          </div>
        </section>
      )}

      <div className={styles.again}>
        {/* The card leads to the year: the way to the counselor stays on the page, small. */}
        {card?.goal === 'year' && (
          <p>
            <SmartLink
              href={counselorHref}
              prefetch={false}
              className={buttonLook({ kind: 'quiet' })}
              onClick={toCounselor}
            >
              {words.ask.button}
            </SmartLink>
          </p>
        )}
        <Button kind="quiet" onClick={onReset}>
          {words.again}
        </Button>
      </div>
    </div>
  )
}

/** One question people really ask, with a short answer first. What comes after two paragraphs folds away. */
function Theme({ theme, more }: { theme: FreeReportTheme; more: (count: number) => string }) {
  const rest = theme.paragraphs.slice(2)
  return (
    <article className={styles.theme}>
      <div className={styles.themeHead}>
        {THEME_ART[theme.id] && <InkArt name={THEME_ART[theme.id]} height={44} />}
        <h3 className={site.h3}>{theme.title}</h3>
      </div>
      {typeof theme.score === 'number' && (
        <div>
          <p className={styles.partHead}>
            <span>{theme.scoreCaption}</span>
            <span className={styles.value}>{theme.score}</span>
          </p>
          <Bar value={theme.score} />
        </div>
      )}
      {theme.hook && <p className={styles.hook}>{theme.hook}</p>}
      {theme.paragraphs.slice(0, 2).map((line) => (
        <p key={line}>{line}</p>
      ))}
      {rest.length > 0 && (
        <details className={styles.more}>
          <summary>{more(rest.length)}</summary>
          {rest.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </details>
      )}
    </article>
  )
}

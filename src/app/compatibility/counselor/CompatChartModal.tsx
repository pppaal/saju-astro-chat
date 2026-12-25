'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { MatchBars } from '@/components/compatibility/MatchBars'
import { TermList } from '@/components/personal/TermList'
import { ToneMark } from '@/components/report/paper/ToneMark'
import { REPORT_WORDS } from '@/components/report/paper/words'
import { Accordion } from '@/components/site/Accordion'
import { Button } from '@/components/site/Button'
import { Dialog } from '@/components/site/Dialog'
import type { SiteLocale } from '@/components/site/links'
import { Loading } from '@/components/site/Loading'
import site from '@/components/site/site.module.css'
import { compatVerdictText, compatVerdictTotal } from '@/lib/compatibility/compatBandVerdict'
import {
  dayMasterRelationText,
  elLabel,
  sibsinLabel,
  spouseFeeling,
  tagLabel,
} from '@/lib/compatibility/compatChartLabels'
import type { CompatReport } from '@/lib/compatibility/compatReport'
import type { SajuPillarInput } from '@/lib/compatibility/sajuSynastryFormatter'
import { capital } from '@/lib/report/facts/labels'
import { generateChartSummary } from '@/lib/report/local-report-generator'
import styles from './coupleChart.module.css'
import { COUPLE_CHART_WORDS, PILLAR_KEY, strongestArea, tieText } from './coupleChartWords'
import { CoupleElements } from './CoupleElements'
import { CouplePillars } from './CouplePillars'
import { CoupleWheel, type Sky } from './CoupleWheel'

/**
 * 궁합 차트 모달 — 두 사람 차트를 따로 쌓지 않고 하나로 합쳐 보여준다.
 *   1) 판정과 막대, 사주 관계
 *   2) 사주: 본질, 각자의 여덟 글자, 오행을 같은 척도로
 *   3) 별자리: 한 황도 위에 두 사람 행성을 겹쳐 그림
 *
 * 입력은 compat 페이지가 들고 있는 raw API 응답:
 *   personNSaju  = /api/saju 응답   { data: { yearPillar… fiveElements… } }
 *   personNAstro = /api/astrology   { data: { chartData: { planets, ascendant } } }
 * 차트 컴포넌트는 unwrap된 안쪽 객체를 기대하므로 여기서 풀어준다.
 */

interface CompatChartModalProps {
  open: boolean
  onClose: () => void
  person1Saju?: Record<string, unknown> | null
  person2Saju?: Record<string, unknown> | null
  person1Astro?: Record<string, unknown> | null
  person2Astro?: Record<string, unknown> | null
  /** 출생 시각 미상 — true 면 그 사람 시주(時)를 차트 cross 에서 제외(상담사와 동일). */
  timeUnknownA?: boolean
  timeUnknownB?: boolean
  /**
   * 출생 도시 미상(좌표 없이 타임존 기준점으로 계산) — 그 사람의 ASC·MC·하우스 오버레이를
   * 시너스트리 뷰에서 뺀다(상담사와 같은 placeMask 규칙, 재감사 CS-2).
   */
  cityUnknownA?: boolean
  cityUnknownB?: boolean
  nameA?: string
  nameB?: string
  /** 배우자성 판정용 성별(남=재성이 처, 여=관성이 부). 서버가 정규화한다. */
  genderA?: string
  genderB?: string
  lang?: SiteLocale
}

function unwrapSaju(raw: unknown): Record<string, unknown> | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const r = raw as Record<string, unknown>
  return (r.data as Record<string, unknown>) ?? r
}

function unwrapAstro(raw: unknown): Record<string, unknown> | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const r = raw as Record<string, unknown>
  const data = (r.data as Record<string, unknown>) ?? r
  return (
    (data.chartData as Record<string, unknown>) ?? (r.chartData as Record<string, unknown>) ?? data
  )
}

// unwrap된 saju → computeSajuSynastryFacts 가 받는 {stem,branch}[] (년·월·일·시).
// 일주(index 2)는 필수 — 없으면 facts 계산을 건너뛴다.
function sajuToPillars(saju: Record<string, unknown> | undefined): SajuPillarInput[] | null {
  if (!saju) return null
  const pillars = (saju.pillars as Record<string, unknown> | undefined) ?? undefined
  const cell = (p: unknown): SajuPillarInput => {
    const o = (p ?? {}) as Record<string, unknown>
    const hs = (o.heavenlyStem ?? {}) as Record<string, unknown>
    const eb = (o.earthlyBranch ?? {}) as Record<string, unknown>
    return { stem: String(hs.name ?? ''), branch: String(eb.name ?? '') }
  }
  const out = [
    cell(saju.yearPillar ?? pillars?.year),
    cell(saju.monthPillar ?? pillars?.month),
    cell(saju.dayPillar ?? pillars?.day),
    cell(saju.timePillar ?? saju.hourPillar ?? pillars?.time),
  ]
  if (!out[2].stem || !out[2].branch) return null
  return out
}

/** Linked rings for a pull, rings apart for a clash. The words beside it say the same. */
const MARK = {
  bond: 'resonant',
  harmony: 'resonant',
  clash: 'tension',
  tension: 'tension',
  friction: 'tension',
} as const
const markOf = (tone: string) => MARK[tone as keyof typeof MARK] ?? 'neutral'

function Part({ title, lead, children }: { title: string; lead?: string; children: ReactNode }) {
  return (
    <section className={styles.part}>
      <h3 className={site.h3}>{title}</h3>
      {lead && <p>{lead}</p>}
      {children}
    </section>
  )
}

export function CompatChartModal(props: CompatChartModalProps) {
  return props.open ? <CoupleChartWindow {...props} /> : null
}

function CoupleChartWindow({
  onClose,
  person1Saju,
  person2Saju,
  person1Astro,
  person2Astro,
  timeUnknownA = false,
  timeUnknownB = false,
  cityUnknownA = false,
  cityUnknownB = false,
  nameA = '',
  nameB = '',
  genderA,
  genderB,
  lang = 'ko',
}: CompatChartModalProps) {
  // 계산은 서버(/api/compatibility/report)에서 — 시너스트리·사주 cross·점수
  // 로직을 클라 번들에서 빼 엣지(IP)를 보호한다. 차트는 결과만 받아 그린다.
  const [report, setReport] = useState<CompatReport | null>(null)
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    let cancelled = false
    setReport(null)
    setLoading(true)
    const body = {
      astroA: unwrapAstro(person1Astro) ?? null,
      astroB: unwrapAstro(person2Astro) ?? null,
      pillarsA: sajuToPillars(unwrapSaju(person1Saju)),
      pillarsB: sajuToPillars(unwrapSaju(person2Saju)),
      timeUnknownA,
      timeUnknownB,
      cityUnknownA,
      cityUnknownB,
      genderA,
      genderB,
      lang,
    }
    fetch('/api/compatibility/report', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Token': process.env.NEXT_PUBLIC_API_TOKEN || '',
      },
      body: JSON.stringify(body),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { data?: CompatReport } | null) => {
        if (!cancelled) setReport(d?.data ?? null)
      })
      .catch(() => {
        if (!cancelled) setReport(null)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [
    person1Saju,
    person2Saju,
    person1Astro,
    person2Astro,
    timeUnknownA,
    timeUnknownB,
    cityUnknownA,
    cityUnknownB,
    genderA,
    genderB,
    lang,
  ])

  const words = COUPLE_CHART_WORDS[lang]
  const isKo = lang === 'ko'
  const labelA = nameA || 'A'
  const labelB = nameB || 'B'
  const people = [
    {
      id: 'couple-a',
      name: labelA,
      saju: unwrapSaju(person1Saju),
      astro: unwrapAstro(person1Astro),
      noTime: timeUnknownA,
    },
    {
      id: 'couple-b',
      name: labelB,
      saju: unwrapSaju(person2Saju),
      astro: unwrapAstro(person2Astro),
      noTime: timeUnknownB,
    },
  ]
  const [a, b] = people
  const lines = people.flatMap(({ id, name, saju, astro, noTime }) => {
    const text = saju && generateChartSummary(saju, astro, lang, { timeUnknown: noTime })
    return text ? [{ id, name, text }] : []
  })

  // 서버 리포트에서 — 시너스트리 뷰·일간·배우자성·밴드 (계산은 서버).
  const stars = report?.synView ?? null
  const dayMaster = report?.dayMaster ?? null
  // 같은 사람이 같은 배우자성으로 여러 글자에 서면 한 번만 — 서버가 일주부터 내려 주므로 첫 줄이 가장 강하다.
  const spouses = (report?.spouseStars ?? [])
    .filter(
      (star, i, all) =>
        all.findIndex(({ from, sibsin }) => from === star.from && sibsin === star.sibsin) === i
    )
    .map((star) => ({
      ...star,
      feeling: spouseFeeling(star.sibsin, star.role, isKo),
      who: star.from === 'A' ? labelA : labelB,
      other: star.from === 'A' ? labelB : labelA,
    }))
  // 판정 총점 = 무료 궁합 페이지 큰 숫자와 같은 headlineScore — 페이지·팝업·상담이 한 판정.
  const total = compatVerdictTotal(report?.headlineScore, report?.band)
  // 일주 관여 우선 상위 6.
  const ties = (report?.pillarRelations ?? [])
    .slice()
    .sort((x, y) => Number(y.isDayInvolved) - Number(x.isDayInvolved))
    .slice(0, 6)
  const contact = ({ a: from, b: to }: { a: string; b: string }) =>
    words.contact(labelA, from, labelB, to)
  // 답 먼저 — 일주 배우자성(가장 강한 정통 신호)이 있으면 그걸, 없으면 가장 강한 어스펙트를.
  const strongest = stars?.aspects[0]
  const reason = spouses[0]?.isDayPillar
    ? words.seatLead(spouses[0].who, spouses[0].other, spouses[0].feeling)
    : strongest
      ? isKo
        ? words.aspectLead(
            `${labelA}의 ${strongest.a}`,
            `${labelB}의 ${strongest.b}`,
            strongest.label,
            strongest.strength
          )
        : words.aspectLead(
            `${labelA}’s ${strongest.a}`,
            `${labelB}’s ${strongest.b}`,
            strongest.label,
            strongest.strength
          )
      : null
  const areas = stars
    ? [
        { id: 'a', from: labelA, to: labelB, rows: stars.overlaysAtoB },
        { id: 'b', from: labelB, to: labelA, rows: stars.overlaysBtoA },
      ].filter(({ rows }) => rows.length > 0)
    : []
  const noHour = people.some(({ saju }) => saju && !sajuToPillars(saju)?.[3].stem)

  return (
    <Dialog
      title={words.title}
      text={words.lead}
      cross={words.close}
      wide
      onClose={onClose}
      actions={
        <Button kind="second" onClick={onClose}>
          {words.close}
        </Button>
      }
    >
      <div className={styles.top}>
        {loading ? (
          <Loading locale={lang} label={words.loading} />
        ) : !report ? (
          <p role="status">{words.failed}</p>
        ) : (
          <>
            {total !== null && (
              <p className={styles.verdict}>
                <strong>{compatVerdictText(total, lang)}</strong>
              </p>
            )}
            {/* 동·서 교차 종합 — 사주와 별자리가 한 방향인지 먼저(목록보다 위) */}
            {report.crossVerdict && <p>{report.crossVerdict.text}</p>}
            {reason && <p>{reason}</p>}
            <MatchBars band={report.band} locale={lang} />
            {total !== null && <p className={styles.note}>{words.barsNote}</p>}
          </>
        )}
      </div>

      {lines.length > 0 && (
        <Part title={words.each}>
          <div className={styles.columns}>
            {lines.map(({ id, name, text }) => (
              <div key={id}>
                <h4>{name}</h4>
                <p>{text}</p>
              </div>
            ))}
          </div>
        </Part>
      )}

      {ties.length > 0 && (
        <Part title={words.ties}>
          <TermList
            items={ties.map(({ aPillar, bPillar, aChar, bChar, tags, tone }, i) => ({
              key: `${aPillar} ${bPillar} ${aChar} ${bChar} ${i}`,
              term:
                aPillar === bPillar
                  ? words.bothPillars(PILLAR_KEY[aPillar])
                  : words.twoPillars(labelA, PILLAR_KEY[aPillar], labelB, PILLAR_KEY[bPillar]),
              note: (
                <span className={styles.tie}>
                  <ToneMark tone={markOf(tone)} />
                  {tags.map((tag) => tagLabel(tag, isKo)).join(', ')}
                </span>
              ),
              text: tieText(tags, lang),
            }))}
          />
        </Part>
      )}

      <Part title={words.saju.title} lead={words.saju.lead}>
        {/* 사주 궁합 핵심 — 상담사와 같은 computeSajuSynastryFacts 결과.
            일간 관계 + 배우자성(가장 강한 정통 신호). */}
        {dayMaster && (
          <>
            <h4>{words.natures}</h4>
            <p>
              {words.natureLine(
                { name: labelA, element: `${elLabel(dayMaster.aEl, isKo)} (${dayMaster.aStem})` },
                { name: labelB, element: `${elLabel(dayMaster.bEl, isKo)} (${dayMaster.bStem})` }
              )}{' '}
              {capital(
                dayMasterRelationText(dayMaster.relation, dayMaster.aEl, dayMaster.bEl, isKo)
              )}
              .
            </p>
            <TermList
              items={spouses.map(
                ({ from, pillar, source, char, sibsin, feeling, who, other, isDayPillar }) => ({
                  key: `${from} ${pillar} ${source} ${char}`,
                  term: words.spouse(who, other),
                  note: [isDayPillar && words.seat, sibsinLabel(sibsin, isKo)]
                    .filter(Boolean)
                    .join(', '),
                  text: words.comes(other, sibsin, feeling),
                })
              )}
            />
          </>
        )}
        <h4>{words.elements.title}</h4>
        <CoupleElements sajuA={a.saju} sajuB={b.saju} nameA={labelA} nameB={labelB} locale={lang} />
        {/* 각자 원국은 "둘 사이" 다음 — 펼쳐 보는 근거 자료. */}
        <Accordion
          items={people.map(({ id, name, saju }) => ({
            id,
            title: words.pillars(name),
            body: <CouplePillars saju={saju} locale={lang} />,
          }))}
        />
        {noHour && <p className={styles.note}>{REPORT_WORDS[lang].pillars.noHour}</p>}
      </Part>

      <Part title={words.stars.title} lead={words.stars.lead}>
        <CoupleWheel
          astroA={a.astro as Sky | undefined}
          astroB={b.astro as Sky | undefined}
          nameA={labelA}
          nameB={labelB}
          timeUnknownA={timeUnknownA}
          timeUnknownB={timeUnknownB}
          cityUnknownA={cityUnknownA}
          cityUnknownB={cityUnknownB}
          aspects={stars?.aspects}
          locale={lang}
        />
        {/* 상담사와 동일한 calculateSynastry 결과. 차트 줄 = 상담사가 추론한 그 값. */}
        {stars && stars.aspects.length > 0 && (
          <>
            <h4>{words.stars.contacts}</h4>
            <TermList
              items={stars.aspects.map((aspect) => ({
                key: `${aspect.a} ${aspect.b} ${aspect.orb}`,
                term: contact(aspect),
                note: (
                  <span className={styles.tie}>
                    <ToneMark tone={markOf(aspect.tone)} />
                    {aspect.label}, {aspect.strength}
                  </span>
                ),
                text: aspect.meaning,
              }))}
            />
          </>
        )}
        {areas.length > 0 && (
          <>
            <h4>{words.stars.areas}</h4>
            <div className={styles.columns}>
              {areas.map(({ id, from, to, rows }) => {
                const top = strongestArea(rows, lang)
                return (
                  <div key={id}>
                    <h4>{words.into(from, to)}</h4>
                    {top && <p>{words.lands(top.row.planet, to, top.text)}</p>}
                    <TermList
                      items={rows.slice(0, 4).map(({ planet, house, meaning }) => ({
                        key: `${planet} ${house}`,
                        term: planet,
                        text: meaning ? meaning.replace(/·/g, ', ') : `${house}`,
                      }))}
                    />
                  </div>
                )
              })}
            </div>
          </>
        )}
      </Part>
    </Dialog>
  )
}

export default CompatChartModal

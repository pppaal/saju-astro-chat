'use client'

/**
 * "내 띠 찾기" — /fortune 맨 위. 미국 손님은 자기 띠를 모른다(사이트 점검 FX-09).
 * 태어난 해를 고르면 띠가 나오고, 1월 · 2월 초 생일이면 입춘 경계(앞 해의 띠)를 한 줄로 설명한다.
 * 판정은 순수 함수 findAnimal(입춘 표는 서버가 엔진 절기표에서 만들어 넘긴다).
 */

import { useMemo, useState } from 'react'
import Link from 'next/link'
import {
  articleFor,
  findAnimal,
  ipchunSpanLabel,
  monthDayLabel,
  type AnimalSlug,
  type FindAnimalResult,
  type IpchunTable,
} from '@/lib/fortune/findAnimal'

export interface FindAnimalCard {
  slug: AnimalSlug
  name: string
  emoji: string
  /** 오늘 판정 라벨(Excellent · Take care …). */
  todayLabel: string
  /** 라벨 색. */
  tint: string
}

interface Props {
  locale: 'ko' | 'en'
  table: IpchunTable
  minYear: number
  maxYear: number
  animals: FindAnimalCard[]
}

const MONTHS_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

const selectStyle: React.CSSProperties = {
  width: '100%',
  padding: '10px 12px',
  borderRadius: 10,
  border: '1px solid rgba(169,131,59,0.35)',
  background: '#fff',
  color: '#2a2722',
  // iOS Safari: 16px 미만이면 탭할 때 확대된다.
  fontSize: 16,
}

const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: 12.5,
  fontWeight: 600,
  color: '#6c665b',
  marginBottom: 4,
}

export default function FindYourAnimal({ locale, table, minYear, maxYear, animals }: Props) {
  const isKo = locale === 'ko'
  const [year, setYear] = useState<number | ''>('')
  const [month, setMonth] = useState<number | ''>('')
  const [day, setDay] = useState<number | ''>('')

  const bySlug = useMemo(() => new Map(animals.map((a) => [a.slug, a])), [animals])
  const years = useMemo(() => {
    const ys: number[] = []
    for (let y = maxYear; y >= minYear; y--) ys.push(y)
    return ys
  }, [minYear, maxYear])

  const result: FindAnimalResult | null =
    year === ''
      ? null
      : findAnimal(
          { year, month: month === '' ? null : month, day: day === '' ? null : day },
          table
        )

  const daysInFeb =
    year !== '' && ((year % 4 === 0 && year % 100 !== 0) || year % 400 === 0) ? 29 : 28

  return (
    <section
      id="find"
      aria-labelledby="find-your-animal"
      style={{
        padding: '18px 18px 16px',
        borderRadius: 14,
        background: 'rgba(255,255,255,0.78)',
        border: '1px solid rgba(169,131,59,0.28)',
        margin: '0 0 28px',
      }}
    >
      <h2
        id="find-your-animal"
        style={{ fontSize: 18, fontWeight: 700, margin: '0 0 4px', color: '#2a2722' }}
      >
        {isKo ? '내 띠 찾기' : 'Find your animal'}
      </h2>
      <p style={{ fontSize: 14, lineHeight: 1.6, color: '#55503f', margin: '0 0 12px' }}>
        {isKo ? '태어난 해를 고르세요.' : 'Pick the year you were born.'}
      </p>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: month === 2 ? '1.1fr 1.3fr 0.9fr' : '1fr 1.3fr',
          gap: 8,
        }}
      >
        <div>
          <label htmlFor="fya-year" style={labelStyle}>
            {isKo ? '태어난 해' : 'Birth year'}
          </label>
          <select
            id="fya-year"
            style={selectStyle}
            value={year}
            onChange={(e) => setYear(e.target.value ? Number(e.target.value) : '')}
          >
            <option value="">{isKo ? '선택' : 'Year'}</option>
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="fya-month" style={labelStyle}>
            {isKo ? '월 (선택)' : 'Month (optional)'}
          </label>
          <select
            id="fya-month"
            style={selectStyle}
            value={month}
            onChange={(e) => {
              setMonth(e.target.value ? Number(e.target.value) : '')
              setDay('')
            }}
          >
            <option value="">{isKo ? '모름' : 'Not sure'}</option>
            {MONTHS_EN.map((m, i) => (
              <option key={m} value={i + 1}>
                {isKo ? `${i + 1}월` : m}
              </option>
            ))}
          </select>
        </div>
        {month === 2 && (
          <div>
            <label htmlFor="fya-day" style={labelStyle}>
              {isKo ? '일' : 'Day'}
            </label>
            <select
              id="fya-day"
              style={selectStyle}
              value={day}
              onChange={(e) => setDay(e.target.value ? Number(e.target.value) : '')}
            >
              <option value="">{isKo ? '선택' : 'Day'}</option>
              {Array.from({ length: daysInFeb }, (_, i) => i + 1).map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <p style={{ fontSize: 13, lineHeight: 1.6, color: '#6c665b', margin: '10px 0 0' }}>
        {isKo
          ? '띠는 1월 1일이 아니라 입춘(봄의 시작, 2월 4일 무렵)에 바뀌어요. 1월이나 2월 초에 태어났다면 앞 해의 띠예요.'
          : 'Your animal year starts at Ipchun, the “start of spring” around February 4, not on January 1. Born in January or early February? You count as the year before.'}
      </p>

      {result && (
        <div
          role="status"
          aria-live="polite"
          style={{
            marginTop: 14,
            padding: '14px 14px 12px',
            borderRadius: 12,
            background: 'rgba(169,131,59,0.08)',
            border: '1px solid rgba(169,131,59,0.22)',
          }}
        >
          <ResultBody result={result} bySlug={bySlug} locale={locale} year={year as number} />
        </div>
      )}
    </section>
  )
}

function AnimalLink({ a, locale }: { a: FindAnimalCard; locale: 'ko' | 'en' }) {
  return (
    <Link
      href={`/fortune/${a.slug}`}
      style={{ color: '#7a6127', fontWeight: 700, textDecoration: 'underline' }}
    >
      {locale === 'ko' ? `오늘의 ${a.name} 운세 보기 →` : `See today’s ${a.name} reading →`}
    </Link>
  )
}

function ResultBody({
  result,
  bySlug,
  locale,
  year,
}: {
  result: FindAnimalResult
  bySlug: Map<AnimalSlug, FindAnimalCard>
  locale: 'ko' | 'en'
  year: number
}) {
  const isKo = locale === 'ko'
  const headline: React.CSSProperties = { fontSize: 17, fontWeight: 700, margin: '0 0 6px' }
  const body: React.CSSProperties = {
    fontSize: 14,
    lineHeight: 1.65,
    color: '#3c372c',
    margin: '0 0 8px',
  }
  const today = (a: FindAnimalCard) => (
    <span style={{ fontSize: 13.5, fontWeight: 700, color: a.tint }}>
      {isKo ? `오늘: ${a.todayLabel}` : `Today: ${a.todayLabel}`}
    </span>
  )

  if (result.kind === 'animal') {
    const a = bySlug.get(result.slug) as FindAnimalCard
    return (
      <>
        <p style={headline}>
          {a.emoji} {isKo ? `${a.name}예요` : `You’re ${articleFor(a.name)} ${a.name}`}
        </p>
        {result.beforeIpchun && (
          <p style={body}>
            {isKo
              ? `${year}년 입춘 전에 태어나서 앞 해(${result.sajuYear}년)의 띠로 셉니다.`
              : `You were born before ${year}’s Ipchun, so you count as ${result.sajuYear}, the year before.`}
          </p>
        )}
        <p style={{ ...body, display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'baseline' }}>
          {today(a)}
          <AnimalLink a={a} locale={locale} />
        </p>
      </>
    )
  }

  const a = bySlug.get(result.slug) as FindAnimalCard
  const prev = bySlug.get(result.prevSlug) as FindAnimalCard
  const ipchunDay = monthDayLabel(result.ipchun.local, locale)

  if (result.kind === 'needs-date') {
    return (
      <>
        <p style={headline}>
          {a.emoji} {isKo ? `대부분 ${a.name}예요` : `Most likely ${articleFor(a.name)} ${a.name}`}
        </p>
        <p style={body}>
          {isKo
            ? `${year}년 ${ipchunDay} 입춘 전에 태어났다면 ${prev.emoji} ${prev.name}예요. 월을 고르면 확실해져요.`
            : `Born before ${ipchunDay}, ${year} (that year’s Ipchun)? Then you’re ${articleFor(prev.name)} ${prev.emoji} ${prev.name}. Pick your month to be sure.`}
        </p>
        <p style={{ ...body, display: 'flex', gap: 14, flexWrap: 'wrap' }}>
          <AnimalLink a={a} locale={locale} />
          <AnimalLink a={prev} locale={locale} />
        </p>
      </>
    )
  }

  // boundary — 입춘이 든 날에 태어났다. 보는 사람 존과 한국 날짜가 갈리면 두 날을 함께 보인다.
  const ipchunSpan = ipchunSpanLabel(result.ipchun, locale)
  const splitDay = result.ipchun.local !== result.ipchun.kst
  return (
    <>
      <p style={headline}>
        {isKo
          ? `${prev.emoji} ${prev.name} 또는 ${a.emoji} ${a.name}`
          : `${prev.emoji} ${prev.name} or ${a.emoji} ${a.name}`}
      </p>
      <p style={body}>
        {isKo
          ? `${year}년 입춘(${ipchunSpan}${splitDay ? ', 시간대에 따라 다름' : ''}) 무렵에 태어났어요 — 띠가 바뀌는 바로 그때라, 태어난 시각과 곳에 따라 갈려요. 입춘 시각 전이면 ${prev.name}, 후면 ${a.name}예요. 태어난 시간까지 넣은 전체 사주에서 확실히 나와요.`
          : splitDay
            ? `You were born right at Ipchun (${ipchunSpan}, ${year}, depending on time zone), when the animal year turned. It depends on your birth time and place: before that moment you’re ${articleFor(prev.name)} ${prev.name}, after it ${articleFor(a.name)} ${a.name}. Your full chart, with your birth time, settles it.`
            : `You were born on Ipchun day (${ipchunSpan}, ${year}), the day the animal year turned. It depends on your birth time and place: before that moment you’re ${articleFor(prev.name)} ${prev.name}, after it ${articleFor(a.name)} ${a.name}. Your full chart, with your birth time, settles it.`}
      </p>
      <p style={{ ...body, display: 'flex', gap: 14, flexWrap: 'wrap' }}>
        <AnimalLink a={prev} locale={locale} />
        <AnimalLink a={a} locale={locale} />
      </p>
    </>
  )
}

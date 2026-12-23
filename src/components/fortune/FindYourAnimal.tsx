'use client'

/**
 * "내 띠 찾기" — /fortune. 미국 손님은 자기 띠를 모른다(사이트 점검 FX-09).
 * 태어난 해를 고르면 띠가 나오고, 1월 · 2월 초 생일이면 입춘 경계(앞 해의 띠)를 한 줄로 설명한다.
 * 판정은 순수 함수 findAnimal(입춘 표는 서버가 엔진 절기표에서 만들어 넘긴다).
 * 여기는 고르는 칸과 답만 있다. 제목과 입춘 설명은 서버가 쓴다(app/fortune/page.tsx).
 */

import { useState, type ReactNode } from 'react'
import { animalArt } from '@/components/site/animalArt'
import { ButtonLink } from '@/components/site/Button'
import { Card } from '@/components/site/Card'
import { FieldRow, SelectField } from '@/components/site/Field'
import type { SiteLocale } from '@/components/site/links'
import {
  articleFor,
  findAnimal,
  ipchunSpanLabel,
  monthDayLabel,
  type AnimalSlug,
  type FindAnimalResult,
  type IpchunTable,
} from '@/lib/fortune/findAnimal'
import styles from './FindYourAnimal.module.css'

export interface FindAnimalCard {
  slug: AnimalSlug
  name: string
  /** 오늘 판정 라벨(Excellent · Take care …). */
  todayLabel: string
}

interface Props {
  locale: SiteLocale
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

export default function FindYourAnimal({ locale, table, minYear, maxYear, animals }: Props) {
  const isKo = locale === 'ko'
  const [year, setYear] = useState<number | null>(null)
  const [month, setMonth] = useState<number | null>(null)
  const [day, setDay] = useState<number | null>(null)

  const cardOf = (slug: AnimalSlug) => animals.find((a) => a.slug === slug) as FindAnimalCard
  const answer =
    year === null
      ? null
      : answerWords(findAnimal({ year, month, day }, table), year, cardOf, locale)

  const leapYear = year !== null && ((year % 4 === 0 && year % 100 !== 0) || year % 400 === 0)

  return (
    <>
      <FieldRow>
        <SelectField
          id="fya-year"
          label={isKo ? '태어난 해' : 'Birth year'}
          value={year ?? ''}
          onChange={(e) => setYear(Number(e.target.value) || null)}
        >
          <option value="">{isKo ? '선택' : 'Year'}</option>
          {Array.from({ length: maxYear - minYear + 1 }, (_, i) => maxYear - i).map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </SelectField>
        <SelectField
          id="fya-month"
          label={isKo ? '월 (선택)' : 'Month (optional)'}
          value={month ?? ''}
          onChange={(e) => {
            setMonth(Number(e.target.value) || null)
            setDay(null)
          }}
        >
          <option value="">{isKo ? '모름' : 'Not sure'}</option>
          {MONTHS_EN.map((name, i) => (
            <option key={name} value={i + 1}>
              {isKo ? `${i + 1}월` : name}
            </option>
          ))}
        </SelectField>
        {month === 2 && (
          <SelectField
            id="fya-day"
            label={isKo ? '일' : 'Day'}
            value={day ?? ''}
            onChange={(e) => setDay(Number(e.target.value) || null)}
          >
            <option value="">{isKo ? '선택' : 'Day'}</option>
            {Array.from({ length: leapYear ? 29 : 28 }, (_, i) => i + 1).map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </SelectField>
        )}
      </FieldRow>

      {/* Always there, so a screen reader hears the answer when it appears. */}
      <div role="status" className={styles.answer}>
        {answer && (
          <Card
            title={answer.title}
            art={answer.animals.length === 1 ? animalArt(answer.animals[0].slug) : undefined}
          >
            {answer.text && <p>{answer.text}</p>}
            {answer.animals.length === 1 && (
              <p>
                {isKo ? '오늘: ' : 'Today: '}
                {answer.animals[0].todayLabel}
              </p>
            )}
            <div className={styles.links}>
              {answer.animals.map(({ slug, name }) => (
                <ButtonLink
                  key={slug}
                  kind={answer.animals.length === 1 ? 'main' : 'second'}
                  href={`/fortune/${slug}`}
                >
                  {isKo ? `오늘의 ${name} 운세 보기` : `See today’s ${name} reading`}
                </ButtonLink>
              ))}
            </div>
          </Card>
        )}
      </div>
    </>
  )
}

/** What we found, in words, with one animal or the two it can be. */
function answerWords(
  result: FindAnimalResult,
  year: number,
  cardOf: (slug: AnimalSlug) => FindAnimalCard,
  locale: SiteLocale
): { title: string; text?: ReactNode; animals: FindAnimalCard[] } {
  const isKo = locale === 'ko'
  const a = cardOf(result.slug)

  if (result.kind === 'animal') {
    return {
      title: isKo ? `${a.name}예요` : `You’re ${articleFor(a.name)} ${a.name}`,
      text: !result.beforeIpchun
        ? undefined
        : isKo
          ? `${year}년 입춘 전에 태어나서 앞 해(${result.sajuYear}년)의 띠로 셉니다.`
          : `You were born before ${year}’s Ipchun, so you count as ${result.sajuYear}, the year before.`,
      animals: [a],
    }
  }

  const prev = cardOf(result.prevSlug)
  const ipchunDay = monthDayLabel(result.ipchun.local, locale)

  if (result.kind === 'needs-date') {
    const day = isKo ? ipchunDay : `${ipchunDay}, ${year}`
    return {
      title: isKo ? `대부분 ${a.name}예요` : `Most likely ${articleFor(a.name)} ${a.name}`,
      text: withWholeDate(
        day,
        isKo
          ? `${year}년 ${day} 입춘 전에 태어났다면 ${prev.name}예요. 월을 고르면 확실해져요.`
          : `Born before ${day} (that year’s Ipchun)? Then you’re ${articleFor(prev.name)} ${prev.name}. Pick your month to be sure.`
      ),
      animals: [a, prev],
    }
  }

  // boundary — 입춘이 든 날에 태어났다. 보는 사람 존과 한국 날짜가 갈리면 두 날을 함께 보인다.
  const ipchunSpan = ipchunSpanLabel(result.ipchun, locale)
  const day = isKo ? ipchunSpan : `${ipchunSpan}, ${year}`
  const splitDay = result.ipchun.local !== result.ipchun.kst
  return {
    title: isKo ? `${prev.name} 또는 ${a.name}` : `${prev.name} or ${a.name}`,
    text: withWholeDate(
      day,
      isKo
        ? `${year}년 입춘(${day}${splitDay ? ', 시간대에 따라 다름' : ''}) 무렵에 태어났어요 — 띠가 바뀌는 바로 그때라, 태어난 시각과 곳에 따라 갈려요. 입춘 시각 전이면 ${prev.name}, 후면 ${a.name}예요. 태어난 시간까지 넣은 전체 사주에서 확실히 나와요.`
        : `${
            splitDay
              ? `You were born right at Ipchun (${day}, depending on time zone), when the animal year turned.`
              : `You were born on Ipchun day (${day}), the day the animal year turned.`
          } It depends on your birth time and place: before that moment you’re ${articleFor(prev.name)} ${prev.name}, after it ${articleFor(a.name)} ${a.name}. Your full chart, with your birth time, settles it.`
    ),
    animals: [prev, a],
  }
}

/** The sentence, with the one date in it kept in one piece where a line ends. */
function withWholeDate(date: string, sentence: string): ReactNode {
  const [before, after] = sentence.split(date)
  return (
    <>
      {before}
      <span className={styles.date}>{date}</span>
      {after}
    </>
  )
}

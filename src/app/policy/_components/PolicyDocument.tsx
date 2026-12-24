import type { ReactNode } from 'react'
import { Article, Facts } from '@/components/site/Article'
import { Card } from '@/components/site/Card'
import { Contents } from '@/components/site/Contents'
import type { InkArtName } from '@/components/site/InkArt'
import { Prose } from '@/components/site/Prose'
import { SitePage } from '@/components/site/SitePage'
import { TextLink } from '@/components/site/TextLink'
import { getServerI18n, getServerTranslation } from '@/i18n/server'
import { readPolicyText, splitLabel, type PolicyBlock } from './policyText'
import styles from './policy.module.css'

export type PolicySection = {
  /** Links from outside point at it. Never change one. */
  id: string
  title: string
  titleKo: string
  body: string
  bodyKo: string
}

export type PolicyQuickSummary = {
  en: string[]
  ko: string[]
}

export type PolicyDocumentProps = {
  /** Its title and its small words are in src/i18n/locales, under policy.<name>. */
  name: 'terms' | 'privacy' | 'refund'
  art: InkArtName
  /** ISO date */
  effectiveDate: string
  contactEmail: string
  sections: PolicySection[]
  quickSummary?: PolicyQuickSummary
}

const WORDS = {
  en: { contact: 'Contact', contents: 'Contents', summary: 'Quick summary' },
  ko: { contact: '문의', contents: '목차', summary: '빠른 요약' },
}

/** One legal document on paper. The text itself is in the page.tsx of each policy, word for word. */
export default async function PolicyDocument({
  name,
  art,
  effectiveDate,
  contactEmail,
  sections,
  quickSummary,
}: PolicyDocumentProps) {
  const { locale, messages } = await getServerI18n()
  const word = (key: string) => getServerTranslation(messages, `policy.${name}.${key}`)
  const w = WORDS[locale]
  const parts = sections.map(({ id, title, titleKo, body, bodyKo }) =>
    locale === 'ko' ? { id, title: titleKo, body: bodyKo } : { id, title, body }
  )

  return (
    <SitePage
      locale={locale}
      title={word('title')}
      art={art}
      intro={
        <>
          <Facts items={[`${word('effective')}: ${effectiveDate}`]} />
          <Facts
            items={[
              <>
                {w.contact}: <TextLink href={`mailto:${contactEmail}`}>{contactEmail}</TextLink>
              </>,
            ]}
          />
        </>
      }
    >
      <Article contents={<Contents title={w.contents} items={parts} />}>
        {quickSummary && (
          <div className={styles.summary}>
            <Card as="h2" title={w.summary}>
              <Prose>
                <ul>
                  {quickSummary[locale].map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </Prose>
            </Card>
          </div>
        )}
        <Prose>
          {parts.map(({ id, title, body }) => [
            <h2 key={id} id={id}>
              {title}
            </h2>,
            readPolicyText(body).map((block, i) => <Block key={`${id} ${i}`} {...block} />),
          ])}
          <p>
            {word('footer')}: {effectiveDate}
          </p>
        </Prose>
      </Article>
    </SitePage>
  )
}

function Block(block: PolicyBlock) {
  if (block.kind === 'list') return <List {...block} />
  if (block.kind === 'headline') return <h3>{block.text}</h3>
  const [label, rest] = splitLabel(block.text)
  return (
    <p>
      {label && <strong>{label.replaceAll('**', '')}</strong>}
      {withLinks(rest)}
    </p>
  )
}

function List({ numbered, points }: Extract<PolicyBlock, { kind: 'list' }>) {
  const Tag = numbered ? 'ol' : 'ul'
  return (
    <Tag>
      {points.map((point, i) => (
        <li key={i}>
          {point.map((part, j) =>
            typeof part === 'string' ? (
              withLinks(part)
            ) : (
              <ul key={j}>
                {part.map((line) => (
                  <li key={line}>{withLinks(line)}</li>
                ))}
              </ul>
            )
          )}
        </li>
      ))}
    </Tag>
  )
}

/** Web addresses, mail addresses, our own pages as in "(/contact)", and **bold words**. */
const MARKS = /(https?:\/\/[\w./-]*\w|[\w.+-]+@[\w.-]*\w|(?<=\()\/[a-z/]+(?=\))|\*\*.+?\*\*)/

function withLinks(text: string): ReactNode {
  return text.split(MARKS).map((piece, i) => {
    if (i % 2 === 0) return piece
    if (piece.startsWith('**')) return <strong key={i}>{piece.slice(2, -2)}</strong>
    return (
      <TextLink key={i} href={piece.includes('@') ? `mailto:${piece}` : piece}>
        {piece}
      </TextLink>
    )
  })
}

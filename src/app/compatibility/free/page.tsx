import type { Metadata } from 'next'
import { cache } from 'react'
import { readInviter } from '@/app/api/compatibility/couple/links'
import { tokenSchema } from '@/app/api/compatibility/couple/request'
import { CoupleExample } from '@/components/compatibility/couple/CoupleExample'
import { CouplePage, type Landing } from '@/components/compatibility/couple/CouplePage'
import { COUPLE_WORDS } from '@/components/compatibility/couple/words'
import { getServerLocale } from '@/components/seo/SEO'
import { Questions } from '@/components/site/Questions'
import { Section } from '@/components/site/Section'
import { inviteCardSrc } from '@/lib/compatibility/couplePicture/fields'

interface PageProps {
  searchParams: Promise<{ invite?: string | string[] }>
}

const inviteIn = async (searchParams: PageProps['searchParams']) =>
  [(await searchParams).invite].flat()[0]

/** Who sent it. Asked twice for one page: for the preview in the chat and for the page itself. */
const inviterOf = cache(async (token: string) =>
  tokenSchema.safeParse(token).success ? readInviter(token, new Date()) : null
)

/**
 * An invite is for one person and not for a search engine, so in a chat it looks like what it is: who
 * waits for a birthday. The page itself takes everything from ../layout.tsx.
 */
export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
  const token = await inviteIn(searchParams)
  if (!token) return {}
  const [locale, inviter] = await Promise.all([
    getServerLocale(),
    inviterOf(token).catch(() => null),
  ])
  const { invitedTitle, inviteCard } = COUPLE_WORDS[locale]
  const title = inviter ? invitedTitle(inviter.person.name ?? null) : inviteCard.title
  const description = inviteCard.text
  const images = [{ url: inviteCardSrc(locale), width: 1200, height: 630, alt: inviteCard.alt }]
  return {
    title: { absolute: title },
    description,
    robots: { index: false },
    openGraph: { type: 'website', siteName: 'DestinyPal', title, description, images },
    twitter: { card: 'summary_large_image', title, description, images },
  }
}

/**
 * Who sent the invite, for the first moment already: on a slow phone the friend would otherwise start
 * with a form for two. Only the name and what the two are leave the server.
 */
async function openInvite(token: string | undefined): Promise<Landing | undefined> {
  if (!token) return undefined
  try {
    const inviter = await inviterOf(token)
    if (!inviter) return { invited: null, opening: 'gone' }
    const { person, kind } = inviter
    return { invited: { token, name: person.name ?? null, kind }, opening: null }
  } catch {
    return { invited: null, opening: 'open' }
  }
}

/** The free couple report. Title, address and structured data come from ../layout.tsx. */
export default async function FreeCompatibilityPage({ searchParams }: PageProps) {
  const [locale, landing] = await Promise.all([
    getServerLocale(),
    inviteIn(searchParams).then(openInvite),
  ])
  const w = COUPLE_WORDS[locale]

  return (
    <CouplePage locale={locale} landing={landing} example={<CoupleExample locale={locale} />}>
      <Section title={w.questionsTitle}>
        <Questions items={w.questions} />
      </Section>
    </CouplePage>
  )
}

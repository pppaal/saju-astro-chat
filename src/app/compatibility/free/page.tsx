import type { Metadata } from 'next'
import { readInviter } from '@/app/api/compatibility/couple/links'
import { tokenSchema } from '@/app/api/compatibility/couple/request'
import { CoupleExample } from '@/components/compatibility/couple/CoupleExample'
import { CouplePage, type Landing } from '@/components/compatibility/couple/CouplePage'
import { COUPLE_WORDS } from '@/components/compatibility/couple/words'
import { getServerLocale } from '@/components/seo/SEO'
import { Questions } from '@/components/site/Questions'
import { Section } from '@/components/site/Section'

interface PageProps {
  searchParams: Promise<{ invite?: string | string[] }>
}

const inviteIn = async (searchParams: PageProps['searchParams']) =>
  [(await searchParams).invite].flat()[0]

/** An invite is for one person and not for a search engine. The rest comes from ../layout.tsx. */
export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
  return (await inviteIn(searchParams)) ? { robots: { index: false } } : {}
}

/**
 * Who sent the invite, for the first moment already: on a slow phone the friend would otherwise start
 * with a form for two. Only the name and what the two are leave the server.
 */
async function openInvite(token: string | undefined): Promise<Landing | undefined> {
  if (!token) return undefined
  try {
    const inviter = tokenSchema.safeParse(token).success
      ? await readInviter(token, new Date())
      : null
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

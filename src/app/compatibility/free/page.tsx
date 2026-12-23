import { CoupleExample } from '@/components/compatibility/couple/CoupleExample'
import { CouplePage } from '@/components/compatibility/couple/CouplePage'
import { COUPLE_WORDS } from '@/components/compatibility/couple/words'
import { getServerLocale } from '@/components/seo/SEO'
import { Questions } from '@/components/site/Questions'
import { Section } from '@/components/site/Section'

/** The free couple report. Title, address and structured data come from ../layout.tsx. */
export default async function FreeCompatibilityPage() {
  const locale = await getServerLocale()
  const w = COUPLE_WORDS[locale]

  return (
    <CouplePage locale={locale} example={<CoupleExample locale={locale} />}>
      <Section title={w.questionsTitle}>
        <Questions items={w.questions} />
      </Section>
    </CouplePage>
  )
}

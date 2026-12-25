import { getServerLocale } from '@/components/seo/SEO'
import { ButtonLink } from '@/components/site/Button'
import { Card, CardGrid } from '@/components/site/Card'
import { LinkList } from '@/components/site/LinkList'
import { Section } from '@/components/site/Section'
import { SitePage } from '@/components/site/SitePage'
import { TextLink } from '@/components/site/TextLink'
import { SUPPORT_EMAIL } from '@/lib/config/contact'
import { CONTACT_WORDS } from './words'

/** Opens the visitor's mail app with the subject filled in. */
const mailTo = (subject: string) =>
  `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`DestinyPal: ${subject}`)}`

export default async function ContactPage() {
  const locale = await getServerLocale()
  const w = CONTACT_WORDS[locale]

  return (
    <SitePage
      locale={locale}
      title={w.title}
      lead={w.lead}
      art="horn"
      intro={<ButtonLink href={`mailto:${SUPPORT_EMAIL}`}>{w.write}</ButtonLink>}
    >
      <Section title={w.topicsTitle} lead={w.topicsLead}>
        <LinkList
          items={w.topics.map(({ label, note }) => ({ href: mailTo(label), label, note }))}
        />
        <p>
          {w.noMailApp} <TextLink href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</TextLink>
        </p>
      </Section>

      <Section title={w.replyTitle}>
        <CardGrid>
          {w.replies.map(({ title, text }) => (
            <Card key={title} title={title}>
              <p>{text}</p>
            </Card>
          ))}
        </CardGrid>
      </Section>

      <Section title={w.readTitle}>
        <LinkList items={w.read} />
      </Section>
    </SitePage>
  )
}

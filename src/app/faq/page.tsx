import { JsonLd } from '@/components/seo/JsonLd'
import { generateJsonLd, getServerLocale } from '@/components/seo/SEO'
import { ButtonLink } from '@/components/site/Button'
import { Questions, questionsForSearch } from '@/components/site/Questions'
import { Section } from '@/components/site/Section'
import { SideTitles } from '@/components/site/SideTitles'
import { SitePage } from '@/components/site/SitePage'
import { TextLink } from '@/components/site/TextLink'
import { isEmailCodeLoginEnabled } from '@/lib/auth/emailCode/config'
import { isYearReportEnabled } from '@/lib/destiny/yearReport/config'
import { faqWords } from './words'
import styles from './faq.module.css'

export default async function FaqPage() {
  const locale = await getServerLocale()
  const { title, topics, groups, contact } = faqWords(locale, {
    yearOpen: isYearReportEnabled(),
    emailCode: isEmailCodeLoginEnabled(),
  })

  return (
    <SitePage
      locale={locale}
      title={title}
      art="lantern"
      intro={
        <nav aria-label={topics} className={styles.topics}>
          {groups.map(({ id, title: topic }) => (
            <TextLink key={id} href={`#${id}`}>
              {topic}
            </TextLink>
          ))}
        </nav>
      }
    >
      <JsonLd
        data={generateJsonLd({
          type: 'FAQPage',
          faqs: questionsForSearch(groups.flatMap(({ questions }) => questions)),
        })}
      />
      <SideTitles>
        {groups.map(({ id, title: topic, questions }) => (
          <Section key={id} id={id} title={topic}>
            <Questions items={questions} />
          </Section>
        ))}
        <Section title={contact.title} lead={contact.text}>
          <ButtonLink href="/contact">{contact.button}</ButtonLink>
        </Section>
      </SideTitles>
    </SitePage>
  )
}

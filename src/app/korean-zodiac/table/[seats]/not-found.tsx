import { getServerLocale } from '@/components/seo/SEO'
import { Notice } from '@/components/site/Notice'
import { SitePage } from '@/components/site/SitePage'
import { TABLE_PATH } from '@/lib/zodiacYear/paths'
import { TABLE } from '../words'

/** Some chats cut long links. Whoever comes with half a link can still sit down somewhere. */
export default async function TableNotFound() {
  const locale = await getServerLocale()
  const { title, text, button } = TABLE[locale].lost
  return (
    <SitePage locale={locale}>
      <Notice
        kind="notFound"
        as="h1"
        locale={locale}
        title={title}
        text={text}
        actions={[{ label: button, href: TABLE_PATH }]}
      />
    </SitePage>
  )
}

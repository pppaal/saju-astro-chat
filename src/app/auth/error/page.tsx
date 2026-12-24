import { getServerLocale } from '@/components/seo/SEO'
import { Notice } from '@/components/site/Notice'
import { SitePage } from '@/components/site/SitePage'
import { AUTH_WORDS, oneValue, signInErrorCode, signInProblem } from '../words'

/**
 * Auth.js sends people here when a sign-in failed for a reason that trying again right away may not
 * fix. "Configuration" sounds final but mostly means that our database didn't answer for a moment.
 */
export default async function AuthErrorPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string | string[]; error?: string | string[] }>
}) {
  const [query, locale] = await Promise.all([searchParams, getServerLocale()])
  const callbackUrl = oneValue(query.callbackUrl) || '/'
  const error = oneValue(query.error)
  const words = AUTH_WORDS[locale]

  return (
    <SitePage locale={locale} action={null}>
      <Notice
        as="h1"
        kind="noAccess"
        locale={locale}
        {...signInProblem(error, locale)}
        actions={[
          {
            label: words.again,
            href: `/auth/signin?callbackUrl=${encodeURIComponent(callbackUrl)}`,
          },
          { label: words.home, href: '/' },
        ]}
        code={signInErrorCode(error)}
      />
    </SitePage>
  )
}

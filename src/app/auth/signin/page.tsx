import { getServerLocale } from '@/components/seo/SEO'
import { SignIn } from '@/components/site/SignIn'
import { SitePage } from '@/components/site/SitePage'
import { AUTH_WORDS, oneValue, signInProblem } from '../words'

/**
 * Auth.js sends people here, too, when a sign-in stopped halfway (?error=…). Then the page starts
 * with what happened, and the way to try again stands right under it.
 */
export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string | string[]; error?: string | string[] }>
}) {
  const [query, locale] = await Promise.all([searchParams, getServerLocale()])
  const callbackUrl = oneValue(query.callbackUrl) || '/'
  const error = oneValue(query.error)
  const words = AUTH_WORDS[locale]
  const problem = error ? signInProblem(error, locale) : null

  return (
    <SitePage
      locale={locale}
      action={null}
      title={problem?.title ?? words.title}
      lead={problem?.text ?? (callbackUrl === '/' ? words.lead : `${words.lead} ${words.back}`)}
      art="key"
      intro={<SignIn locale={locale} callbackUrl={callbackUrl} />}
    />
  )
}

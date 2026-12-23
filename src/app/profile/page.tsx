'use client'

export const dynamic = 'force-dynamic'

import { useRouter } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { useEffect } from 'react'
import AuthGate from '@/components/auth/AuthGate'
import { LinkList } from '@/components/site/LinkList'
import { Section } from '@/components/site/Section'
import { SitePage } from '@/components/site/SitePage'
import { useI18n } from '@/i18n/I18nProvider'
import { buildSignInUrl } from '@/lib/auth/signInUrl'
import { AccountSection } from './components/AccountSection'
import { BirthSection } from './components/BirthSection'
import { CreditsSection } from './components/CreditsSection'
import { InviteSection } from './components/InviteSection'
import { PeopleSection } from './components/PeopleSection'
import { ProfileTop } from './components/ProfileTop'
import { PurchasesSection } from './components/PurchasesSection'
import Waiting from './loading'
import styles from './profile.module.css'
import { useProfileData } from './useProfileData'
import { PROFILE_WORDS } from './words'

export default function ProfilePage() {
  const { status } = useSession()
  const router = useRouter()
  const signInUrl = buildSignInUrl('/profile')

  // Without an account there is nothing to show here: sign in first, then come back.
  useEffect(() => {
    if (status === 'unauthenticated') {
      router.replace(signInUrl)
    }
  }, [status, router, signInUrl])

  return (
    <AuthGate
      statusOverride={status}
      callbackUrl="/profile"
      loadingFallback={<Waiting />}
      fallback={<Waiting />}
    >
      <Profile />
    </AuthGate>
  )
}

/** What the page puts together. Each part asks, saves and fails on its own. */
function Profile() {
  const { locale } = useI18n()
  const { data: session } = useSession()
  const words = PROFILE_WORDS[locale]
  const data = useProfileData()
  const { profile, credits, purchases, tryAgain } = data

  const name = profile?.name || session?.user?.name || ''
  const email = profile?.email || session?.user?.email

  return (
    <SitePage
      locale={locale}
      action={null}
      title={name || words.noName}
      lead={email ? words.signedInAs(email) : undefined}
      intro={
        <ProfileTop
          locale={locale}
          name={name}
          image={profile?.image ?? null}
          onChange={data.changeProfile}
        />
      }
    >
      <div className={styles.columns}>
        <div>
          <BirthSection
            locale={locale}
            profile={profile}
            onSaved={() => void data.loadProfile()}
            onTryAgain={tryAgain}
          />
        </div>
        <div className={styles.money}>
          <CreditsSection
            locale={locale}
            credits={credits}
            purchases={purchases}
            main={!profile || Boolean(profile.birthDate)}
            onTryAgain={tryAgain}
          />
          <PurchasesSection
            locale={locale}
            purchases={purchases}
            onRefunded={data.loadMoney}
            onTryAgain={tryAgain}
          />
        </div>
        <div>
          <PeopleSection
            locale={locale}
            people={data.people}
            onAdded={() => void data.loadPeople()}
            onRemoved={data.removePerson}
            onTryAgain={tryAgain}
          />
        </div>
      </div>
      <Section title={words.readings.title}>
        <LinkList items={words.readings.items} />
      </Section>
      <div className={styles.columns}>
        <div>
          <InviteSection locale={locale} referral={data.referral} onTryAgain={tryAgain} />
        </div>
        <div>
          <AccountSection
            locale={locale}
            email={profile?.email}
            credits={credits?.credits.remaining}
          />
        </div>
      </div>
    </SitePage>
  )
}

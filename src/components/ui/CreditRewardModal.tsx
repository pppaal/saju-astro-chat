'use client'

import { Facts } from '@/components/site/Article'
import { Button } from '@/components/site/Button'
import { Dialog } from '@/components/site/Dialog'
import { useI18n } from '@/i18n/I18nProvider'

export interface CreditReward {
  id: string
  amount: number
  source: string
  createdAt: string
}

export interface CreditRewardModalProps {
  rewards: CreditReward[]
  /** Also tells the server that they were seen. */
  onClose: () => void
}

/** Credits that came in without a purchase, told once. */
export default function CreditRewardModal({ rewards, onClose }: CreditRewardModalProps) {
  const { t } = useI18n()
  const total = rewards.reduce((sum, { amount }) => sum + amount, 0)
  const from: Record<string, string> = {
    signup: t('credits.arrived.signup', 'Welcome gift'),
    referral: t('credits.arrived.referral', 'Invite bonus'),
    promotion: t('credits.arrived.promotion', 'Promotion'),
    gift: t('credits.arrived.gift', 'Gift'),
  }

  return (
    <Dialog
      title={
        total === 1
          ? t('credits.arrived.titleOne', 'You got 1 credit')
          : t('credits.arrived.title', 'You got {count} credits').replace('{count}', String(total))
      }
      text={t('credits.arrived.description', 'We added them to your account.')}
      onClose={onClose}
      actions={<Button onClick={onClose}>{t('credits.arrived.ok', 'Got it')}</Button>}
    >
      <Facts
        items={rewards.map(({ id, amount, source }) => (
          <span key={id}>
            {from[source] ?? t('credits.arrived.other', 'Bonus')}
            {rewards.length > 1 && ` +${amount}`}
          </span>
        ))}
      />
    </Dialog>
  )
}

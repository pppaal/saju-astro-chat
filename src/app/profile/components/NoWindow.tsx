import { Button } from '@/components/site/Button'
import { Dialog } from '@/components/site/Dialog'
import type { SiteLocale } from '@/components/site/links'
import { PROFILE_WORDS } from '../words'

/** Stands in for a window whose code didn't arrive (no network, or a deploy in between). */
export function NoWindow({ locale, onClose }: { locale: SiteLocale; onClose: () => void }) {
  const { title, text } = PROFILE_WORDS[locale].noWindow
  return (
    <Dialog
      title={title}
      text={text}
      onClose={onClose}
      actions={<Button onClick={onClose}>{locale === 'ko' ? '확인' : 'OK'}</Button>}
    />
  )
}

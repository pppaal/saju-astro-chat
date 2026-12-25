import { Button } from '@/components/site/Button'
import type { SiteLocale } from '@/components/site/links'
import { PROFILE_WORDS } from '../words'

/** Instead of a part of the page that didn't load. The other parts are still there. */
export function Failed({
  locale,
  text,
  onTryAgain,
}: {
  locale: SiteLocale
  text: string
  onTryAgain: () => void
}) {
  return (
    <div role="alert">
      <p>{text}</p>
      <Button kind="quiet" onClick={onTryAgain}>
        {PROFILE_WORDS[locale].again}
      </Button>
    </div>
  )
}

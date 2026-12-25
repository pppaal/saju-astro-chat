import type { AppLocale } from '@/i18n/localeSwitch'
import { KIND_IDS } from '@/lib/calendar-engine/plain/dayKindRules'
import { kindName } from '@/lib/calendar-engine/plain/dayKinds'
import { KindPicture } from '@/components/site/KindPicture'
import styles from './how.module.css'

/** The thirteen kinds of days, a small picture and a name each. Drawn on the server: the names are a big table. */
export function KindList({ locale }: { locale: AppLocale }) {
  return (
    <ul className={styles.kinds} data-kinds="">
      {KIND_IDS.map((kind) => (
        <li key={kind}>
          <KindPicture kind={kind} state="none" size="small" className={styles.pic} />
          {kindName(kind, false, locale)}
        </li>
      ))}
    </ul>
  )
}

import type { SiteLocale } from '@/components/site/links'
import type { InLanguage } from '@/lib/destiny/twoReports/inLanguage'
import type { Scene } from '@/lib/destiny/twoReports/types'
import { Part, Say } from './Part'
import css from './report.module.css'
import { Fold, Why } from './Why'

/** Screen 2: one scene on one day, the words to say, and the other days that would do. */
export function SceneScreen({ scene, locale }: { scene: InLanguage<Scene>; locale: SiteLocale }) {
  const [place, ...others] = scene.whys
  return (
    <Part label={scene.label} title={scene.headline}>
      <p>{scene.text}</p>
      <Say>{scene.say}</Say>
      <p>
        <strong>{scene.sign.lead}</strong> {scene.sign.rest}
      </p>
      {scene.more.length > 0 && (
        <>
          <h3>{scene.moreTitle}</h3>
          <dl className={css.days}>
            {scene.more.map(({ date, day, line }) => (
              <div key={date}>
                <dt>{day}</dt>
                <dd>{line}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
      {place && (
        <Fold title={scene.whyTitle}>
          {[place, ...others].map(({ about, why }) => (
            <div key={about} className={css.whyRow}>
              <h3>{about}</h3>
              <Why why={why} locale={locale} />
            </div>
          ))}
        </Fold>
      )}
    </Part>
  )
}

/* eslint-disable @next/next/no-img-element -- small drawings from our own site, nothing to shrink */
import type { InLanguage } from '@/lib/destiny/twoReports/inLanguage'
import {
  groundBackground,
  groundOf,
  standsAtTheRight,
} from '@/lib/destiny/twoReports/drawingGround'
import { FACE_ART_SIZE, topArtLayers } from '@/lib/destiny/twoReports/faceArt'
import { DRAWING_TINT } from '@/lib/destiny/twoReports/sharePicture'
import type { TopArt } from '@/lib/destiny/twoReports/types'
import css from './report.module.css'

/** The face, or a thing when there is none, on its yellow field. Two files that lie on each other. */
export function Drawing({ art, small }: { art: InLanguage<TopArt>; small?: boolean }) {
  const ground = groundOf(art)
  return (
    <div
      className={css.drawing}
      data-small={small || undefined}
      style={{ backgroundColor: DRAWING_TINT }}
    >
      <div data-right={standsAtTheRight(art) || undefined}>
        {ground && <i style={{ background: groundBackground(ground) }} />}
        {topArtLayers(art).map((src, layer) => (
          <img
            key={src}
            src={src}
            alt={layer ? '' : art.alt}
            {...FACE_ART_SIZE}
            decoding="async"
            loading={small ? 'lazy' : undefined}
            fetchPriority={small || layer ? undefined : 'high'}
          />
        ))}
      </div>
    </div>
  )
}

/* eslint-disable @next/next/no-img-element -- small drawings from our own site, nothing to shrink */
import { FACE_ART_SIZE, faceSrc } from '@/lib/destiny/twoReports/faceArt'
import { DRAWING_TINT } from '@/lib/destiny/twoReports/sharePicture'
import { SIGN_IDS } from '@/lib/destiny/twoReports/types'
import css from './report.module.css'

/** All twelve portraits on one sheet, for a page that does not know its reader yet. */
export function TwelveFaces({ label }: { label: string }) {
  return (
    <div
      role="img"
      aria-label={label}
      className={css.twelve}
      style={{ backgroundColor: DRAWING_TINT }}
    >
      {SIGN_IDS.map((sign) => (
        <span key={sign}>
          <img src={faceSrc(sign)} alt="" {...FACE_ART_SIZE} decoding="async" />
        </span>
      ))}
    </div>
  )
}

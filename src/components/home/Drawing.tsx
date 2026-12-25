import { HOME_ART, HOME_ART_FOLDER } from './art'
import styles from './home.module.css'

/** One of the drawings that belong to a band. `face`: only for somebody new, or only for somebody we know. */
export function Drawing({
  of,
  first,
  face,
}: {
  of: keyof typeof HOME_ART
  first?: boolean
  face?: 'new' | 'back'
}) {
  const [width, height] = HOME_ART[of]
  return (
    <span className={styles.art} data-art={of} data-f={face}>
      {/* eslint-disable-next-line @next/next/no-img-element -- one small printed file for every screen */}
      <img
        src={`${HOME_ART_FOLDER}/${of}.webp`}
        width={width}
        height={height}
        alt=""
        decoding="async"
        fetchPriority={first ? 'high' : undefined}
        draggable={false}
      />
    </span>
  )
}

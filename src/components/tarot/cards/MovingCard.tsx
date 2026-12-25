'use client'

import { useState, type ReactNode } from 'react'
import { Button } from '@/components/site/Button'
import styles from './CardFace.module.css'

export interface MovingCardProps {
  /** `moving` from cardPicture(): 0.3 to 2.2 MB, so it is fetched only when somebody asks. */
  moving: string
  words: { play: string; wait: string; stop: string }
  /** The same card lying still, a <CardFace>. It stays until all of the other one is there. */
  children: ReactNode
}

/** A card with a button that sets it in motion, and stops it again. */
export function MovingCard({ moving, words, children }: MovingCardProps) {
  const [state, setState] = useState<'still' | 'coming' | 'moving'>('still')
  const label = { still: words.play, coming: words.wait, moving: words.stop }[state]
  return (
    <div>
      <div className={styles.layers}>
        {children}
        {state !== 'still' && (
          // eslint-disable-next-line @next/next/no-img-element -- the image service would stop it
          <img
            src={moving}
            alt=""
            className={[styles.card, styles.over, state === 'coming' && styles.waiting]
              .filter(Boolean)
              .join(' ')}
            onLoad={() => setState('moving')}
            onError={() => setState('still')}
          />
        )}
      </div>
      <div className={styles.ask}>
        <Button kind="quiet" onClick={() => setState(state === 'still' ? 'coming' : 'still')}>
          {label}
        </Button>
      </div>
    </div>
  )
}

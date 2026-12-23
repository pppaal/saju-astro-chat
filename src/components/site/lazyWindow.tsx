'use client'

import { lazy, Suspense, useEffect, type ComponentType } from 'react'
import { useStaleChunkReload } from '@/hooks/useStaleChunkReload'
import { preloadSiteFonts } from './fonts'

/**
 * A window that few visitors ever see: its code is fetched when it opens, so no page carries it.
 * That can fail (no network, or a deploy in between). Then `instead` stands in for it, because a tap
 * must never do nothing. Render it only while it is open.
 */
export function lazyWindow<Props extends object>(
  load: () => Promise<{ default: ComponentType<Props> }>,
  instead: ComponentType<Props>
): ComponentType<Props> {
  const Window: ComponentType<Props> = lazy(() => {
    preloadSiteFonts()
    return load().catch(() => ({ default: instead }))
  })
  return function LazyWindow(props: Props) {
    return (
      <Suspense fallback={null}>
        <Window {...props} />
      </Suspense>
    )
  }
}

const NO_CODE = new Error('Loading chunk failed: a window')

/**
 * The usual `instead`: the page loads again and gets the new files, at most once in half a minute.
 * In that half minute the window counts as closed, so the next tap tries again.
 */
export function LoadPageAgain({ onClose }: { onClose?: () => void }) {
  const loading = useStaleChunkReload(NO_CODE)
  useEffect(() => {
    if (!loading) onClose?.()
  }, [loading, onClose])
  return null
}

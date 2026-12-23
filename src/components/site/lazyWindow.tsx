'use client'

import { lazy, Suspense, type ComponentType } from 'react'

/**
 * A window that few visitors ever see: its code is fetched when it opens, so no page carries it.
 * That can fail (no network, or a deploy in between). Then `instead` stands in for it, because a tap
 * must never do nothing. Render it only while it is open.
 */
export function lazyWindow<Props extends object>(
  load: () => Promise<{ default: ComponentType<Props> }>,
  instead: ComponentType<Props>
): ComponentType<Props> {
  const Window: ComponentType<Props> = lazy(() => load().catch(() => ({ default: instead })))
  return function LazyWindow(props: Props) {
    return (
      <Suspense fallback={null}>
        <Window {...props} />
      </Suspense>
    )
  }
}

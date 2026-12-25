import { useEffect, useRef } from 'react'
import type { FunnelEventType } from '@/lib/metrics/funnelEventTypes'
import { trackFunnelEvent } from '@/lib/metrics/trackFunnelEvent'

/** 결제 길목의 한 걸음을, 그 안내가 화면에 나타날 때 한 번 센다. 예전 타로의 창이 세던 것과 같은 이름이다. */
export function useCountOnce(type: FunnelEventType, context?: 'tarot_cards'): void {
  const counted = useRef(false)
  useEffect(() => {
    if (counted.current) return
    counted.current = true
    trackFunnelEvent(type, { source: 'tarot_table', context })
  }, [type, context])
}

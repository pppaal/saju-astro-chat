'use client'

import { RouteError } from '@/components/site/RouteError'

export default function Error(props: { error: Error & { digest?: string }; reset: () => void }) {
  return <RouteError {...props} log="Route error:" />
}

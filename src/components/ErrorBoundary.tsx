'use client'

import { Component, type ErrorInfo, type ReactNode } from 'react'
import { PlainScreen } from '@/components/site/PlainScreen'
import { MAIN_ID } from '@/components/site/RootParts'
import { useStaleChunkReload } from '@/hooks/useStaleChunkReload'
import { cookieLocale } from '@/i18n/cookieLocale'
import { logger } from '@/lib/logger'

interface ErrorBoundaryProps {
  children: ReactNode
  /** What to show instead. Leave out only around the whole app: then it is the plain full screen. */
  fallback?: ReactNode
  /** Change it to try the children again, for example with a "start over" button in the fallback. */
  resetKey?: string | number
  onError?: (error: Error, errorInfo: ErrorInfo) => void
}

function Crash({ error }: { error: Error & { digest?: string } }) {
  // A page that was open during a deploy asks for files that are gone. One reload fixes that.
  const reloading = useStaleChunkReload(error)
  if (reloading) return null
  return (
    <main id={MAIN_ID}>
      <PlainScreen locale={cookieLocale()} code={error.digest} />
    </main>
  )
}

/**
 * The one ErrorBoundary. It stands around the whole app in the root layout, outside every provider, and
 * around the chat of the counselor. Pages have their own error.tsx (RouteError). What broke goes to our
 * log; the visitor never sees the message of an error.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, { error: Error | null }> {
  state: { error: Error | null } = { error: null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    logger.error('[ErrorBoundary] caught an error:', { error, errorInfo })
    this.props.onError?.(error, errorInfo)
  }

  componentDidUpdate(before: ErrorBoundaryProps) {
    if (this.state.error && before.resetKey !== this.props.resetKey) this.setState({ error: null })
  }

  render() {
    if (!this.state.error) return this.props.children
    return this.props.fallback ?? <Crash error={this.state.error} />
  }
}

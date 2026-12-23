import type { ReactElement, ReactNode } from 'react'
import IntegratedReportPage from '@/app/(main)/integrated-report/page'

type Slow = (props: unknown) => Promise<ReactNode>

/**
 * Opens /integrated-report with a birth date, as the server does. The page wraps the slow part, the report
 * itself, in <Suspense>. This works that part out and gives back its tree.
 */
export async function openReport(query: Record<string, string>): Promise<ReactNode> {
  const page = (await IntegratedReportPage({
    searchParams: Promise.resolve(query),
  })) as ReactElement<{
    children: ReactElement
  }>
  const report = page.props.children
  return (report.type as Slow)(report.props)
}

import { Suspense, type ReactElement, type ReactNode } from 'react'
import DestinyLifePage from '@/app/destiny/page'

type Slow = (props: unknown) => Promise<ReactNode>

/**
 * Opens /destiny as the server does. With a birth date the page wraps the slow part, the life itself, in
 * <Suspense>. This works that part out and gives back its tree, and says whether there was a waiting screen.
 */
export async function openLife(
  query: Record<string, string>
): Promise<{ waits: boolean; tree: ReactNode }> {
  const page = (await DestinyLifePage({
    searchParams: Promise.resolve(query),
  })) as ReactElement<{ children: ReactElement }>
  const waits = page.type === Suspense
  const life = waits ? page.props.children : page
  return { waits, tree: await (life.type as Slow)(life.props) }
}

import { FactList } from '@/components/personal/FactList'
import styles from './shared.module.css'

/** "• May 5 – Jun 4 — why": a row with its label. */
const ROW = /^• (.+?) — (.+)$/

/** The reading as it was saved: plain text. An empty line ends a part. */
export function Told({ text }: { text: string }) {
  return text
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part, i) => <Part key={i} text={part} />)
}

/** A heading with nothing but rows below it becomes a list. All else stays as it was written. */
function Part({ text }: { text: string }) {
  const [heading, ...lines] = text.split('\n')
  const rows = lines.flatMap((line) => {
    const [, label, why] = ROW.exec(line) ?? []
    return label ? [{ label, value: why.charAt(0).toUpperCase() + why.slice(1) }] : []
  })
  const isList = rows.length > 0 && rows.length === lines.length && !heading.startsWith('•')
  if (!isList) return <p className={styles.words}>{text}</p>
  return (
    <div>
      <h3 className={styles.heading}>{heading.replace(/:$/, '')}</h3>
      <FactList items={rows} />
    </div>
  )
}

import { SmartLink, type SmartLinkProps } from './SmartLink'
import styles from './site.module.css'

/** A link inside a sentence. */
export function TextLink(props: Omit<SmartLinkProps, 'className'>) {
  return <SmartLink {...props} className={styles.textLink} />
}

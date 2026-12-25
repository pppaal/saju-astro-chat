// 상 위에서 누르는 것 가운데 사이트의 Button 이 아닌 것: 카드, 한 줄 전체, 색 동그라미, 글칸 옆의 작은 단추.
// 보통 단추는 components/site/Button 을 쓴다.

import type { ComponentProps } from 'react'
import styles from './Press.module.css'

type PressProps = ComponentProps<'button'>

export function Press({ className = '', type = 'button', ...rest }: PressProps) {
  return <button {...rest} type={type} className={`${styles.press} ${className}`} />
}

/** 붉은 도장색 단추. 리딩을 간직하는 두 자리에만 있다. */
export function SealPress(props: Omit<PressProps, 'className'>) {
  return <Press {...props} className={styles.seal} />
}

/** 글칸과 한 줄에 있는 작은 "보내기". */
export function SendPress(props: Omit<PressProps, 'className'>) {
  return <Press type="submit" {...props} className={styles.send} />
}

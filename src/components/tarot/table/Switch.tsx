// 켜고 끄는 단추 하나. 메뉴와 공유 그림이 쓴다. 놓이는 모양은 쓰는 쪽이 정한다.

import styles from './Switch.module.css'

export interface SwitchProps {
  readonly label: string
  readonly on: boolean
  readonly onChange: (on: boolean) => void
  readonly className: string
}

export function Switch({ label, on, onChange, className }: SwitchProps) {
  return (
    <label className={className}>
      <input
        type="checkbox"
        role="switch"
        className={styles.switch}
        checked={on}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>{label}</span>
    </label>
  )
}

// The window between "Buy now" and the payment page. Nothing in it may be agreed to by itself.
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { RefundConsentModal } from '@/components/pricing/RefundConsentModal'

type Props = ComponentProps<typeof RefundConsentModal>

function open(props: Partial<Props> = {}) {
  const onClose = vi.fn()
  const onConfirm = vi.fn()
  const all: Props = { open: true, onClose, onConfirm, locale: 'en', ...props }
  const { rerender } = render(<RefundConsentModal {...all} />)
  return {
    onClose,
    onConfirm,
    show: (isOpen: boolean) => rerender(<RefundConsentModal {...all} open={isOpen} />),
  }
}

const box = () => screen.getByRole('checkbox')
const pay = () => screen.getByRole('button', { name: 'Continue to payment' })

afterEach(cleanup)

describe('RefundConsentModal', () => {
  it('shows nothing while it is closed', () => {
    open({ open: false })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('says what is bought, what agreeing means, and where the refund policy is', () => {
    open({ productSummary: 'Mini Pack · 12 credits · $4.99' })
    const dialog = screen.getByRole('dialog', { name: 'Please confirm before paying' })
    expect(dialog).toHaveTextContent('Mini Pack · 12 credits · $4.99')
    expect(dialog).toHaveTextContent(
      'AI readings start generating immediately after payment, so partial refunds may not be possible once used. See the full refund policy for details.'
    )
    expect(dialog).toHaveTextContent('KR e-Commerce Act §17(2)(5) · EU CRD Art. 16(m)')
    const policy = screen.getByRole('link', { name: 'refund policy' })
    expect(policy).toHaveAttribute('href', '/policy/refund')
    expect(policy).toHaveAttribute('target', '_blank')
    expect(policy).toHaveAttribute('rel', 'noopener noreferrer')
  })

  it('goes on to payment only after the box is ticked by hand', () => {
    const { onConfirm } = open()
    expect(box()).not.toBeChecked()
    expect(pay()).toBeDisabled()
    fireEvent.click(pay())
    expect(onConfirm).not.toHaveBeenCalled()

    fireEvent.click(screen.getByText("I understand. I've reviewed the above and want to proceed."))
    expect(box()).toBeChecked()
    fireEvent.click(pay())
    expect(onConfirm).toHaveBeenCalledTimes(1)
  })

  it('forgets the tick when it closes', () => {
    const { show } = open()
    fireEvent.click(box())
    show(false)
    show(true)
    expect(box()).not.toBeChecked()
    expect(pay()).toBeDisabled()
  })

  it.each([
    ['Cancel', () => fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))],
    ['Escape', () => fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })],
    ['a tap beside it', () => fireEvent.click(screen.getByRole('dialog'))],
  ])('%s closes it and pays nothing', (_way, leave) => {
    const { onClose, onConfirm } = open()
    fireEvent.click(box())
    leave()
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('has its Korean words', () => {
    open({ locale: 'ko' })
    const dialog = screen.getByRole('dialog', { name: '결제 전 확인해주세요' })
    expect(dialog).toHaveTextContent('전자상거래법 §17 ②항 5호 · EU CRD Art. 16(m)')
    expect(screen.getByRole('button', { name: '결제하기' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '취소' })).toBeEnabled()
  })
})

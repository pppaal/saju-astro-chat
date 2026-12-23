/** "Rename" and "Delete" in the chat menus. */
import { useState } from 'react'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import PromptModal from '@/components/ui/PromptModal'
import { axe } from '../../a11y/axe-helper'

const onConfirm = vi.fn()

function Menu({ rename }: { rename: boolean }) {
  const [open, setOpen] = useState(false)
  const shared = {
    open,
    cancelLabel: 'Cancel',
    onClose: () => setOpen(false),
    onConfirm,
  }
  return (
    <>
      <button onClick={() => setOpen(true)}>Open</button>
      {rename ? (
        <PromptModal
          {...shared}
          mode="prompt"
          title="Rename chat"
          inputLabel="Chat name"
          initialValue="First chat"
          confirmLabel="Save"
        />
      ) : (
        <PromptModal
          {...shared}
          mode="confirm"
          title="Delete chat"
          message="You can’t undo this."
          confirmLabel="Delete"
          danger
        />
      )}
    </>
  )
}

const open = async (rename: boolean) => {
  const view = render(<Menu rename={rename} />)
  const button = screen.getByRole('button', { name: 'Open' })
  button.focus()
  fireEvent.click(button)
  return { ...view, button, dialog: await screen.findByRole('dialog') }
}

// The window's code comes when it opens. On a busy machine that takes longer than findBy waits.
beforeAll(() => import('@/components/ui/PromptWindow'))
beforeEach(() => {
  onConfirm.mockClear()
  vi.stubGlobal('scrollTo', vi.fn())
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('PromptModal: a question', () => {
  it('says what it asks, and only the button that says so means yes', async () => {
    const { baseElement, dialog } = await open(false)
    expect(dialog).toHaveAccessibleName('Delete chat')
    expect(dialog).toHaveAccessibleDescription('You can’t undo this.')
    expect((await axe(baseElement)).violations).toEqual([])
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))
    expect(onConfirm).toHaveBeenCalledTimes(1)
    expect(onConfirm).toHaveBeenCalledWith()
  })

  it.each([
    ['Cancel', () => fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))],
    ['Escape', () => fireEvent.keyDown(document, { key: 'Escape' })],
    ['a tap beside it', () => fireEvent.click(screen.getByRole('dialog'))],
  ])('does nothing after %s, and gives the focus back', async (_name, leave) => {
    const { button } = await open(false)
    leave()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(onConfirm).not.toHaveBeenCalled()
    expect(button).toHaveFocus()
  })
})

describe('PromptModal: one line to type', () => {
  it('is ready to type over the old name, and saves the new one without spaces around it', async () => {
    const { baseElement, dialog } = await open(true)
    const field = within(dialog).getByLabelText<HTMLInputElement>('Chat name')
    await waitFor(() => expect(field).toHaveFocus())
    expect(field).toHaveValue('First chat')
    expect([field.selectionStart, field.selectionEnd]).toEqual([0, 'First chat'.length])
    expect((await axe(baseElement)).violations).toEqual([])

    fireEvent.change(field, { target: { value: '  About work  ' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    expect(onConfirm).toHaveBeenCalledWith('About work')
  })

  it('does not save an empty name', async () => {
    const { dialog } = await open(true)
    const field = within(dialog).getByLabelText<HTMLInputElement>('Chat name')
    fireEvent.change(field, { target: { value: '   ' } })
    expect(within(dialog).getByRole('button', { name: 'Save' })).toBeDisabled()
    fireEvent.submit(field.form!)
    expect(onConfirm).not.toHaveBeenCalled()
  })
})

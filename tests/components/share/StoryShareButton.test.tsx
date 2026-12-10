import React from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'

const logError = vi.fn()
vi.mock('@/lib/logger', () => ({
  logger: { error: (...a: unknown[]) => logError(...a), warn: vi.fn(), info: vi.fn() },
}))

const toBlob = vi.fn()
vi.mock('html-to-image', () => ({
  toBlob: (...args: unknown[]) => toBlob(...args),
}))

import { StoryShareButton } from '@/components/share/StoryShareButton'
import { STORY_THEME_NIGHT } from '@/components/share/StoryShareFrame'

function renderButton() {
  return render(
    <StoryShareButton
      kind="tarot"
      isKo={false}
      theme={STORY_THEME_NIGHT}
      card={<div data-testid="safe-card">safe</div>}
      preload={['/images/tarot/fool.webp']}
      shareTitle="My DestinyPal Tarot Reading"
    />
  )
}

describe('StoryShareButton', () => {
  const originalImage = globalThis.Image
  const originalCreate = URL.createObjectURL
  const originalRevoke = URL.revokeObjectURL
  const originalShare = (navigator as Navigator & { share?: unknown }).share
  const originalCanShare = (navigator as Navigator & { canShare?: unknown }).canShare

  beforeEach(() => {
    toBlob.mockReset()
    logError.mockReset()
    toBlob.mockResolvedValue(new Blob(['x'], { type: 'image/png' }))
    class FakeImage {
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      set src(_v: string) {
        queueMicrotask(() => this.onload?.())
      }
    }
    globalThis.Image = FakeImage as unknown as typeof Image
    URL.createObjectURL = vi.fn(() => 'blob:story')
    URL.revokeObjectURL = vi.fn()
    vi.stubEnv('SOCIAL_IG_HANDLE', '')
  })

  afterEach(() => {
    cleanup()
    globalThis.Image = originalImage
    URL.createObjectURL = originalCreate
    URL.revokeObjectURL = originalRevoke
    Object.defineProperty(navigator, 'share', { value: originalShare, configurable: true })
    Object.defineProperty(navigator, 'canShare', { value: originalCanShare, configurable: true })
    vi.unstubAllEnvs()
  })

  it('renders nothing off-screen until tapped', () => {
    renderButton()
    expect(screen.getByRole('button', { name: 'Story size (9:16)' })).toBeInTheDocument()
    expect(screen.queryByTestId('story-share-frame')).not.toBeInTheDocument()
    expect(toBlob).not.toHaveBeenCalled()
  })

  it('captures a 1080x1920 frame around the safe card and shows a 9:16 preview', async () => {
    renderButton()
    fireEvent.click(screen.getByRole('button', { name: 'Story size (9:16)' }))
    await waitFor(() => expect(screen.getByRole('dialog')).toBeInTheDocument())

    expect(toBlob).toHaveBeenCalledTimes(1)
    const [node, opts] = toBlob.mock.calls[0] as [HTMLElement, Record<string, unknown>]
    expect(node.getAttribute('data-testid')).toBe('story-share-frame')
    expect(opts).toMatchObject({ width: 1080, height: 1920, pixelRatio: 1 })
    expect(node.querySelector('[data-testid="safe-card"]')).not.toBeNull()
    expect(screen.getByAltText('Story image preview')).toHaveAttribute('src', 'blob:story')
  })

  it('shares the PNG as a file when the device supports it', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'share', { value: share, configurable: true })
    Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true })
    renderButton()
    fireEvent.click(screen.getByRole('button', { name: 'Story size (9:16)' }))
    await waitFor(() => screen.getByRole('button', { name: 'Share to story' }))
    fireEvent.click(screen.getByRole('button', { name: 'Share to story' }))
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1))
    const arg = share.mock.calls[0]?.[0] as { files: File[]; title: string }
    expect(arg.files[0]?.name).toMatch(/^destinypal-tarot-story-\d+\.png$/)
    expect(arg.files[0]?.type).toBe('image/png')
    expect(arg.title).toBe('My DestinyPal Tarot Reading')
  })

  it('saves the image via a download link when sharing is unavailable', async () => {
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    renderButton()
    fireEvent.click(screen.getByRole('button', { name: 'Story size (9:16)' }))
    await waitFor(() => screen.getByRole('button', { name: 'Save image' }))
    expect(screen.queryByRole('button', { name: 'Share to story' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Save image' }))
    expect(click).toHaveBeenCalledTimes(1)
    click.mockRestore()
  })

  it('shows an error and returns to idle when capture fails', async () => {
    toBlob.mockRejectedValueOnce(new Error('boom'))
    renderButton()
    fireEvent.click(screen.getByRole('button', { name: 'Story size (9:16)' }))
    await waitFor(() =>
      expect(screen.getByText('Could not create the story image. Please try again.')).toBeVisible()
    )
    expect(logError).toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('closes the preview and revokes the object URL', async () => {
    renderButton()
    fireEvent.click(screen.getByRole('button', { name: 'Story size (9:16)' }))
    await waitFor(() => screen.getByRole('dialog'))
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:story')
  })

  it('prints the configured @handle on the story frame', async () => {
    vi.stubEnv('SOCIAL_IG_HANDLE', '@destinypal')
    renderButton()
    fireEvent.click(screen.getByRole('button', { name: 'Story size (9:16)' }))
    await waitFor(() => screen.getByRole('dialog'))
    expect(screen.getByTestId('story-handle')).toHaveTextContent('@destinypal')
  })
})

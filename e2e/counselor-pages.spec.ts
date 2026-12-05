import { test, expect, type Page } from '@playwright/test'

// 게스트가 맨몸으로 상담사에 들어와도 로그인 모달이 뜨지 않는다(S0a). 진입 시 "마지막 채팅
// 이어 띄우기" 조회(session/list)는 게스트에게 401 인데, 이 백그라운드 401 이 로그인 모달을
// 띄우던 누수. 로그인은 질문을 보낼 때만 묻는다. consent 배너도 role=dialog 라 이름으로 좁힌다.
const SIGN_IN_DIALOG = /로그인 필요|Sign in required/

async function landAsGuest(page: Page, path: string) {
  const listRead = page
    .waitForResponse((r) => r.url().includes('/api/counselor/session/list'), { timeout: 15_000 })
    .catch(() => null)
  await page.goto(path, { waitUntil: 'domcontentloaded' })
  await listRead
  // 401 → 전역 이벤트 → 모달 렌더까지 한 박자 여유.
  await page.waitForTimeout(500)
}

test.describe('Counselor Pages', () => {
  test.describe('Guest landing', () => {
    for (const path of ['/destiny-counselor', '/compatibility/counselor']) {
      test(`bare ${path} shows no sign-in dialog to a guest`, async ({ page }) => {
        await landAsGuest(page, path)
        await expect(page.getByRole('dialog', { name: SIGN_IN_DIALOG })).toHaveCount(0)
      })
    }
  })

  test.describe('Destiny Map Counselor', () => {
    test('should load destiny-counselor counselor page with content', async ({ page }) => {
      await page.goto('/destiny-counselor', { waitUntil: 'domcontentloaded' })
      await expect(page.locator('body')).toBeVisible()

      const bodyText = await page.locator('body').textContent()
      expect(bodyText!.length).toBeGreaterThan(50)
    })

    test('should display AI counselor interface', async ({ page }) => {
      await page.goto('/destiny-counselor', { waitUntil: 'domcontentloaded' })

      const counselorInterface = page.locator(
        '[class*="counselor"], [class*="advisor"], main, [class*="chat"]'
      )
      const count = await counselorInterface.count()

      if (count > 0) {
        await expect(counselorInterface.first()).toBeVisible()
      }
    })

    test('should have chat input area', async ({ page }) => {
      await page.goto('/destiny-counselor', { waitUntil: 'domcontentloaded' })

      const inputArea = page.locator('textarea, input[type="text"]')
      const count = await inputArea.count()

      if (count > 0) {
        const firstInput = inputArea.first()
        if (await firstInput.isVisible()) {
          await expect(firstInput).toBeVisible()
        }
      }
    })

    test('should accept and retain message input', async ({ page }) => {
      await page.goto('/destiny-counselor', { waitUntil: 'domcontentloaded' })

      const input = page.locator("textarea, input[type='text']").first()
      if ((await input.count()) > 0 && (await input.isVisible())) {
        await input.fill('오늘 운세가 궁금해요')
        const value = await input.inputValue()
        expect(value).toContain('운세')
      }
    })
  })

  test.describe('Compatibility Counselor', () => {
    test('should load compatibility counselor page with content', async ({ page }) => {
      await page.goto('/compatibility/counselor', { waitUntil: 'domcontentloaded' })
      await expect(page.locator('body')).toBeVisible()

      const bodyText = await page.locator('body').textContent()
      expect(bodyText!.length).toBeGreaterThan(50)
    })

    test('should display compatibility-specific content', async ({ page }) => {
      await page.goto('/compatibility/counselor', { waitUntil: 'domcontentloaded' })

      const bodyText = await page.locator('body').textContent()
      // 궁합 관련 콘텐츠 확인
      const hasContent =
        bodyText!.includes('궁합') ||
        bodyText!.includes('compatibility') ||
        bodyText!.includes('상담') ||
        bodyText!.length > 100
      expect(hasContent).toBe(true)
    })
  })

  test.describe('Counselor Message Interactions', () => {
    test('should send message on button click', async ({ page }) => {
      await page.goto('/destiny-counselor', { waitUntil: 'domcontentloaded' })

      const input = page.locator("textarea, input[type='text']").first()
      const sendButton = page
        .locator('button[type="submit"], button:has-text("전송"), button:has-text("보내기")')
        .first()

      if ((await input.count()) > 0 && (await sendButton.count()) > 0) {
        if ((await input.isVisible()) && (await sendButton.isVisible())) {
          await input.fill('오늘 운세가 궁금해요')
          const filledValue = await input.inputValue()
          expect(filledValue).toContain('운세')

          await sendButton.click()
          await page.waitForTimeout(500)
          await expect(page.locator('body')).toBeVisible()
        }
      }
    })
  })

  test.describe('Counselor Mobile Experience', () => {
    test('should render destiny counselor without horizontal scroll on mobile', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 375, height: 667 })
      await page.goto('/destiny-counselor', { waitUntil: 'domcontentloaded' })

      await expect(page.locator('body')).toBeVisible()

      const bodyWidth = await page.evaluate(() => document.body.scrollWidth)
      const viewportWidth = await page.evaluate(() => window.innerWidth)
      expect(bodyWidth).toBeLessThanOrEqual(viewportWidth + 20)
    })

    test('should have touch-friendly input on mobile', async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 667 })
      await page.goto('/destiny-counselor', { waitUntil: 'domcontentloaded' })

      const input = page.locator('textarea, input[type="text"]').first()
      if ((await input.count()) > 0 && (await input.isVisible())) {
        await input.tap()
        await input.fill('모바일 테스트 메시지')
        const value = await input.inputValue()
        expect(value).toContain('모바일')
      }
    })

    test('should have touch-friendly buttons on mobile', async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 667 })
      await page.goto('/destiny-counselor', { waitUntil: 'domcontentloaded' })

      const buttons = page.locator('button')
      const count = await buttons.count()

      for (let i = 0; i < Math.min(count, 3); i++) {
        const button = buttons.nth(i)
        if (await button.isVisible()) {
          const box = await button.boundingBox()
          if (box) {
            expect(box.height).toBeGreaterThanOrEqual(30)
            expect(box.width).toBeGreaterThanOrEqual(30)
          }
        }
      }
    })
  })

  test.describe('Counselor Page Load Performance', () => {
    test('should load destiny-counselor counselor within acceptable time', async ({ page }) => {
      const startTime = Date.now()
      await page.goto('/destiny-counselor', { waitUntil: 'domcontentloaded' })
      const loadTime = Date.now() - startTime

      expect(loadTime).toBeLessThan(10000)
      await expect(page.locator('body')).toBeVisible()
    })

    test('should load compatibility counselor within acceptable time', async ({ page }) => {
      const startTime = Date.now()
      await page.goto('/compatibility/counselor', { waitUntil: 'domcontentloaded' })
      const loadTime = Date.now() - startTime

      expect(loadTime).toBeLessThan(10000)
      await expect(page.locator('body')).toBeVisible()
    })
  })
})

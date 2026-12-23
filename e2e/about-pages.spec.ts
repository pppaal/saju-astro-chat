import { test, expect } from '@playwright/test'

test.describe('About Pages', () => {
  test.describe('About Main Page', () => {
    test('should load about page successfully', async ({ page }) => {
      await page.goto('/about', { waitUntil: 'domcontentloaded' })
      await expect(page.locator('body')).toBeVisible()

      const bodyText = await page.locator('body').textContent()
      expect(bodyText!.length).toBeGreaterThan(50)

      // About page should have content
      const hasAboutContent =
        bodyText!.includes('소개') ||
        bodyText!.includes('About') ||
        bodyText!.includes('서비스') ||
        bodyText!.includes('사주')
      expect(hasAboutContent).toBe(true)
    })

    test('should display about content with headings', async ({ page }) => {
      await page.goto('/about', { waitUntil: 'domcontentloaded' })

      const headings = page.locator('h1, h2, h3')
      const count = await headings.count()
      expect(count).toBeGreaterThan(0)
    })
  })

  test.describe('An address under /about that has no page', () => {
    test('should say so and lead back', async ({ page }) => {
      const response = await page.goto('/about/features', { waitUntil: 'domcontentloaded' })
      expect(response?.status()).toBe(404)
      await expect(page.locator('h1').first()).toBeVisible()
      await expect(page.locator('main a[href="/"]').first()).toBeVisible()
    })
  })

  test.describe('FAQ Page', () => {
    test('should load FAQ page with content', async ({ page }) => {
      await page.goto('/faq', { waitUntil: 'domcontentloaded' })
      await expect(page.locator('body')).toBeVisible()

      const bodyText = await page.locator('body').textContent()
      expect(bodyText!.length).toBeGreaterThan(100)

      // FAQ page should have question-related content
      const hasFAQContent =
        bodyText!.includes('질문') ||
        bodyText!.includes('자주') ||
        bodyText!.includes('FAQ') ||
        bodyText!.includes('문의')
      expect(hasFAQContent).toBe(true)
    })

    test('should expand FAQ on click', async ({ page }) => {
      await page.goto('/faq', { waitUntil: 'domcontentloaded' })

      const first = page.locator('main details').first()
      const answer = first.locator('p').first()
      await expect(answer).toBeHidden()
      await first.locator('summary').click()
      await expect(answer).toBeVisible()
    })
  })

  test.describe('Contact Page', () => {
    test('should load contact page with content', async ({ page }) => {
      await page.goto('/contact', { waitUntil: 'domcontentloaded' })
      await expect(page.locator('body')).toBeVisible()

      const bodyText = await page.locator('body').textContent()
      expect(bodyText!.length).toBeGreaterThan(50)

      // Contact page should have contact-related content
      const hasContactContent =
        bodyText!.includes('문의') ||
        bodyText!.includes('Contact') ||
        bodyText!.includes('연락') ||
        bodyText!.includes('이메일')
      expect(hasContactContent).toBe(true)
    })

    test('should have form or contact info', async ({ page }) => {
      await page.goto('/contact', { waitUntil: 'domcontentloaded' })

      const formElements = page.locator('form, input, textarea, a[href*="mailto"]')
      const count = await formElements.count()
      expect(count).toBeGreaterThan(0)
    })
  })

  // Search engines read a page as it comes. With a loading.tsx the text is hidden until a script runs.
  test.describe('Text without scripts', () => {
    test.use({ javaScriptEnabled: false })

    for (const path of [
      '/about',
      '/faq',
      '/contact',
      '/policy/terms',
      '/policy/privacy',
      '/policy/refund',
    ]) {
      test(`should be there on ${path}`, async ({ page }) => {
        await page.goto(path, { waitUntil: 'domcontentloaded' })
        expect((await page.locator('main').innerText()).length).toBeGreaterThan(500)
      })
    }
  })

  test.describe('About Mobile Experience', () => {
    test('should be responsive on mobile - about page', async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 667 })
      await page.goto('/about', { waitUntil: 'domcontentloaded' })

      await expect(page.locator('body')).toBeVisible()

      const bodyWidth = await page.evaluate(() => document.body.scrollWidth)
      const viewportWidth = await page.evaluate(() => window.innerWidth)
      expect(bodyWidth).toBeLessThanOrEqual(viewportWidth + 20)
    })

    test('should be responsive on mobile - FAQ page', async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 667 })
      await page.goto('/faq', { waitUntil: 'domcontentloaded' })

      await expect(page.locator('body')).toBeVisible()

      const bodyWidth = await page.evaluate(() => document.body.scrollWidth)
      const viewportWidth = await page.evaluate(() => window.innerWidth)
      expect(bodyWidth).toBeLessThanOrEqual(viewportWidth + 20)
    })

    test('should be responsive on mobile - contact page', async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 667 })
      await page.goto('/contact', { waitUntil: 'domcontentloaded' })

      await expect(page.locator('body')).toBeVisible()

      const bodyWidth = await page.evaluate(() => document.body.scrollWidth)
      const viewportWidth = await page.evaluate(() => window.innerWidth)
      expect(bodyWidth).toBeLessThanOrEqual(viewportWidth + 20)
    })
  })

  // 390 x 664 is what an iPhone shows of a page while the browser's bars are there.
  test.describe('The cookie question leaves the main button free', () => {
    for (const [width, height] of [
      [390, 664],
      [844, 390],
    ]) {
      test(`on /about, at ${width} x ${height}`, async ({ page }) => {
        await page.setViewportSize({ width, height })
        await page.goto('/about', { waitUntil: 'domcontentloaded' })
        const card = page.locator('[data-bottom-card="consent"]')
        await expect(card).toBeVisible({ timeout: 30_000 })
        const button = await page.locator('main a[href="/calendar"]').first().boundingBox()
        const over = await card.boundingBox()
        expect(button!.y + button!.height).toBeLessThanOrEqual(height)
        expect(button!.y + button!.height <= over!.y || button!.x + button!.width <= over!.x).toBe(
          true
        )
      })
    }
  })

  test.describe('About Page Load Performance', () => {
    test('should load about page within acceptable time', async ({ page }) => {
      const startTime = Date.now()
      await page.goto('/about', { waitUntil: 'domcontentloaded' })
      const loadTime = Date.now() - startTime

      expect(loadTime).toBeLessThan(10000)
      await expect(page.locator('body')).toBeVisible()
    })

    test('should load FAQ page within acceptable time', async ({ page }) => {
      const startTime = Date.now()
      await page.goto('/faq', { waitUntil: 'domcontentloaded' })
      const loadTime = Date.now() - startTime

      expect(loadTime).toBeLessThan(10000)
      await expect(page.locator('body')).toBeVisible()
    })
  })
})

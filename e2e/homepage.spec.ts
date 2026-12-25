import { test, expect } from '@playwright/test'

test.describe('Homepage & Navigation', () => {
  test('should load homepage successfully', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' })

    // Check page loads without errors
    const title = await page.title()
    expect(title.length).toBeGreaterThan(0)

    // Check main content is visible
    const mainContent = page.locator('main, body')
    await expect(mainContent.first()).toBeVisible()

    // Verify homepage has actual content
    const bodyText = await page.locator('body').textContent()
    expect(bodyText!.length).toBeGreaterThan(100)
  })

  test('should display navigation menu', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' })

    // Check navigation or header is present
    const nav = page.locator("nav, header, [role='navigation']")
    const count = await nav.count()
    expect(count).toBeGreaterThan(0)

    // Verify navigation has links
    const links = page.locator('nav a, header a')
    const linkCount = await links.count()
    expect(linkCount).toBeGreaterThan(0)
  })

  test('old addresses still lead to a page that lives', async ({ request }) => {
    // Without a browser: the pages behind them have tests of their own.
    for (const [old, now] of [
      ['/saju', '/integrated-report'],
      ['/destiny-map', '/destiny-counselor'],
    ]) {
      const answer = await request.get(old, { maxRedirects: 0 })
      expect(answer.status()).toBe(308)
      expect(new URL(answer.headers().location, answer.url()).pathname).toBe(now)
    }
  })

  test('should open the tarot page', async ({ page }) => {
    await page.goto('/tarot', { waitUntil: 'domcontentloaded' })
    await expect(page).toHaveURL(/\/tarot/)
    await expect(page.locator('body')).toContainText(/tarot|타로/i)
  })

  test('should be responsive on mobile', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 })
    await page.goto('/', { waitUntil: 'domcontentloaded' })

    // Check page renders on mobile viewport
    await expect(page.locator('body')).toBeVisible()

    // No horizontal scroll
    const bodyWidth = await page.evaluate(() => document.body.scrollWidth)
    const viewportWidth = await page.evaluate(() => window.innerWidth)
    expect(bodyWidth).toBeLessThanOrEqual(viewportWidth + 10)
  })

  test('should have proper meta tags for SEO', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' })

    // Check viewport meta tag
    const viewportMeta = page.locator('meta[name="viewport"]')
    const count = await viewportMeta.count()
    expect(count).toBeGreaterThan(0)

    const content = await viewportMeta.getAttribute('content')
    expect(content).toContain('width=device-width')
  })

  test('should show one link for every thing people can do here', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    for (const place of [
      '/calendar',
      '/destiny-counselor',
      '/tarot/daily',
      '/compatibility/free',
    ]) {
      await expect(page.locator(`main nav a[href^="${place}"]`)).toHaveCount(1)
    }
  })

  test('should have clickable links that work', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' })

    // Find first internal link and click it
    const internalLinks = page.locator('a[href^="/"]').first()
    if ((await internalLinks.count()) > 0) {
      const href = await internalLinks.getAttribute('href')
      await internalLinks.click()
      await page.waitForLoadState('domcontentloaded')

      // Should have navigated
      expect(page.url()).toContain(href!.split('?')[0])
    }
  })
})

test.describe('Static Pages', () => {
  test('should load about page with content', async ({ page }) => {
    await page.goto('/about', { waitUntil: 'domcontentloaded' })
    await expect(page.locator('body')).toBeVisible()

    const bodyText = await page.locator('body').textContent()
    expect(bodyText!.length).toBeGreaterThan(50)

    // About page should have headings
    const headings = page.locator('h1, h2, h3')
    const headingCount = await headings.count()
    expect(headingCount).toBeGreaterThan(0)
  })

  test('should load pricing page with pricing info', async ({ page }) => {
    await page.goto('/pricing', { waitUntil: 'domcontentloaded' })
    await expect(page.locator('body')).toBeVisible()

    const bodyText = await page.locator('body').textContent()
    expect(bodyText!.length).toBeGreaterThan(50)

    // Pricing page should have price-related content
    const hasPricingContent =
      bodyText!.includes('credits') ||
      bodyText!.includes('₩') ||
      bodyText!.includes('가격') ||
      bodyText!.includes('구독') ||
      bodyText!.includes('프리미엄') ||
      bodyText!.includes('Premium') ||
      bodyText!.includes('Price')
    expect(hasPricingContent).toBe(true)
  })

  test('should load FAQ page with questions', async ({ page }) => {
    await page.goto('/faq', { waitUntil: 'domcontentloaded' })
    await expect(page.locator('body')).toBeVisible()

    // Should have question/answer content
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

  test('should load privacy policy with legal text', async ({ page }) => {
    await page.goto('/policy/privacy', { waitUntil: 'domcontentloaded' })
    await expect(page.locator('body')).toBeVisible()

    const bodyText = await page.locator('body').textContent()
    expect(bodyText!.length).toBeGreaterThan(200)

    // Privacy policy should have privacy-related content
    const hasPrivacyContent =
      bodyText!.includes('개인정보') ||
      bodyText!.includes('Privacy') ||
      bodyText!.includes('정보') ||
      bodyText!.includes('보호')
    expect(hasPrivacyContent).toBe(true)
  })

  test('should load terms of service with legal text', async ({ page }) => {
    await page.goto('/policy/terms', { waitUntil: 'domcontentloaded' })
    await expect(page.locator('body')).toBeVisible()

    const bodyText = await page.locator('body').textContent()
    expect(bodyText!.length).toBeGreaterThan(200)

    // Terms should have terms-related content
    const hasTermsContent =
      bodyText!.includes('이용약관') ||
      bodyText!.includes('Terms') ||
      bodyText!.includes('서비스') ||
      bodyText!.includes('약관')
    expect(hasTermsContent).toBe(true)
  })

  test('should load contact page with a way to write to us', async ({ page }) => {
    await page.goto('/contact', { waitUntil: 'domcontentloaded' })
    await expect(page.locator('main a[href^="mailto:"]').first()).toBeVisible()
  })
})

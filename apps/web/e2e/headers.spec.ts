import { expect, test } from '@playwright/test';

test('the built app answers with the framing and transport headers', async ({ page }) => {
  for (const path of ['/', '/demo', '/entrar']) {
    const response = await page.goto(path);
    expect(response?.headers()['x-frame-options']).toBe('DENY');
    expect(response?.headers()['strict-transport-security']).toContain('max-age=');
    await expect(page.locator('h1').first()).toBeVisible();
  }
});

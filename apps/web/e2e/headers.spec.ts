import { expect, test } from '@playwright/test';

test('the built demo runs under its CSP without violations', async ({ page }) => {
  const violations: string[] = [];
  await page.exposeFunction('reportViolation', (text: string) => { violations.push(text); });
  await page.addInitScript(() => document.addEventListener('securitypolicyviolation', event =>
    void (window as unknown as { reportViolation(text: string): void }).reportViolation(`${event.violatedDirective} ${event.blockedURI}`)));
  for (const path of ['/', '/demo', '/entrar', '/comecar']) {
    const response = await page.goto(path);
    expect(response?.headers()['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(response?.headers()['strict-transport-security']).toContain('max-age=');
    await expect(page.locator('h1').first()).toBeVisible();
  }
  expect(violations).toEqual([]);
});

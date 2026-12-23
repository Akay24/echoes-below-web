import { test, expect } from '@playwright/test';

test('Echoes Below 3D loads and enters dive cleanly', async ({ page }) => {
  const errs: string[] = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __ECHOES_BELOW__?: { state: string } }).__ECHOES_BELOW__?.state === 'MENU', { timeout: 12_000 });
  await page.click('#btn-play');
  await page.waitForFunction(() => (window as unknown as { __ECHOES_BELOW__?: { state: string } }).__ECHOES_BELOW__?.state === 'PLAYING', { timeout: 8_000 });
  expect(errs).toEqual([]);
});

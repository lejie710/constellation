import { expect, test } from '@playwright/test';

test('the built page loads, runs its script and asks the question', async ({ page }) => {
  const failures: string[] = [];
  page.on('pageerror', (error) => failures.push(error.message));
  page.on('requestfailed', (request) => failures.push(request.url()));

  await page.goto('./');

  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'What is over Penang right now?',
  );
  const status = page.locator('#status');
  await expect(status).toHaveAttribute('data-ready', 'true');
  await expect(status).toContainText('Objects drawn: 0.');
  expect(failures).toEqual([]);
});

test('the page asks for nothing outside its own address', async ({ page }) => {
  const outside: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).hostname !== '127.0.0.1') outside.push(request.url());
  });

  await page.goto('./');
  await expect(page.locator('#status')).toHaveAttribute('data-ready', 'true');

  expect(outside).toEqual([]);
});

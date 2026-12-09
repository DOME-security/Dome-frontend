import { expect, test } from '@playwright/test';
import { installFakes } from './fakes';
import { failOnConsoleErrors } from './helpers';
import { COMMIT, mockApi } from './mock-api';

failOnConsoleErrors();

test('wave: attestations come from the ledger, with stellar.expert links, and no API calls', async ({ page }) => {
  await installFakes(page, { attestation: { commit: COMMIT, verdict: 'clean', report: 'd'.repeat(64) } });
  const requests = await mockApi(page);
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Stellar Wave' }).click();

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Stellar Wave repositories');
  await expect(page.getByText('No known pattern found', { exact: true })).toHaveCount(4);
  await expect(page.getByRole('link', { name: 'CCHL…TZUY' })).toHaveAttribute(
    'href',
    /^https:\/\/stellar\.expert\/explorer\/testnet\/contract\/CCHL/,
  );
  const frontend = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: 'DOME-security/Dome-frontend' }) });
  await expect(frontend.getByRole('link', { name: 'GCCC…CCCC' })).toHaveAttribute(
    'href',
    /^https:\/\/stellar\.expert\/explorer\/testnet\/account\/G/,
  );
  await expect(page.getByText('Testnet demo data.')).toBeVisible();
  expect(requests).toHaveLength(0);
});

test('wave: a repository with no attestation says so and offers a check', async ({ page }) => {
  await installFakes(page, { attestation: null });
  await mockApi(page);
  await page.goto('/wave');
  await expect(page.getByText('No attestation on the ledger yet.')).toHaveCount(4);
  await page.getByRole('link', { name: 'Check it now' }).first().click();
  await expect(page).toHaveURL('/check/repo');
});

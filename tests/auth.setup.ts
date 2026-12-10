import { test as setup } from '@playwright/test';
import fs from 'fs';
import { SESSION_FILE, SESSION_MAX_AGE_HOURS } from '../utils/session';

setup('sign in by hand and save the session', async ({ page }) => {
  setup.setTimeout(5 * 60_000);

  // Reuse a recent session. "npm run login" deletes the file first to force a new sign-in.
  if (fs.existsSync(SESSION_FILE)) {
    const ageHours = (Date.now() - fs.statSync(SESSION_FILE).mtimeMs) / 3_600_000;
    if (ageHours < SESSION_MAX_AGE_HOURS) return;
  }

  const appUrl = process.env.CRM_APP_URL;
  if (!appUrl) throw new Error('CRM_APP_URL is not set. Add it to .env.');

  console.log('Sign in in the browser window and approve the Authenticator prompt.');
  await page.goto(appUrl);

  // Sign-in is finished once we are back on the CRM host at main.aspx.
  const crmHost = new URL(appUrl).host;
  await page.waitForURL((url) => url.host === crmHost && url.pathname.endsWith('main.aspx'), {
    timeout: 5 * 60_000,
  });
  await page.waitForLoadState('load');
  await page.waitForTimeout(3_000);

  await page.context().storageState({ path: SESSION_FILE });
});

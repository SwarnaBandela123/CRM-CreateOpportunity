import { test as base } from '@playwright/test';
import { CrmApp } from '../pages/crm-app.page';
import { OpportunityPage } from '../pages/opportunity.page';
import { NewOpportunityPage } from '../pages/new-opportunity.page';

export const test = base.extend<{ crm: CrmApp; opp: OpportunityPage; form: NewOpportunityPage }>({
  // Dismiss pop-ups that Dynamics shows a few seconds after load and that block clicks.
  // Never handle the "Unsaved changes" dialog here: "Save and continue" would write data.
  page: async ({ page }, use) => {
    // noWaitAfter: Dynamics can show a chain of tips, so don't wait for each one to disappear.
    await page.addLocatorHandler(page.getByRole('button', { name: 'Got it' }), (button) => button.click(), {
      noWaitAfter: true,
    });
    const scriptError = page.getByRole('dialog').filter({ hasText: 'Script Error' });
    await page.addLocatorHandler(
      scriptError,
      async (dialog) => {
        base.info().annotations.push({ type: 'script-error', description: 'Dynamics showed a Script Error dialog.' });
        await dialog.getByRole('button', { name: 'OK' }).click();
      },
      { noWaitAfter: true },
    );
    await use(page);
  },
  crm: async ({ page }, use) => {
    await use(new CrmApp(page));
  },
  opp: async ({ page, crm }, use) => {
    await use(new OpportunityPage(page, crm));
  },
  form: async ({ page }, use) => {
    await use(new NewOpportunityPage(page));
  },
});

export { expect } from '@playwright/test';

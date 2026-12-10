import fs from 'fs';
import path from 'path';
import { test, expect } from '../fixtures/crm.fixture';
import { NewOpportunityPage } from '../pages/new-opportunity.page';

const CREATED_FILE = path.resolve(__dirname, '..', 'test-data', 'created-opportunity.json');

// Fields that have a default value on a new form, so they never show a required message.
const DEFAULTED_REQUIRED = ['Sales Stage', 'Pre-Sales Support', 'Win Probability', 'Salesperson'];

test.describe('Create opportunity: blocked saves and limits (no record is created)', () => {
  // These tests click Save and rely on Dynamics blocking it. If a rule changes and a save goes
  // through, a retry would create a second record, so they never retry.
  test.describe.configure({ retries: 0 });

  test('CR_02 save is blocked when Project Name is empty', async ({ opp, form }) => {
    await opp.openNewForm();
    await form.fillRequired(['Project Name']);
    await form.save();
    await expect(form.requiredMessage('Project Name')).toBeVisible();
    await expect(form.requiredMessage('Buyer')).toHaveCount(0);
    await form.expectStillNewAndUnsaved();
  });

  test('CR_03 save is blocked when Buyer is empty', async ({ opp, form }) => {
    await opp.openNewForm();
    await form.fillRequired(['Buyer']);
    await form.save();
    await expect(form.requiredMessage('Buyer')).toBeVisible();
    await expect(form.requiredMessage('Project Name')).toHaveCount(0);
    await form.expectStillNewAndUnsaved();
  });

  test.skip('CR_04 save is blocked when Sales Stage is empty', async () => {
    // Not possible in the UI: Sales Stage defaults to "6 - Identified" and has no blank option.
  });

  test('CR_02 to CR_04 an empty form shows a message for every required field', async ({ opp, form }) => {
    await opp.openNewForm();
    await form.save();
    for (const field of NewOpportunityPage.REQUIRED_WITHOUT_DEFAULT) {
      await expect(form.requiredMessage(field), `${field} should show a required message`).toBeVisible();
    }
    for (const field of DEFAULTED_REQUIRED) {
      await expect(form.requiredMessage(field), `${field} has a default, so no message`).toHaveCount(0);
    }
    await form.expectStillNewAndUnsaved();
  });

  test('FV_01 Project Name stops at 300 characters', async ({ opp, page }) => {
    await opp.openNewForm();
    const name = page.getByRole('textbox', { name: 'Project Name' });
    await name.fill('n'.repeat(301));
    expect((await name.inputValue()).length).toBe(300);
  });

  test('FV_05 Estimated Revenue shows an error for text', async ({ opp, form, page }) => {
    await opp.openNewForm();
    await form.fillRevenue('abc');
    await page.keyboard.press('Tab');
    // Dynamics keeps the text on screen and shows an error under the field. Save is not clicked.
    await expect(page.getByText(/Estimated Revenue: Enter an amount between/)).toBeVisible();
  });

  test('FV_04 a link of 1,001 characters shows the 1,000-character error', async ({ opp, page }) => {
    await opp.openNewForm();
    const link = page.getByRole('textbox', { name: 'Highspot Link' });
    await link.fill('https://example.com/' + 'a'.repeat(1001 - 20));
    await page.keyboard.press('Tab');
    // Dynamics keeps the text on screen and shows an error under the field. Save is not clicked.
    await expect(
      page.getByText('Highspot Link: You have exceeded the maximum number of 1000 characters in this field.'),
    ).toBeVisible();
  });

  test('CR_08 leaving a new form with changes shows the unsaved-changes prompt', async ({ opp, form, page }) => {
    await opp.openNewForm();
    await form.fillName('AUTO-unsaved-prompt-test');
    const prompt = page.getByRole('dialog').filter({ hasText: 'Unsaved changes' });
    const leave = () => page.getByRole('treeitem', { name: 'Accounts', exact: true }).click();

    // Closing the prompt keeps the form and its data.
    await leave();
    await expect(prompt).toBeVisible();
    await prompt.getByRole('button', { name: /close/i }).click();
    await expect(prompt).toBeHidden();
    await expect(page.getByRole('textbox', { name: 'Project Name' })).toHaveValue('AUTO-unsaved-prompt-test');

    // Discard leaves the form. "Save and continue" is never clicked.
    await leave();
    await prompt.getByRole('button', { name: 'Discard changes' }).click();
    await expect(page.getByRole('textbox', { name: 'Project Name' })).toBeHidden();
  });
});

test.describe('Create opportunity: the one saved record', () => {
  // A retry after a save would create a second record, so this test never retries.
  test.describe.configure({ retries: 0 });

  test('CR_01 CR_07 FV_01 FV_02 FV_03 create one opportunity with a 300-character name and a 1,000-character link', async ({ opp, form, page }) => {
    test.setTimeout(300_000);
    const stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
    const prefix = `AUTO-${stamp}`;
    const name = `${prefix} & < > " ' / é ü ñ `.padEnd(300, 'x');
    const highspot = 'https://example.com/'.padEnd(1000, 'a');
    expect(name).toHaveLength(300);
    expect(highspot).toHaveLength(1000);

    await opp.openNewForm();
    await form.fillRequired(['Project Name']);
    await form.fillName(name);
    await form.fillHighspotLink(highspot);

    // The form holds exactly what was typed before anything is saved.
    await expect(page.getByRole('textbox', { name: 'Project Name' })).toHaveValue(name);
    await expect(page.getByRole('textbox', { name: 'Highspot Link' })).toHaveValue(highspot);

    if (process.env.CREATE_RECORD !== '1') {
      test.info().annotations.push({ type: 'dry-run', description: 'Stopped before Save. Set CREATE_RECORD=1 to create the record.' });
      return;
    }

    // Only one record is ever created. Delete the file on purpose to allow another one.
    if (fs.existsSync(CREATED_FILE)) {
      throw new Error(`${CREATED_FILE} exists, so the test opportunity was already created or a save was tried. Not saving again.`);
    }

    // Write the file before clicking Save. If the save goes through but the page is too slow
    // to confirm it, the file still blocks a second save.
    const record = { status: 'save-started', name, prefix, startedAt: new Date().toISOString() };
    fs.mkdirSync(path.dirname(CREATED_FILE), { recursive: true });
    fs.writeFileSync(CREATED_FILE, JSON.stringify(record, null, 2));

    await form.save();
    await expect(page).toHaveURL(/[?&]id=/, { timeout: 60_000 });
    const url = page.url().replace(/appid=[^&]+/, 'appid=<hidden>');
    fs.writeFileSync(CREATED_FILE, JSON.stringify({ ...record, status: 'created', createdAt: new Date().toISOString(), url }, null, 2));
    test.info().annotations.push({ type: 'created', description: `Created opportunity ${prefix}` });
  });
});

test.describe('Create opportunity: the saved record (read only)', () => {
  test('CR_01 FV_01 FV_02 FV_03 the saved record keeps every value exactly', async ({ opp, page }) => {
    test.skip(!fs.existsSync(CREATED_FILE), 'The test opportunity has not been created yet.');
    const created = JSON.parse(fs.readFileSync(CREATED_FILE, 'utf8')) as { name: string; url?: string; prefix: string };
    if (!created.url) {
      throw new Error(
        `A save was started for ${created.prefix} but never confirmed. Look for it in UAT, then either ` +
          'add its URL to test-data/created-opportunity.json or delete that file.',
      );
    }
    const id = new URL(created.url).searchParams.get('id')!;
    const highspot = 'https://example.com/'.padEnd(1000, 'a');

    await opp.openRecordById(id);
    // A 300-character name with special characters comes back unchanged.
    await expect(page.getByRole('textbox', { name: 'Project Name' })).toHaveValue(created.name, { timeout: 60_000 });
    // On a saved record Highspot Link is a URL control, which has no textbox role.
    await expect(page.locator('[data-id="new_highspotlink.fieldControl-url-text-input"]')).toHaveValue(highspot);
    // The record is open and has an ID, so it was created, not left as a draft.
    await expect(page.getByText(/- Unsaved/)).toHaveCount(0);
  });
});

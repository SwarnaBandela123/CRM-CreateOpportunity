import { expect, test, type Page } from '@playwright/test';

/**
 * Fills in the New Opportunity form. Everything here changes form values on screen only.
 * Nothing is written to Dynamics until save() is called, so call save() only from a test
 * that is meant to create (or try to create) a record.
 */
export class NewOpportunityPage {
  constructor(private readonly page: Page) {}

  /** Required fields with no default value, so a test must fill them. */
  static readonly REQUIRED_WITHOUT_DEFAULT = [
    'Project Name', 'Account', 'Buyer', 'Sales EIC', 'Practice Area', 'Capability',
    'Project Classification', 'Estimated Revenue', 'Project Start Date', 'Project End Date',
  ];

  async fillName(text: string) {
    await this.page.getByRole('textbox', { name: 'Project Name' }).fill(text);
  }

  /** The .env setting that names the test record to pick in each lookup. */
  static readonly LOOKUP_ENV = {
    Account: 'TEST_ACCOUNT',
    Buyer: 'TEST_BUYER',
    'Sales EIC': 'TEST_SALES_EIC',
  } as const;

  /**
   * Picks a lookup value. Uses the name set in .env (TEST_ACCOUNT, TEST_BUYER, TEST_SALES_EIC)
   * so saved test records point at agreed test data, not at a real client or colleague.
   * Without a name it falls back to the first result and notes that in the report.
   */
  async pickLookup(label: 'Account' | 'Buyer' | 'Sales EIC') {
    const wanted = process.env[NewOpportunityPage.LOOKUP_ENV[label]]?.trim();
    const box = this.page.getByRole('combobox', { name: `${label}, Lookup` });
    if (wanted) await box.fill(wanted);
    const results = this.page.getByRole('tree', { name: 'Lookup results' });
    // UAT sometimes leaves the search on "Loading..." for a long time, so search again if so.
    // Enter goes to the lookup box itself (locator.press focuses it first), never to whatever
    // has focus. A stray Enter can follow a link, and if the "Unsaved changes" dialog then
    // opens, its default button is "Save and continue", which would create a record.
    for (let attempt = 1; ; attempt++) {
      await this.assertNoUnsavedChangesDialog();
      await box.press('Enter');
      try {
        await expect(results).toBeVisible({ timeout: 20_000 });
        break;
      } catch (error) {
        if (attempt >= 3) throw error;
        await box.press('Escape');
      }
    }
    if (wanted) {
      await results.getByRole('treeitem').filter({ hasText: wanted }).first().click();
    } else {
      test.info().annotations.push({
        type: 'test-data',
        description: `${NewOpportunityPage.LOOKUP_ENV[label]} is not set in .env, so ${label} used the first search result.`,
      });
      // The first row in the list is blank, and some contacts have no name, so skip both.
      await results.getByRole('treeitem').filter({ hasText: /\S/ }).filter({ hasNotText: '(No Name)' }).first().click();
    }
    await expect(results).toBeHidden();
  }

  /** Picks the first real option of a choice field, so the test does not depend on one value. */
  async pickFirstChoice(label: string) {
    const box = this.page.getByRole('combobox', { name: label, exact: true });
    const option = this.page.getByRole('option').filter({ hasNotText: /^-+\s*Select\s*-+$/ }).first();
    // The form re-renders after a lookup is filled, and tips from Dynamics can steal focus,
    // either of which closes an open dropdown. Open, pick and check the value as one step,
    // and repeat the whole step if the dropdown closed on the way.
    await expect(async () => {
      await box.click();
      await option.click({ timeout: 4_000 });
      await expect(box).not.toHaveText(/^-*$/, { timeout: 3_000 });
    }).toPass({ timeout: 40_000 });
  }

  /**
   * Choosing an Account can reveal more required fields (Project Commission Type and Offering).
   * Fills them if they showed up.
   */
  async fillRevealedRequiredChoices() {
    for (const label of ['Project Commission Type', 'Offering']) {
      const box = this.page.getByRole('combobox', { name: label, exact: true });
      const shown = await box.waitFor({ state: 'visible', timeout: 5_000 }).then(() => true, () => false);
      if (shown) await this.pickFirstChoice(label);
    }
  }

  /** Multi-line text fields that become required once an Account is chosen. */
  static readonly REVEALED_REQUIRED_TEXT = ['Project Description', 'Project Team Needed', 'Key Project Deliverables'];

  /** Fills the revealed required text fields if they showed up. */
  async fillRevealedRequiredText() {
    for (const label of NewOpportunityPage.REVEALED_REQUIRED_TEXT) {
      const box = this.page.getByRole('textbox', { name: label, exact: true });
      const shown = await box.waitFor({ state: 'visible', timeout: 5_000 }).then(() => true, () => false);
      if (shown) {
        await box.fill(`Automation test: ${label}.`);
        await expect(box).toHaveValue(`Automation test: ${label}.`);
      }
    }
  }

  async fillRevenue(amount: string) {
    await this.page.getByRole('textbox', { name: 'Estimated Revenue' }).fill(amount);
  }

  async fillDate(label: 'Project Start Date' | 'Project End Date', mdyyyy: string) {
    await this.page.getByRole('combobox', { name: label }).fill(mdyyyy);
    await this.page.keyboard.press('Tab');
  }

  async fillHighspotLink(url: string) {
    await this.page.getByRole('textbox', { name: 'Highspot Link' }).fill(url);
    await this.page.keyboard.press('Tab');
  }

  /**
   * Fills every required field that has no default. Pass fields to leave empty with `skip`,
   * which is how the blocked-save tests leave exactly one field out.
   */
  async fillRequired(skip: string[] = [], name = 'AUTO-required-fields-test') {
    const wanted = (field: string) => !skip.includes(field);
    if (wanted('Project Name')) await this.fillName(name);
    if (wanted('Account')) await this.pickLookup('Account');
    if (wanted('Sales EIC')) await this.pickLookup('Sales EIC');
    if (wanted('Buyer')) await this.pickLookup('Buyer');
    if (wanted('Practice Area')) await this.pickFirstChoice('Practice Area');
    if (wanted('Capability')) await this.pickFirstChoice('Capability');
    if (wanted('Project Classification')) await this.pickFirstChoice('Project Classification');
    if (wanted('Account')) await this.fillRevealedRequiredChoices();
    if (wanted('Estimated Revenue')) await this.fillRevenue('1000');
    const { start, end } = NewOpportunityPage.futureDates();
    if (wanted('Project Start Date')) await this.fillDate('Project Start Date', start);
    if (wanted('Project End Date')) await this.fillDate('Project End Date', end);
    if (wanted('Account')) await this.fillRevealedRequiredText();
    await this.assertNoUnsavedChangesDialog();
  }

  /** Dates in the user's M/d/yyyy format: a start 30 days out and an end a year after it. */
  static futureDates() {
    const fmt = (d: Date) => `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}`;
    const start = new Date();
    start.setDate(start.getDate() + 30);
    const end = new Date(start);
    end.setFullYear(end.getFullYear() + 1);
    return { start: fmt(start), end: fmt(end) };
  }

  /**
   * Stops the test if Dynamics is asking whether to save before leaving the page. The test
   * never answers that dialog here, so a fill step can never save a record by accident.
   */
  async assertNoUnsavedChangesDialog() {
    if (await this.page.getByRole('dialog', { name: 'Unsaved changes' }).isVisible()) {
      throw new Error('An "Unsaved changes" dialog opened while filling the form. Stopped without saving.');
    }
  }

  /** Clicks Save. This is the only method here that can write data. */
  async save() {
    await this.page.getByRole('menuitem', { name: /^Save/ }).first().click();
  }

  /** The inline message under a field that is required but empty. */
  requiredMessage(label: string) {
    return this.page.getByText(`${label}: Required fields must be filled in.`);
  }

  /**
   * Checks that a Save click did not create a record. Waits a few seconds first, because a
   * save that goes through changes the URL to include the new record's ID only after a moment.
   */
  async expectStillNewAndUnsaved() {
    await this.page.waitForTimeout(5_000);
    if (/[?&]id=/.test(this.page.url())) {
      throw new Error(
        `A record was created by a test that should have been blocked from saving: ${this.page.url()}\n` +
          'Find it in UAT (name starts with AUTO-) and delete it.',
      );
    }
    await expect(this.page.getByText(/^New Opportunity/).first()).toBeVisible();
  }
}

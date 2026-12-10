import { expect, test, type Page } from '@playwright/test';
import { CrmApp } from './crm-app.page';
import { DATA_NOT_LOADING_MESSAGE } from '../utils/session';

/**
 * Waits for the first piece of real data on a page. If it never shows, fails with a clear
 * "log in again" message instead of a bare timeout.
 */
async function expectDataLoaded(check: () => Promise<void>) {
  try {
    await check();
  } catch (error) {
    throw new Error(`${DATA_NOT_LOADING_MESSAGE}\n\nDetail: ${(error as Error).message.split('\n')[0]}`);
  }
}

/** Read-only page object for Opportunities. It has no methods that save or change a record. */
export class OpportunityPage {
  constructor(
    private readonly page: Page,
    private readonly crm: CrmApp,
  ) {}

  private recordUrl(extra: Record<string, string> = {}) {
    const url = new URL(process.env.CRM_APP_URL!);
    url.searchParams.set('pagetype', 'entityrecord');
    url.searchParams.set('etn', 'opportunity');
    for (const [key, value] of Object.entries(extra)) url.searchParams.set(key, value);
    return url.toString();
  }

  /**
   * Opens a blank New Opportunity form. Only load it and read it: switching tabs on a new
   * form makes Dynamics show an "Unsaved changes" dialog.
   */
  async openNewForm() {
    await this.page.goto(this.recordUrl());
    await expect(this.page.getByRole('tab').first()).toBeVisible({ timeout: 60_000 });
    // The fields show as grey placeholders for a while after the tabs appear.
    await expectDataLoaded(() =>
      expect(this.page.getByRole('textbox', { name: 'Project Name' })).toBeVisible({ timeout: 60_000 }),
    );
    // The form's scripts set defaults, hide fields and mark fields required after it appears.
    await expect(this.page.getByRole('combobox', { name: 'Deal Type' })).toHaveText('New');
    await this.dismissScriptError();
    await this.waitUntilSettled();
    await this.dismissScriptError();
  }

  /**
   * Closes the "Script Error" dialog that the New Opportunity form sometimes shows after it
   * loads. While it is open, the page behind it is hidden from role-based locators. Each
   * occurrence is recorded in the test report, because it points to a script error in the form.
   */
  private async dismissScriptError() {
    // Dynamics can stack several of these, so keep pressing OK until none is left. The click
    // happens inside the page, because a Playwright click would also trigger the fixture's
    // handler for this dialog and leave the two waiting on each other.
    let found = 0;
    for (let i = 0; i < 5; i++) {
      const pressed = await this.page.evaluate(() => {
        const ok = document.querySelector<HTMLElement>('[data-id="errorOkButton"]');
        ok?.click();
        return !!ok;
      });
      if (!pressed) break;
      found++;
      await this.page.waitForTimeout(500);
    }
    if (found > 0) {
      test.info().annotations.push({
        type: 'script-error',
        description: `Dynamics showed ${found} Script Error dialog(s).`,
      });
    }
  }

  /**
   * Waits until the visible fields and required markers stop changing. Dynamics gives no
   * "form is ready" signal, so this polls until nothing has changed for a couple of seconds.
   */
  private async waitUntilSettled(quietMs = 2_000, timeoutMs = 45_000) {
    const snapshot = () =>
      this.page.evaluate(() =>
        JSON.stringify({
          labels: Array.from(document.querySelectorAll('input, textarea, [role="combobox"]'))
            .filter((e) => (e as HTMLElement).offsetParent !== null)
            .map((e) => e.getAttribute('aria-label')),
          required: Array.from(document.querySelectorAll('[data-id$="-required-icon"]')).map((e) =>
            e.getAttribute('data-id'),
          ),
        }),
      );
    let last = '';
    let changedAt = Date.now();
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const current = await snapshot();
      if (current !== last) {
        last = current;
        changedAt = Date.now();
      } else if (Date.now() - changedAt >= quietMs) {
        return;
      }
      await this.page.waitForTimeout(500);
    }
    throw new Error('The New Opportunity form kept changing and never settled.');
  }

  async openList() {
    await this.crm.openList('opportunity');
    await expectDataLoaded(() => expect(this.rowCountLabel).toBeVisible({ timeout: 45_000 }));
  }

  get rowCountLabel() {
    return this.page.getByText(/^Rows:/).first();
  }

  /** Name links in the list, one per visible row. */
  get nameLinks() {
    return this.page.getByRole('treegrid').getByRole('link');
  }

  /** Opens the first opportunity in the list and returns its name. */
  async openFirstRecord(): Promise<string> {
    const name = (await this.nameLinks.first().innerText()).trim();
    await this.nameLinks.first().click();
    await this.expectRecordFormShown(name);
    return name;
  }

  async expectRecordFormShown(name: string) {
    await this.dismissScriptError();
    await expect(this.page.getByRole('tab').first()).toBeVisible({ timeout: 60_000 });
    // The tab strip shows before the record loads, so wait for the title to fill in.
    await expect(this.page.locator('h1').first()).toHaveText(name, { timeout: 60_000 });
  }

  async openRecordById(id: string) {
    await this.page.goto(this.recordUrl({ id }));
  }

  get recordUnavailableTitle() {
    return this.page.getByText('Record Is Unavailable');
  }
  get recordUnavailableMessage() {
    return this.page.getByText('The requested record was not found.');
  }

  /** The asterisk shown next to a required field. Pass the field's logical name. */
  requiredMarker(fieldLogicalName: string) {
    return this.page.locator(`[data-id="${fieldLogicalName}-required-icon"]`);
  }

  async tabNames(): Promise<string[]> {
    await this.dismissScriptError();
    const tabs = this.page.getByRole('tablist', { name: 'Opportunity Form' }).getByRole('tab');
    return (await tabs.allInnerTexts()).map((t) => t.trim()).filter(Boolean);
  }

  /** Labels of the visible fields on the General tab, in page order. */
  async fieldLabels(): Promise<string[]> {
    await this.dismissScriptError();
    // Scoped to the General panel: fields on other tabs can also be in the page.
    const panel = this.page.getByRole('tabpanel', { name: 'General' });
    return panel.evaluate((root) =>
      Array.from(root.querySelectorAll('input, textarea, [role="combobox"]'))
        .filter((e) => (e as HTMLElement).offsetParent !== null)
        .map((e) => (e.getAttribute('aria-label') ?? '').replace(/\s+/g, ' ').trim())
        .filter(Boolean),
    );
  }
}

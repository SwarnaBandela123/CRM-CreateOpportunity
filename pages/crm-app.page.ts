import { expect, type Page } from '@playwright/test';
import { SESSION_EXPIRED_MESSAGE } from '../utils/session';

export class CrmApp {
  private readonly appUrl: URL;

  constructor(private readonly page: Page) {
    const url = process.env.CRM_APP_URL;
    if (!url) throw new Error('CRM_APP_URL is not set. Add it to .env.');
    this.appUrl = new URL(url);
  }

  /** Opens the model-driven app and fails fast if the saved session has expired. */
  async open() {
    await this.page.goto(this.appUrl.toString());
    await this.assertSignedIn();
  }

  /** Opens the default view of a table, for example "account" or "contact". */
  async openList(entityLogicalName: string) {
    const url = new URL(this.appUrl.toString());
    url.searchParams.set('pagetype', 'entitylist');
    url.searchParams.set('etn', entityLogicalName);
    await this.page.goto(url.toString());
    await this.assertSignedIn();
  }

  /** The records grid in a list view. Dynamics renders it as a treegrid. */
  grid() {
    return this.page.getByRole('treegrid').first();
  }

  private async assertSignedIn() {
    try {
      await this.page.waitForURL(
        (url) => url.host === this.appUrl.host && url.pathname.endsWith('main.aspx'),
        { timeout: 30_000 },
      );
    } catch {
      if (this.page.url().includes('login.microsoftonline.com')) {
        throw new Error(SESSION_EXPIRED_MESSAGE);
      }
      throw new Error(`The CRM app did not load. Current URL: ${this.page.url()}`);
    }
    await expect(this.page.locator('body')).toBeVisible();
  }
}

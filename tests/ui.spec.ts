import { test, expect } from '../fixtures/crm.fixture';

// Logical names of the fields the New Opportunity form marks as required.
const REQUIRED_FIELDS = [
  'name', 'customerid', 'new_buyer', 'new_director', 'ownerid', 'new_salesstage',
  'new_presalessupport', 'new_probabilitypicklist', 'new_practicearea', 'new_capability',
  'crfcb_projectclassification', 'estimatedvalue', 'new_startdate', 'new_enddate',
];
const OPTIONAL_FIELDS = ['new_dealtype', 'new_leadsource', 'crfcb_economicbuyerconfirmed'];

// Snapshot of the New Opportunity form in UAT on 2 December 2026.
// Replace with the approved form design if it differs.
const EXPECTED_TABS = ['General', 'Revenue', 'Support', 'Resources', 'Competitors', 'Preferences', 'Partner'];
const EXPECTED_GENERAL_LABELS = [
  'Project Name', 'Send to Workday', 'Deal Type', 'Sales Stage', 'Account, Lookup', 'Days in Stage',
  'Solution Partner, Lookup', 'Pre-Sales Support', 'Buyer, Lookup', 'Estimated Revenue',
  'Economic Buyer Confirmed', 'Extension Margin Percent Override', 'Win Probability',
  'Sales EIC, Lookup', 'Project Start Date', 'Delivery EIC, Lookup', 'Project End Date',
  'Engagement Manager, Lookup', 'Workday Project Id', 'Practice Area', 'Workday Opportunity Link',
  'Lead Source', 'Workday Project Link', 'Capability', 'Highspot Link', 'Referred By',
  'Project Classification',
];

test.describe('Opportunity UI', () => {
  test('UI_01 required fields show an asterisk on the new form', async ({ opp }) => {
    await opp.openNewForm();
    for (const field of REQUIRED_FIELDS) {
      await expect(opp.requiredMarker(field), `${field} should be marked required`).toBeVisible();
    }
    for (const field of OPTIONAL_FIELDS) {
      await expect(opp.requiredMarker(field), `${field} should not be marked required`).toHaveCount(0);
    }
  });

  test('UI_02 labels, tabs and field order match the form design', async ({ opp }) => {
    await opp.openNewForm();
    expect(await opp.tabNames()).toEqual(EXPECTED_TABS);
    expect(await opp.fieldLabels()).toEqual(EXPECTED_GENERAL_LABELS);
  });

  test('UI_03 an invalid record ID shows the record unavailable message', async ({ opp }) => {
    await opp.openRecordById('00000000-0000-0000-0000-000000000001');
    await expect(opp.recordUnavailableTitle).toBeVisible({ timeout: 60_000 });
    await expect(opp.recordUnavailableMessage).toBeVisible();
  });

  test('UI_04 Back, Forward and Refresh move between the list and the form', async ({ opp, page }) => {
    // The "no data lost after a save" part needs a saved change, so it is not covered here.
    await opp.openList();
    const name = await opp.openFirstRecord();

    await page.goBack();
    await expect(opp.rowCountLabel).toBeVisible({ timeout: 45_000 });

    await page.goForward();
    await opp.expectRecordFormShown(name);

    await page.reload();
    await opp.expectRecordFormShown(name);
  });
});

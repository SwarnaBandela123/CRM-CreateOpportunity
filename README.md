# CRM automation

Automated browser tests for the Opportunity area of our Dynamics 365 Sales Hub app in UAT (logic2020-uat.crm.dynamics.com). The tests use [Playwright](https://playwright.dev) and TypeScript.

## What the suite covers

The suite automates 15 of the 74 scenarios in our test catalog: UI_01 to UI_05, CR_01 to CR_03, CR_07, CR_08 and FV_01 to FV_05. The latest full run, on 10 December 2026, had 22 checks pass, none fail, and one skipped on purpose (CR_04).

| Area | Scenarios | File |
|---|---|---|
| Opportunity UI | UI_01 to UI_05 | `tests/ui.spec.ts` |
| Create opportunity: blocked saves | CR_02, CR_03, and an empty form showing every required message | `tests/create-opportunity.spec.ts` |
| Create opportunity: field limits | FV_01 to FV_05 | `tests/create-opportunity.spec.ts` |
| Create opportunity: leaving with unsaved changes | CR_08 | `tests/create-opportunity.spec.ts` |
| Create opportunity: one saved record | CR_01, CR_07 (filled fields), FV_01 to FV_03 on the saved record | `tests/create-opportunity.spec.ts` |

UI_05 runs the UI tests in three browsers: Playwright's Chromium, Chrome and Edge. The Create Opportunity tests run in Chromium only.

### Not covered, and why

| Scenario | Reason |
|---|---|
| CR_04 (Sales Stage empty) | Sales Stage defaults to "6 - Identified" and has no blank option, so it can't be emptied in the UI. The test is marked as skipped. |
| CR_05, CR_06 (lookup contents) | Not built yet. |
| CR_07 (blank optional fields after save) | Needs a second saved record. We save only one. |
| CR_09 | Needs the API, not the UI. |
| CR_10 (duplicates) | Needs a second saved record, and the duplicate rule isn't confirmed yet. |
| FV_06, and the VS, ED, ST, PS, CL, WD and RS groups | Not started. |

## How we keep UAT clean

Only one test can save a record, and it creates one record in total, ever.

- `pages/new-opportunity.page.ts` has a single method that can write data: `save()`.
- The saving test stops before Save unless you set `CREATE_RECORD=1`.
- Before it clicks Save, it writes `test-data/created-opportunity.json`. If that file exists, the test refuses to save again.
- The saved record's name starts with `AUTO-` and the date and time, so it's easy to find.
- The tests that click Save and expect it to be blocked never retry. If a save ever goes through, the test fails and prints the record's URL so you can delete it.
- No test ever answers the "Unsaved changes" dialog with "Save and continue". If that dialog appears while a form is being filled, the test stops.

The saved test record in UAT today is `AUTO-20261209131605`, created on 9 December 2026.

## Signing in

CRM sign-in needs Microsoft Authenticator, so a script can't sign in by itself.

1. Run `npm run login`. A browser opens. Sign in and approve the Authenticator prompt. The window closes by itself.
2. The session is saved to `auth/user.json` and every test reuses it.
3. A saved session is treated as expired after 8 hours. If tests stop with "The login has most likely expired", run `npm run login` again.

The plan is to replace this with a dedicated automation account later.

## First-time setup

1. Install Node.js, then run `npm install` in this folder.
2. Copy `.env.example` to `.env` and fill in the UAT URLs.
3. In `.env`, set `TEST_ACCOUNT`, `TEST_BUYER` and `TEST_SALES_EIC` to agreed test records. If they're blank, the tests pick the first search result and the report notes it.
4. Run `npm run login`, then `npm test`.

## Commands

| Command | What it does |
|---|---|
| `npm run login` | Sign in by hand and save the session. |
| `npm test` | Run every test in every browser. Nothing is saved. |
| `npx playwright test create-opportunity --project=chromium` | Run only the Create Opportunity tests. |
| `npx playwright test ui` | Run only the UI tests. |
| `npm run test:ui` | Open Playwright's window to watch each step. |
| `npm run typecheck` | Check the code for typing mistakes. |
| `npx playwright show-report` | Open the report from the last run. |

To create the one saved record (only once, and only with approval), run this in PowerShell:

```powershell
$env:CREATE_RECORD='1'; npx playwright test create-opportunity --grep "the one saved record" --project=chromium --retries=0; Remove-Item Env:CREATE_RECORD
```

## Folders

```
crm-automation/
├── tests/        What we check: ui.spec.ts, create-opportunity.spec.ts, auth.setup.ts (sign-in)
├── pages/        How we use the CRM: the app, the Opportunity list and form, and the New Opportunity form
├── fixtures/     Gives each test its page objects and closes Dynamics pop-ups (tips, Script Error)
├── utils/        Loads .env and holds the session settings
├── test-data/    created-opportunity.json, the record of the one saved opportunity
├── auth/         The saved sign-in session. Private, never share it.
├── .env          Your private settings. Never share it.
└── playwright.config.ts   Timeouts, retries, browsers
```

## Known UAT behaviour the tests allow for

- The New Opportunity form shows grey placeholders for a while after the tabs appear. Tests wait up to 60 seconds.
- Form scripts set defaults and show or hide fields after the form appears. Tests wait until the form stops changing.
- A "Script Error" dialog sometimes appears on the new form. Tests close it and note it in the report, because it points to a defect in the form's scripts.
- Lookup searches sometimes stay on "Loading...". Tests search again, up to three times.
- Choosing an Account makes five more fields required: Project Commission Type, Offering, Project Description, Project Team Needed and Key Project Deliverables.

## When something goes wrong

| What you see | What to do |
|---|---|
| "The login has most likely expired" | Run `npm run login`. If it keeps happening, check that UAT opens in your own browser. |
| "CRM_APP_URL is not set" | Fill in `.env`. |
| "A record was created by a test that should have been blocked" | A required-field rule changed in UAT. Delete the `AUTO-` record and check the rule. |
| "created-opportunity.json exists" | The one record was already saved. This is expected. |
| Any other failure | Run `npx playwright show-report` and open the failed test's screenshot. |

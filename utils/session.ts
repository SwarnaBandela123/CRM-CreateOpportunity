import path from 'path';

export const SESSION_FILE = path.resolve(__dirname, '..', 'auth', 'user.json');

/** A saved session older than this triggers a warning before tests start. */
export const SESSION_MAX_AGE_HOURS = 8;

/** Used when the app shell loads but its data never does, which is how an expired login looks. */
export const DATA_NOT_LOADING_MESSAGE =
  'The page opened but its data never loaded. The login has most likely expired on the server ' +
  '(even if auth/user.json is recent). Run "npm run login", then try again. ' +
  'If it still happens, check that UAT opens in your own browser.';

export const SESSION_EXPIRED_MESSAGE =
  'The saved CRM session has expired or is missing. Run "npm run login" and sign in again.';

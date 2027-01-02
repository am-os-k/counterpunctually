// A code that belongs to an email address, for people who would rather not keep a code themselves.
//
// { op: 'email-code', email } -> { ok: true }
//   Makes the code from the address and a secret key, so the same address always gives the same code. The code
//   is only sent to that address, and neither is kept. In the app it works like any other code.
//   A code that was ended (removed or replaced in the app) never works again, so then the address gets the next
//   one in its row, which is made the same way.
//   The price: whoever has the secret key can work out these codes. That key must never change either,
//   because then every address would get another code.
//
// Switched on by the setting EMAIL_CODE_KEY (secret, at least 32 random characters) and those for sending email.
// The app offers it only when GET says emailCode is on.

import { createHmac } from 'node:crypto';
import { codeFrom, openCode, showCode } from '../js/code.js';
import { isEnded } from './mailbox.js';
import { EMAIL_SETTINGS, env, isEmail, sendEmail, setting, text, tooMany } from './shared.js';

export const EMAIL_CODE_SETTINGS = ['EMAIL_CODE_KEY', ...EMAIL_SETTINGS];

export const emailCodesOn = () => EMAIL_CODE_SETTINGS.every((name) => env(name)) && env('EMAIL_CODE_KEY').length >= 32;

// The first code of an address is number 0.
export const codeForEmail = (email, number = 0) => codeFrom(createHmac('sha256', env('EMAIL_CODE_KEY')).update('code:' + email.toLowerCase() + (number ? `\n${number}` : '')).digest());

async function liveCode(storage, email) {
  for (let number = 0; number < 50; number++) {
    const code = codeForEmail(email, number);
    if (!(await isEnded(storage, (await openCode(code)).id))) return code;
  }
  throw new Error('no code left');
}

export async function emailCode(storage, request, sender) {
  if (!emailCodesOn()) return [404, { error: 'off' }];
  const email = text(request.email);
  if (!isEmail(email)) return [400, { error: 'email' }];
  // Nobody can use this to fill someone's mailbox.
  if (tooMany('code from', sender, 5, 60) || tooMany('code to', email.toLowerCase(), 3, 60) || tooMany('codes', 'all', setting('CODES_PER_DAY', 100), 1440)) return [429, { error: 'slow down' }];
  await sendEmail(email, 'Your Counterpunctually code', `Your personal code is:\n\n${showCode(await liveCode(storage, email))}\n\nEnter it in the app under More, "Sync between devices". Anyone with this code can open your progress, so keep it to yourself.\n\nIf you didn't ask for this, you can ignore this email.\n`);
  return [200, { ok: true }];
}

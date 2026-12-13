import { parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js';
import { config } from '../config.js';

export type Identifier = { type: 'email'; value: string } | { type: 'phone'; value: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Turns whatever the user typed into { type: 'email' | 'phone', value }.
 * Phones are normalized to E.164 (+919876543210). Returns null if invalid.
 */
export function parseIdentifier(raw: unknown): Identifier | null {
  const input = String(raw ?? '').trim();
  if (!input) return null;

  if (input.includes('@')) {
    const email = input.toLowerCase();
    return EMAIL_RE.test(email) && email.length <= 254 ? { type: 'email', value: email } : null;
  }

  const phone = parsePhoneNumberFromString(input, config.defaultCountry as CountryCode);
  if (!phone || !phone.isValid()) return null;
  return { type: 'phone', value: phone.number };
}

export function userQueryFor(id: Identifier): { email: string } | { phone: string } {
  return id.type === 'email' ? { email: id.value } : { phone: id.value };
}

export function maskIdentifier(id: Identifier): string {
  if (id.type === 'email') {
    const [name, domain] = id.value.split('@');
    return `${name.slice(0, 2)}${'*'.repeat(Math.max(1, name.length - 2))}@${domain}`;
  }
  return `${id.value.slice(0, 3)}******${id.value.slice(-3)}`;
}

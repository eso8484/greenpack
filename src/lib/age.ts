/**
 * Age rules from the terms (/terms): 13 or older for a customer account, 18 or
 * older for a vendor or courier. Client-safe; the sign-up forms use it for the
 * date picker's limit and the server checks the same rule, so a hand-built
 * request can't skip it. Calendar dates in UTC, as the date picker sends them.
 */

/** The latest date of birth (YYYY-MM-DD) of someone who is `years` old today. */
export function latestBirthDateFor(years: number, today: Date = new Date()): string {
  const d = new Date(Date.UTC(today.getUTCFullYear() - years, today.getUTCMonth(), today.getUTCDate()));
  return d.toISOString().slice(0, 10);
}

/** True when `dob` (YYYY-MM-DD) is a real date and its holder is at least `years` old. */
export function isAtLeastYearsOld(dob: string, years: number, today: Date = new Date()): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dob);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const birth = new Date(Date.UTC(y, mo - 1, d));
  if (birth.getUTCFullYear() !== y || birth.getUTCMonth() !== mo - 1 || birth.getUTCDate() !== d) return false;
  if (y < 1900) return false;
  return dob <= latestBirthDateFor(years, today);
}

export const CUSTOMER_MIN_AGE = 13;

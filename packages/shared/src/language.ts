/**
 * The shop's own welcome message tells which language its visitors use. The
 * `lang` of the page does not: many Bangla sites leave it at English.
 */
export function isBangla(text: string): boolean {
  return /\p{Script=Bengali}/u.test(text);
}

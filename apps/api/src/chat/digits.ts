/**
 * The chat model makes mistakes when it changes digits from one script to the other:
 * 3400 became ৩৪০৮ in half of the tests. With one script everywhere it only copies.
 */
export function toLatinDigits(text: string): string {
  return text.replace(/[০-৯]/g, (digit) =>
    String(digit.charCodeAt(0) - '০'.charCodeAt(0)),
  );
}

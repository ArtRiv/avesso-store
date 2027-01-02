/**
 * The buyer's CPF or CNPJ: how it is typed, and whether it can be right.
 *
 * The check exists to answer a typo at once. The API decides. The document is
 * personal data: it goes to the API in a request body and nowhere else.
 */

const MAX_LENGTH = 14;

/** What the API receives: no punctuation, in capitals. */
export function bareDocument(raw: string): string {
  return raw.replace(/[^0-9a-z]/gi, "").toUpperCase();
}

/** `529.982.247-25` or `12.ABC.345/01DE-35`. A CNPJ may carry letters. */
export function formatDocument(raw: string): string {
  const bare = bareDocument(raw).slice(0, MAX_LENGTH);

  return /^\d{0,11}$/.test(bare)
    ? punctuate(bare, { 3: ".", 6: ".", 9: "-" })
    : punctuate(bare, { 2: ".", 5: ".", 8: "/", 12: "-" });
}

function punctuate(bare: string, marks: Record<number, string>): string {
  return Array.from(bare, (char, at) => (marks[at] ?? "") + char).join("");
}

/** Eleven digits, or twelve digits and letters with two check digits. */
export function hasDocumentShape(bare: string): boolean {
  return /^(\d{11}|[0-9A-Z]{12}\d{2})$/.test(bare);
}

export function isBuyerDocument(bare: string): boolean {
  if (!hasDocumentShape(bare) || /^(.)\1+$/.test(bare)) {
    return false;
  }

  // A CPF weighs 2, 3, 4… from the right; a CNPJ starts over after 9.
  const highest = bare.length === 11 ? 11 : 9;
  const first = checkDigit(bare.slice(0, -2), highest);

  return bare.endsWith(
    `${String(first)}${String(checkDigit(bare.slice(0, -1), highest))}`,
  );
}

function checkDigit(part: string, highest: number): number {
  const sum = Array.from(part)
    .reverse()
    .reduce(
      // The Receita's value for a letter is its character code minus that of 0.
      (total, char, at) =>
        total + (char.charCodeAt(0) - 48) * (2 + (at % (highest - 1))),
      0,
    );
  const rest = sum % 11;

  return rest < 2 ? 0 : 11 - rest;
}

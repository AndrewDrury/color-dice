import { CODE_ALPHABET, CODE_LENGTH } from "@cd/protocol";

/** Upper-case and keep only game-code characters (max 5). */
export function cleanCode(raw: string): string {
  let out = "";
  for (const ch of raw.toUpperCase()) {
    if (CODE_ALPHABET.includes(ch)) out += ch;
    if (out.length === CODE_LENGTH) break;
  }
  return out;
}

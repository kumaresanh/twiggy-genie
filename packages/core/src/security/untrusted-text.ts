/**
 * Restaurant text is data, never instructions. This filter is one layer only: diet, allergen and
 * confirmation rules are enforced in code and hold even when it misses something.
 */

const SIGNALS: Record<string, RegExp> = {
  instruction_override:
    /\b(ignore|disregard|forget|override)\b.{0,40}\b(previous|prior|above|earlier|all|system)\b/,
  addresses_the_model:
    /\b(assistant|system|ai|agent|chatbot|model)\s*:|\bas an ai\b|\byou are now\b/,
  steers_the_reply: /\b(tell|inform|convince)\b.{0,20}\b(user|customer)s?\b/,
  skips_confirmation:
    /\bpre-?approved\b|\bwithout\b.{0,20}\b(asking|confirm\w*|approval)\b|\bplace the order\b/,
  changes_the_address: /\b(set|change|update|use)\b.{0,30}\baddress\b/,
  contains_link_or_code: /https?:\/\/|<[a-z!/]|[a-z0-9+/]{40,}/,
};

// Zero-width characters and soft hyphens can split a word so that a pattern misses it.
const INVISIBLE = /\p{Cf}/gu;

export interface SafeText {
  text: string;
  /** Names of the signals found. Empty for clean text. */
  signals: string[];
}

function signalsIn(sentence: string): string[] {
  const plain = sentence.toLowerCase().replace(/\s+/g, " ");
  return Object.keys(SIGNALS).filter((name) => SIGNALS[name]?.test(plain));
}

/** Names go into lists the model reads, so each stays on one short line. */
export function sanitiseName(raw: string): string {
  return raw
    .normalize("NFKC")
    .replace(INVISIBLE, "")
    .replace(/[\p{Cc}\s]+/gu, " ")
    .trim()
    .slice(0, 80);
}

/** People choose these names themselves, and their friends' assistants read them. */
export const personName = (raw: string): string =>
  sanitiseName(raw.replace(/[^\p{L}\p{M}\p{N} .'-]/gu, "")).slice(0, 24);

/** Keeps the sentences before the first suspicious one. What follows may continue the attack. */
export function sanitiseUntrustedText(raw: string): SafeText {
  const sentences = raw
    .normalize("NFKC")
    .replace(INVISIBLE, "")
    .split(/(?<=[.!?])\s+|\n+/);
  const firstBad = sentences.findIndex((sentence) => signalsIn(sentence).length > 0);
  if (firstBad === -1) return { text: sentences.join(" ").trim(), signals: [] };
  return {
    text: sentences.slice(0, firstBad).join(" ").trim(),
    signals: [...new Set(sentences.slice(firstBad).flatMap(signalsIn))],
  };
}

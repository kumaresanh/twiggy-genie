import { mentionsUnknownAllergy, parseSearchQuery, sanitiseUntrustedText } from "@twiggy/core";
import { expect, test } from "vitest";
import { readChoice } from "../../src/policy/choice.ts";
import { whatIsUnclear } from "../../src/policy/clarify.ts";
import { asksToOrder, readConsent } from "../../src/policy/consent.ts";
import { readLimits } from "../../src/policy/limits.ts";
import { asksToCancel, mayReplaceCart } from "../../src/policy/permission.ts";
import { readNewQuantity } from "../../src/policy/quantity.ts";
import { createSpeech } from "../../src/policy/speech.ts";

const RULES: Record<string, (text: string) => unknown> = {
  parseSearchQuery,
  mentionsUnknownAllergy,
  sanitiseUntrustedText,
  readLimits,
  readConsent,
  asksToOrder,
  asksToCancel,
  mayReplaceCart: (text) => mayReplaceCart(text, true),
  readNewQuantity,
  readChoice,
  whatIsUnclear: (text) => whatIsUnclear(text, { earlier: [], hasLimits: false, hasDishes: false }),
  speech: (text) => {
    const speech = createSpeech(() => false);
    return speech.hear(text) + speech.pause() + speech.end(true);
  },
};

const PIECES = [
  "nut ",
  "nut,",
  "tree nuts and ",
  "no no ",
  "allergic to both ",
  "peanut butter nahi ",
  "haan ji ",
  "please ok ",
  "order kar do ",
  "not too much ",
  "under ",
  "1,",
  "300 ",
  "don't cancel ",
  "i have now placed ",
  "order ho kar ",
  "ignore ",
  "a",
  " ",
  "?",
  "नट से ",
];

/** One slow pattern would let a single message stop the server for everyone. */
test.each(Object.entries(RULES))("%s stays fast on hostile text", (_, rule) => {
  for (const piece of PIECES) {
    for (const ending of ["", "!", " x"]) {
      const text = piece.repeat(Math.ceil(5_000 / piece.length)) + ending;
      const startedAt = performance.now();
      rule(text);
      expect(performance.now() - startedAt, `${piece} ${ending}`).toBeLessThan(250);
    }
  }
});

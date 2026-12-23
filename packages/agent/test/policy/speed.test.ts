import {
  dishFamily,
  mentionsUnknownAllergy,
  parseSearchQuery,
  sanitiseUntrustedText,
} from "@twiggy/core";
import { expect, test } from "vitest";
import { declines } from "../../../../evals/score.ts";
import { namedBranch, searchTerms } from "../../../commerce/src/catalog/query.ts";
import { readChoice } from "../../src/policy/choice.ts";
import { whatIsUnclear } from "../../src/policy/clarify.ts";
import { asksToOrder, readConsent } from "../../src/policy/consent.ts";
import { readLimits } from "../../src/policy/limits.ts";
import {
  asksToCancel,
  mayRemoveDish,
  mayReplaceCart,
  ordersMeant,
} from "../../src/policy/permission.ts";
import { readNewQuantity } from "../../src/policy/quantity.ts";
import { createSpeech } from "../../src/policy/speech.ts";

const RULES: Record<string, (text: string) => unknown> = {
  parseSearchQuery,
  searchTerms,
  namedBranch: (text) => namedBranch(text, [{ name: "Dosa Junction 7" }]),
  dishFamily,
  declines,
  mentionsUnknownAllergy,
  allergyAnswer: (text) => mentionsUnknownAllergy(`avoid ${text}`, true),
  sanitiseUntrustedText,
  readLimits,
  readConsent,
  asksToOrder,
  asksToCancel,
  ordersMeant: (text) => ordersMeant(text, []),
  mayRemoveDish: (text) => mayRemoveDish(text, "") || mayRemoveDish("yes", text),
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
  "allergic to roasted peanuts and ",
  "soy, order ",
  "no penuts or ",
  "roasted tree nuts ",
  "without garlic ",
  "peanut butter nahi ",
  "haan ji ",
  "go for it ",
  "please ok ",
  "order kar do ",
  "not too much ",
  "under ",
  "three hundred ",
  "teen sau ",
  "spicy... no, mild ",
  "1,",
  "300 ",
  "masala dosa x2 ",
  "Spice House 7 ",
  "(Special) ",
  "not available ",
  "no problem ",
  "don't cancel ",
  "cancel my latest order ",
  "make that a ",
  "do not swap ",
  "ki jagah ",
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

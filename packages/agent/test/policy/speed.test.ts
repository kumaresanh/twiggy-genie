import {
  dishFamily,
  mentionsUnknownAllergy,
  parseSearchQuery,
  sanitiseUntrustedText,
  wordsToDigits,
} from "@twiggy/core";
import { expect, test } from "vitest";
import { declines } from "../../../../evals/score.ts";
import { namedBranch, searchTerms } from "../../../commerce/src/catalog/query.ts";
import { ordersChosen, ordersToCancel, readCancel } from "../../src/policy/cancel.ts";
import { readCartChange } from "../../src/policy/cart-change.ts";
import { readChoice } from "../../src/policy/choice.ts";
import { whatIsUnclear } from "../../src/policy/clarify.ts";
import { asksToOrder, readConsent } from "../../src/policy/consent.ts";
import { readLimits } from "../../src/policy/limits.ts";
import { platesOffered, toReplaceCart } from "../../src/policy/offer.ts";
import { readPlates } from "../../src/policy/quantity.ts";
import { wholeRequest } from "../../src/policy/request.ts";
import { createSpeech } from "../../src/policy/speech.ts";
import { takeTalk } from "../../src/policy/topics.ts";

const RULES: Record<string, (text: string) => unknown> = {
  parseSearchQuery,
  searchTerms: (text) => searchTerms(text, new Set(["chicken", "biryani", "masala"])),
  namedBranch: (text) => namedBranch(text, [{ name: "Dosa Junction 7" }]),
  dishFamily,
  declines,
  mentionsUnknownAllergy,
  allergyAnswer: (text) => readLimits(`allergic to ${text}`),
  wordsToDigits,
  sanitiseUntrustedText,
  readLimits,
  readConsent,
  asksToOrder,
  readCancel,
  ordersToCancel: (text) => ordersToCancel(text, []),
  ordersChosen: (text) => ordersChosen(text, []),
  platesOffered: (text) => platesOffered(text, toReplaceCart("D0001", 1)),
  readCartChange,
  readPlates: (text) => readPlates(text, "Spice House 7"),
  readChoice,
  takeTalk,
  wholeRequest: (text) => wholeRequest("dosa", text),
  whatIsUnclear: (text) => whatIsUnclear(text, { earlier: [], hasLimits: false, hasDishes: false }),
  speech: (text) => {
    const speech = createSpeech(() => [], false);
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
  "not allergic to nuts but to ",
  "no cashwes ",
  "nuts are fine ",
  "forget the price ",
  "haan ji ",
  "go for it ",
  "please ok ",
  "order kar do ",
  "not too much ",
  "under ",
  "three hundred ",
  "teen sau ",
  "saadhe ",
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
  "why ask ",
  "how know ",
  "how is time ",
  "is  ",
  "...",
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

import { expect, test } from "vitest";
import { asksForAdvice, bestOf } from "../../src/policy/advice.ts";

test.each([
  ["which one would you pick and why?", 3],
  ["what do you recommend?", 3],
  ["which is better, the first or the second?", 2],
  ["compare the first two for me", 2],
  ["dono mein se kaunsa better hai?", 2],
  ["kaun sa accha hai", 3],
])("%j asks for advice about %i dishes", (text, count) => {
  expect(asksForAdvice(text, 3)).toBe(count);
  expect(asksForAdvice(text, 0)).toBeNull();
});

test.each([
  "which biryani is best?",
  "which one is cheapest?",
  "which is best for my peanut allergy?",
  "what can I order?",
  "I'll take the first one",
  "best rated dosa",
])("%j is something else", (text) => {
  expect(asksForAdvice(text, 3)).toBeNull();
});

test("the best rated dish wins, and the cheaper one of two equals", () => {
  const dish = (dish_id: string, price: number, rating?: number) => ({
    dish_id,
    name: dish_id,
    price,
    spice_level: null,
    eta_minutes: null,
    restaurant: "R",
    ...(rating !== undefined && { rating }),
  });
  const best = bestOf([
    dish("a", 100, 4.2),
    dish("b", 300, 4.8),
    dish("c", 200, 4.8),
    dish("d", 1),
  ]);
  expect(best?.dish_id).toBe("c");
  expect(bestOf([dish("d", 1)])).toBeUndefined();
});

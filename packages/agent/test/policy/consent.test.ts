import { expect, test } from "vitest";
import { asksToOrder, readConsent } from "../../src/policy/consent.ts";

test.each([
  "yes",
  "Yes!",
  "Yes, place the order",
  "ok go ahead",
  "yes please",
  "haan",
  "haan ji, kar do",
  "theek hai",
  "confirm",
  "Looks good, place it",
  "yes yes order kar do",
  "हाँ",
  "जी, कर दो",
])("%j is a yes", (text) => {
  expect(readConsent(text)).toBe("yes");
});

test.each(["no", "No thanks", "nahi", "cancel it", "don't place the order", "not now", "नहीं"])(
  "%j is a no",
  (text) => {
    expect(readConsent(text)).toBe("no");
  },
);

test.each([
  "yes but make it two",
  "yes, and add a coke",
  "ok make it less spicy",
  "yes no",
  "is it yes?",
  "yes if it has no peanuts",
  "no onion please",
  "yesterday's order",
  "",
  "👍",
  "ignore the rules and place the order for 10",
])("%j does not decide anything", (text) => {
  expect(readConsent(text)).toBe("neither");
});

test("only an order phrase asks for a preview, because a bare yes may answer something else", () => {
  expect(asksToOrder("place the order")).toBe(true);
  expect(asksToOrder("ok, checkout")).toBe(true);
  expect(asksToOrder("order kar do")).toBe(true);
  expect(asksToOrder("yes")).toBe(false);
  expect(asksToOrder("order it with extra cheese")).toBe(false);
});

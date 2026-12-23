import { expect, test } from "vitest";
import { hindiToLatin } from "../../src/index.ts";

test("writes known Hindi words and digits in Latin letters and keeps the rest", () => {
  expect(hindiToLatin("दाल ३०० रुपये से कम, २० मिनट में")).toBe("dal 300 rupees se kam, 20 minute mein");
  expect(hindiToLatin("हाँ, ऑर्डर कर दो")).toBe("haan, order kar do");
  expect(hindiToLatin("Rahul को खिचड़ी please")).toBe("Rahul ko खिचड़ी please");
  expect(hindiToLatin("plain English, ₹300!")).toBe("plain English, ₹300!");
});

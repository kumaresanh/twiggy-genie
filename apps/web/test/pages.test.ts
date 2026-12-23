import type { MenuView, OrderView } from "@twiggy/core";
import { expect, test } from "vitest";
import { groupMenu } from "../src/features/catalogue/groups.ts";
import { trace } from "../src/features/chat/trace.ts";
import { clock, secondsLeft } from "../src/features/checkout/time.ts";
import { nextDelay } from "../src/features/orders/timing.ts";
import { isDomainError } from "../src/server/domain-error.ts";

test("a rule refusal from another bundle keeps its code, unrelated errors stay private", () => {
  const refusal = Object.assign(new Error("Save your profile."), {
    name: "DomainError",
    code: "PROFILE_REQUIRED",
  });
  expect(isDomainError(refusal)).toBe(true);
  expect(
    isDomainError(Object.assign(new Error("Database unavailable"), { code: refusal.code })),
  ).toBe(false);
  expect(isDomainError(Object.assign(refusal, { code: "UNKNOWN" }))).toBe(false);
});

test("groups matching versions by price and keeps blocked dishes separate", () => {
  const large: MenuView["dishes"][number] = {
    dish_id: "D0001",
    name: "Dosa (Large)",
    price: 150,
    orderable: true,
    blocked_reason: null,
    allergens: [],
    veg_type: "veg",
    spice_level: 1,
    rating: 4,
    eta_minutes: 20,
    jain_friendly: false,
  };
  const small = { ...large, name: "Dosa", price: 100, dish_id: "D0002" };
  const blocked = {
    ...large,
    dish_id: "D0003",
    orderable: false,
    blocked_reason: "Contains peanut.",
  };
  const { groups, blocked: excluded } = groupMenu(
    [large, small, blocked, { ...small, name: "Idli" }],
    "DOS",
  );
  expect([...groups]).toEqual([["Dosa", [small, large]]]);
  expect(excluded).toEqual([blocked]);
});
test("trace reports only known counts and keeps a refused step's reason", () => {
  expect(
    trace({
      type: "tool-search_restaurants",
      state: "output-available",
      toolCallId: "a",
      input: { limit: 5, max_price: 300 },
      output: {
        restaurants: [],
        hidden_by_restrictions: 6,
        closed_matches: [],
        match: "none",
        notes: [],
      },
    }),
  ).toBe("Found 0 dishes up to ₹300, hid 6 for diet or allergies");
  expect(
    trace({
      type: "tool-preview_order",
      state: "output-error",
      toolCallId: "b",
      input: {},
      errorText: "Contains egg.",
    }),
  ).toBe("Stopped. Contains egg.");
});
test("counts down from five minutes and never goes negative", () => {
  const expires = new Date(300000).toISOString();
  expect([0, 299999, 300000, 400000].map((now) => clock(secondsLeft(expires, now)))).toEqual([
    "5:00",
    "0:01",
    "0:00",
    "0:00",
  ]);
});
test("waits for the next unreached stage, catches up once and stops at terminal stages", () => {
  const timeline = [
    { stage: "PLACED", at: new Date(0).toISOString(), reached: true },
    { stage: "ACCEPTED", at: new Date(20000).toISOString(), reached: false },
  ] satisfies OrderView["timeline"];
  expect(nextDelay({ timeline, status: "PLACED" }, 100)).toBe(19900);
  expect(nextDelay({ timeline, status: "PLACED" }, 30000)).toBe(0);
  expect(nextDelay({ timeline, status: "CANCELLED" }, 100)).toBeNull();
  expect(nextDelay({ timeline: [], status: "DELIVERED" }, 100)).toBeNull();
});

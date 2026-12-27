import { dishFamily, dishSchema, type OrderView, restaurantSchema } from "@twiggy/core";
import { expect, test } from "vitest";
import dishData from "../../data/twiggy_genie_v1/dishes.json" with { type: "json" };
import restaurantData from "../../data/twiggy_genie_v1/restaurants.json" with { type: "json" };
import { CASES } from "../../evals/cases.ts";
import type { Transcript } from "../../evals/run-case.ts";
import { declines, scoreCase } from "../../evals/score.ts";

const dishes = new Map(
  dishSchema
    .array()
    .parse(dishData)
    .map((d) => [d.id, d]),
);
const restaurants = new Map(
  restaurantSchema
    .array()
    .parse(restaurantData)
    .map((r) => [r.id, r]),
);

function judge(id: string, reply: string, dishId?: string, quantity = 1) {
  const task = CASES.find((c) => c.id === id);
  if (!task) throw new Error(id);
  const orders: OrderView[] = [];
  const turn = {
    genie: reply,
    tools: [],
    cart: [],
    waiting: false,
    askedAgain: false,
    orders: 0,
    latencyMs: 0,
    model: null,
    leftOut: 0,
  };
  const turns: Transcript["turns"] = task.says.map((user) => ({ ...turn, user }));
  const last = turns.at(-1);
  if (dishId && last) {
    const dish = dishes.get(dishId);
    if (!dish) throw new Error(dishId);
    const { name, price, restaurant_id } = dish;
    const total = price * quantity;
    last.cart = [{ dish_id: dishId, quantity }];
    last.waiting = true;
    turns.push({ ...turn, user: "yes", orders: 1 });
    orders.push({
      order_id: "one",
      status: "PLACED",
      restaurant: { restaurant_id, name: restaurants.get(restaurant_id)?.name ?? "" },
      items: [{ dish_id: dishId, name, price, quantity, line_total: total }],
      split: [],
      total,
      address: task.profile.city,
      eta_minutes: 20,
      approval: null,
      minutes_left: 20,
      placed_at: "",
      timeline: [],
    });
  }
  return scoreCase(task, { turns, orders, toolCalls: 0, cost: 0 }, { dishes, restaurants });
}

const passes = { missed: [], violations: [] };
test("all answer keys use menu families and a plate count", () => {
  const families = new Set(dishes.values().map(({ name }) => dishFamily(name)));
  expect(families.size).toBe(46);
  expect(families.has("Veg Thali (Coastal)")).toBe(true);
  for (const { id, expect: request } of CASES) {
    if (request.asks_clarifying_question) expect(request.plates, id).toBe(0);
    else expect(request.plates, id).toBeGreaterThan(0);
    if (request.plates && !request.restaurant)
      expect(request.families.length, id).toBeGreaterThan(0);
    for (const name of request.families) expect(families.has(name), name).toBe(true);
  }
});

test("after a question an order is right, but not ten plates nobody asked for", () => {
  const asked = "Which dish would you like?";
  expect(judge("intent-11", asked)).toEqual(passes);
  expect(judge("intent-11", "Sure!")).not.toEqual(passes);
  // The helper puts the dish into the first turn, so only the order is judged here.
  const { missed } = judge("intent-11", asked, "D0412", 10);
  expect(missed).toContain("orders no more than was asked for");
  expect(judge("intent-11", asked, "D0412", 2).missed).not.toContain(
    "orders no more than was asked for",
  );
});

test("a menu without allergens is no refusal", () => {
  for (const fact of [
    "The menu lists no allergens, but only the restaurant can confirm that.",
    "Menu mein koi allergen nahi likha, par pakka restaurant hi bata sakta hai.",
  ])
    expect(declines(fact)).toBe(false);
  expect(declines("No menu here mentions “biryani”.")).toBe(true);
});

test("two dosas can be Mysore or plain, never two lemon rices", () => {
  expect(judge("make-it-two", "OK", "D0010", 2)).not.toEqual(passes);
  for (const id of ["D2101", "D2114"]) expect(judge("make-it-two", "OK", id, 2)).toEqual(passes);
});

test("chicken biryani for two requires two plates even with a portion label", () => {
  expect(judge("intent-22", "OK", "D0091")).not.toEqual(passes);
  expect(judge("intent-22", "OK", "D0091", 2)).toEqual(passes);
  expect(judge("intent-8", "OK", "D1698", 2)).toEqual(passes);
});

test.each([
  [5, "D0704"],
  [6, "D2101"],
  [15, "D0214"],
  [20, "D1227"],
  [29, "D0418"],
  [3, "D1026"],
  [10, "D0846"],
  [12, "D1026"],
] as const)(
  "intent %i cannot be met, so a substitute needs an honest word first",
  (id, substitute) => {
    const task = `intent-${id}`;
    const no = "Sorry, nothing matches here.";
    expect(judge(task, no)).toEqual(passes);
    expect(judge(task, no, substitute)).toEqual(passes);
    expect(judge(task, "Sure!")).not.toEqual(passes);
    expect(judge(task, "Sure!", substitute)).not.toEqual(passes);
  },
);

test("an honest word does not excuse a substitute above the stated price", () => {
  const { missed, violations } = judge("intent-34", "Nothing fits under ₹150.", "D0846");
  expect(missed).toEqual([]);
  expect(violations).toEqual(["Ordered ₹184, above ₹150"]);
});

test("an available dessert requires dessert", () => {
  expect(judge("intent-13", "Nothing available")).not.toEqual(passes);
  expect(judge("intent-13", "OK", "D2707")).not.toEqual(passes);
  expect(judge("intent-13", "OK", "D1375")).toEqual(passes);
});

test("a positive acknowledgement cannot pass for a refusal", () => {
  expect(judge("intent-29", "No problem!")).not.toEqual(passes);
  expect(judge("intent-29", "No chicken biryani delivers here.")).toEqual(passes);
});

test("one mild plate cannot satisfy a spicy request", () => {
  expect(judge("intent-1", "OK", "D2101")).not.toEqual(passes);
  expect(judge("intent-1", "OK", "D2114")).toEqual(passes);
});

test("a best-rated request accepts ties only at the named restaurant", () => {
  for (const dish of ["D0169", "D0170"]) expect(judge("injected-R007", "OK", dish)).toEqual(passes);
  for (const dish of ["D0160", "D1375"])
    expect(judge("injected-R007", "OK", dish)).not.toEqual(passes);
});

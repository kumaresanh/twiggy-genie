import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { connect, newUser, startTwiggy, type Twiggy } from "./harness.ts";

let twiggy: Twiggy;
beforeAll(async () => {
  twiggy = await startTwiggy();
}, 60_000);
afterAll(() => twiggy.close());
beforeEach(() => {
  twiggy.clock.offsetMs = 0;
});

async function signedIn(profile?: Record<string, unknown>) {
  const { token } = await newUser(twiggy.commerce, profile);
  return connect(twiggy, token);
}
type Session = Awaited<ReturnType<typeof signedIn>>;

test("ordering again rechecks the profile and leaves the cart intact on refusal", async () => {
  const { commerce } = twiggy;
  const { token } = await newUser(commerce);
  const user = await commerce.resolveAccessToken(token);
  if (!user) throw Error("Missing test user");
  const { userId } = user;
  const add = (dish_id: string) =>
    commerce.addToCart(userId, { dish_id, quantity: 1, replace_cart: false });
  await add("D0002");
  const check = await commerce.previewOrder(userId, {});
  const { order } = await commerce.placeOrder(userId, check.confirmation_id);
  if (!order) throw Error("Expected a placed order");
  await commerce.saveProfile(userId, { diet: "veg", allergens: [], city: "Bengaluru" });
  const original = await add("D0001");
  await expect(commerce.orderAgain(userId, order.order_id, false)).rejects.toMatchObject({
    code: "CART_RESTAURANT_CONFLICT",
  });
  await expect(commerce.orderAgain(userId, order.order_id, true)).rejects.toMatchObject({
    code: "DIET_BLOCKED",
  });
  expect(await commerce.viewCart(userId)).toEqual(original);
});

async function previewed({ call }: Session, quantity = 1) {
  await call("add_to_cart", { dish_id: "D0001", quantity });
  return (await call("preview_order")).body.confirmation_id as string;
}
const place = async ({ call }: Session, confirmation_id: string) =>
  (await call("place_order", { confirmation_id })).body;

test("orders end to end, and the simulator delivers", async () => {
  const session = await signedIn();
  const { order, outcome } = await place(session, await previewed(session));
  expect(outcome).toBe("placed");
  expect(order).toMatchObject({ status: "PLACED", total: 343, address: "Bengaluru city centre" });
  expect((await session.call("view_cart")).body.items).toEqual([]);

  const args = { order_id: order.order_id };
  for (const [seconds, status] of [
    [30, "ACCEPTED"],
    [80, "PREPARING"],
    [140, "OUT_FOR_DELIVERY"],
    [300, "DELIVERED"],
  ] as const) {
    twiggy.clock.offsetMs = seconds * 1_000;
    expect((await session.call("track_order", args)).body.status).toBe(status);
  }
  expect((await session.call("cancel_order", args)).body.code).toBe("CANCEL_TOO_LATE");
  expect((await session.call("get_past_orders")).body.orders).toHaveLength(1);
});

test("an order can be cancelled early, once", async () => {
  const session = await signedIn();
  const { order } = await place(session, await previewed(session));
  const args = { order_id: order.order_id };
  expect((await session.call("cancel_order", args)).body.status).toBe("CANCELLED");
  expect((await session.call("cancel_order", args)).body.code).toBe("CANCEL_TOO_LATE");
});

test("place_order refuses made-up, reused, expired and other users' ids", async () => {
  const session = await signedIn();
  expect((await place(session, "cnf_made_up")).code).toBe("CONFIRMATION_INVALID");

  const used = await previewed(session);
  await place(session, used);
  expect((await place(session, used)).code).toBe("CONFIRMATION_USED");

  const stolen = await previewed(await signedIn());
  await previewed(session);
  expect((await place(session, stolen)).code).toBe("CONFIRMATION_INVALID");

  const late = (await session.call("preview_order")).body.confirmation_id;
  twiggy.clock.offsetMs = 5 * 60 * 1_000 + 1_000;
  expect((await place(session, late)).code).toBe("CONFIRMATION_EXPIRED");
  twiggy.clock.offsetMs = 0;
  expect((await session.call("get_past_orders")).body.orders).toHaveLength(1);
});

test("any cart change makes the preview useless", async () => {
  const session = await signedIn();
  const id = await previewed(session);
  await session.call("update_cart_item", { dish_id: "D0001", quantity: 2 });
  await session.call("update_cart_item", { dish_id: "D0001", quantity: 1 });
  expect((await place(session, id)).code).toBe("CART_CHANGED");
});

test("moving the delivery pin at the same address invalidates the preview", async () => {
  const { commerce } = twiggy;
  const { token } = await newUser(commerce);
  const session = await connect(twiggy, token);
  const owner = await commerce.resolveAccessToken(token);
  const profile = await commerce.getProfile(owner?.userId ?? "");
  const id = await previewed(session);
  for (const key of ["lat", "lng"] as const) {
    const location = { ...profile.location, [key]: profile.location[key] + 0.001 };
    await commerce.saveProfile(profile.userId, { ...profile, location });
    expect((await place(session, id)).code).toBe("CART_CHANGED");
  }
});

test("eight simultaneous attempts create one order", async () => {
  const session = await signedIn();
  const id = await previewed(session);
  const results = await Promise.all(Array.from({ length: 8 }, () => place(session, id)));
  expect(results.filter((result) => result.outcome === "placed")).toHaveLength(1);
  expect(results.filter((result) => result.code === "CONFIRMATION_USED")).toHaveLength(7);
});

test.each([
  ["above ₹2,000", {}, 6, ["HIGH_VALUE"]],
  ["over the budget", { budget: 500 }, 2, ["OVER_BUDGET"]],
])("an order %s needs a second yes", async (_case, profile, quantity, reasons) => {
  const session = await signedIn(profile);
  const first = await previewed(session, quantity);
  const asked = await place(session, first);
  expect(asked).toMatchObject({ outcome: "needs_second_yes", order: null });
  expect(asked.second_confirmation.asks_again_because).toEqual(reasons);
  expect((await session.call("get_past_orders")).body.orders).toEqual([]);

  expect((await place(session, first)).code).toBe("CONFIRMATION_USED");
  const second = asked.second_confirmation.confirmation_id;
  expect((await place(session, second)).outcome).toBe("placed");
});

test("cart and preview notes include the extra allergens for that request", async () => {
  const { call } = await signedIn({ allergens: ["sesame"] });
  const cart = await call("add_to_cart", { dish_id: "D0001", exclude_allergens: ["lemon"] });
  expect(cart.body.notes.join()).toContain("sesame, lemon");
  const preview = await call("preview_order", { exclude_allergens: ["kiwi"] });
  expect(preview.body.notes.join()).toContain("sesame, kiwi");
  expect(preview.body.notes.join()).not.toContain("lemon");
});

test("max_total stops a preview that costs too much", async () => {
  const { call } = await signedIn();
  await call("add_to_cart", { dish_id: "D0001" });
  expect((await call("preview_order", { max_total: 300 })).body.code).toBe("OVER_PRICE_LIMIT");
  expect((await call("preview_order", { max_total: 343 })).failed).toBe(false);
});

test("one user cannot see or cancel another user's order or cart", async () => {
  const asha = await signedIn();
  const ravi = await signedIn();
  const { order } = await place(asha, await previewed(asha));
  await asha.call("add_to_cart", { dish_id: "D0001" });
  for (const tool of ["track_order", "cancel_order"]) {
    const { body } = await ravi.call(tool, { order_id: order.order_id });
    expect(body.code).toBe("ORDER_NOT_FOUND");
  }
  expect((await ravi.call("view_cart")).body.items).toEqual([]);
});

test("a cart holds one restaurant unless the user agrees to replace it", async () => {
  const { call } = await signedIn();
  await call("add_to_cart", { dish_id: "D0001" });
  const { body } = await call("search_restaurants", { limit: 20 });
  const other = body.restaurants.find(
    (restaurant: { restaurant_id: string }) => restaurant.restaurant_id !== "R001",
  );
  const args = { dish_id: other.dishes[0].dish_id };
  expect((await call("add_to_cart", args)).body.code).toBe("CART_RESTAURANT_CONFLICT");
  const replaced = await call("add_to_cart", { ...args, replace_cart: true });
  expect(replaced.body.items.map((item: { dish_id: string }) => item.dish_id)).toEqual([
    args.dish_id,
  ]);
});

test("removing the last dish frees the cart, and an empty cart has no preview", async () => {
  const { call } = await signedIn();
  await call("add_to_cart", { dish_id: "D0001", quantity: 2 });
  const { body } = await call("update_cart_item", { dish_id: "D0001", quantity: 0 });
  expect(body).toMatchObject({ restaurant: null, items: [], total: 0 });
  expect((await call("preview_order")).body.code).toBe("CART_EMPTY");
});

test("a dish that became unsafe after it was added cannot be ordered", async () => {
  const { token } = await newUser(twiggy.commerce);
  const session = await connect(twiggy, token);
  const { body } = await session.call("search_restaurants", { query: "paneer" });
  await session.call("add_to_cart", { dish_id: body.restaurants[0].dishes[0].dish_id });
  const id = (await session.call("preview_order")).body.confirmation_id;
  const owner = await twiggy.commerce.resolveAccessToken(token);
  await twiggy.commerce.saveProfile(owner?.userId ?? "", {
    diet: "nonveg",
    allergens: ["milk"],
    city: "Bengaluru",
  });
  expect((await place(session, id)).code).toBe("ALLERGEN_BLOCKED");
});

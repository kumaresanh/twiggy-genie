import { commerceFor } from "@twiggy/commerce";
import { schema } from "@twiggy/database";
import { seedCatalog } from "@twiggy/database/seed";
import { DATASET_FOLDER } from "@twiggy/database/setup";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { connect, connectWith, newUser, startTwiggy, type Twiggy } from "./harness.ts";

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

async function owner(profile?: Record<string, unknown>) {
  const { token } = await newUser(twiggy.commerce, profile);
  const found = await twiggy.commerce.resolveAccessToken(token);
  if (!found) throw Error("Missing test user");
  return found;
}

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

test("retrying a cancellation returns the original cancelled order", async () => {
  const session = await signedIn();
  const { order } = await place(session, await previewed(session));
  const args = { order_id: order.order_id };
  const cancelled = await session.call("cancel_order", args);
  expect(cancelled.body.status).toBe("CANCELLED");
  twiggy.clock.offsetMs = 90_000;
  expect(await session.call("cancel_order", args)).toEqual(cancelled);
  expect((await place(session, await previewed(session))).outcome).toBe("placed");
});

test("a lost answer can be recovered by id without placing a second order", async () => {
  const session = await signedIn();
  const confirmation_id = await previewed(session);
  const result = await place(session, confirmation_id);
  const order_id = result.order.order_id;
  expect(result).toMatchObject({ order_id, total: 343, status: "PLACED", confirmation_id: null });
  const retry = await session.call("place_order", { confirmation_id });
  expect(retry).toMatchObject({ failed: true, body: { code: "CONFIRMATION_USED", order_id } });
  expect(retry.body.message).toContain(`already placed order ${order_id}`);
  expect(retry.body.message).toContain("Nothing new was ordered");
  const { orders } = schema;
  expect(
    await twiggy.db
      .select({ id: orders.id })
      .from(orders)
      .where(eq(orders.confirmationId, confirmation_id)),
  ).toEqual([{ id: order_id }]);
  const stolen = await place(await signedIn(), confirmation_id);
  expect(stolen.code).toBe("CONFIRMATION_INVALID");
  expect(stolen).not.toHaveProperty("order_id");
  expect(stolen.message).not.toContain(order_id);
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

// PGlite has one connection, so only a real server can have two at work.
test.runIf(process.env.TEST_DATABASE_URL)(
  "a deploy that loads the menu stops no cart",
  async () => {
    const session = await signedIn();
    await twiggy.db.transaction(async (deploy) => {
      await seedCatalog(deploy, DATASET_FOLDER);
      // The deploy still holds its locks here.
      expect((await session.call("add_to_cart", { dish_id: "D0001" })).failed).toBe(false);
    });
  },
);

test.each([
  ["above ₹2,000", {}, 6, ["HIGH_VALUE"]],
  ["over the budget", { budget: 500 }, 2, ["OVER_BUDGET"]],
])("an order %s needs a second yes", async (_case, profile, quantity, reasons) => {
  const session = await signedIn(profile);
  const first = await previewed(session, quantity);
  const asked = await place(session, first);
  expect(asked).toMatchObject({
    outcome: "needs_second_yes",
    order: null,
    order_id: null,
    status: null,
    total: 343 * quantity,
    confirmation_id: asked.second_confirmation.confirmation_id,
  });
  expect(asked.second_confirmation.asks_again_because).toEqual(reasons);
  expect((await session.call("get_past_orders")).body.orders).toEqual([]);

  const retry = await place(session, first);
  expect(retry.code).toBe("CONFIRMATION_USED");
  expect(retry.message).toMatch(/second question.*nothing was ordered yet/i);
  expect(retry).not.toHaveProperty("order_id");
  const second = asked.second_confirmation.confirmation_id;
  expect((await place(session, second)).outcome).toBe("placed");
});

test("preview, yes, preview, yes places a large order", async () => {
  const session = await signedIn();
  await session.call("add_to_cart", { dish_id: "D0001", quantity: 6 });
  const first = (await session.call("preview_order")).body;
  expect(first.next_step).toMatch(/second yes.*₹2,058, above ₹2,000/i);
  const asked = await place(session, first.confirmation_id);
  expect(asked.outcome).toBe("needs_second_yes");
  expect(asked.next_step).toContain("₹2,058, above ₹2,000");
  twiggy.clock.offsetMs = 60_000;
  const second = (await session.call("preview_order")).body;
  expect(second.next_step).toContain("This is the second ask");
  expect(second.expires_at).toBe(asked.second_confirmation.expires_at);
  expect((await place(session, second.confirmation_id)).outcome).toBe("placed");
  expect((await place(session, asked.confirmation_id)).code).toBe("CART_CHANGED");
});

test("a changed cart or expired first yes starts both questions again", async () => {
  const session = await signedIn({ budget: 300 });
  const ask = async (id: string) =>
    expect((await place(session, id)).outcome).toBe("needs_second_yes");
  await ask(await previewed(session));
  await session.call("update_cart_item", { dish_id: "D0001", quantity: 2 });
  await session.call("update_cart_item", { dish_id: "D0001", quantity: 1 });
  await ask((await session.call("preview_order")).body.confirmation_id);
  twiggy.clock.offsetMs = 301_000;
  await ask((await session.call("preview_order")).body.confirmation_id);
});

test("only an exact recent order needs a second yes, even with another order in between", async () => {
  const session = await signedIn();
  expect((await place(session, await previewed(session))).outcome).toBe("placed");
  expect((await place(session, await previewed(session, 2))).outcome).toBe("placed");
  await session.call("add_to_cart", { dish_id: "D0001" });
  const preview = (await session.call("preview_order")).body;
  expect(preview.asks_again_because).toEqual(["SAME_ORDER_AGAIN"]);
  expect(preview.next_step).toMatch(/second yes.*ordered exactly this/i);
  const asked = await place(session, preview.confirmation_id);
  expect(asked.outcome).toBe("needs_second_yes");
  expect(asked.second_confirmation.asks_again_because).toEqual(["SAME_ORDER_AGAIN"]);
  expect(asked.next_step).toContain("ordered exactly this");
  expect((await place(session, asked.confirmation_id)).outcome).toBe("placed");
  twiggy.clock.offsetMs = 121_000;
  expect((await place(session, await previewed(session))).outcome).toBe("placed");
});

test("separate orders are never combined into a match", async () => {
  const session = await signedIn();
  const { call } = session;
  for (const dish_id of ["D0001", "D0002"]) {
    await call("add_to_cart", { dish_id });
    expect((await place(session, (await call("preview_order")).body.confirmation_id)).outcome).toBe(
      "placed",
    );
  }
  for (const dish_id of ["D0002", "D0001"]) await call("add_to_cart", { dish_id });
  expect((await place(session, (await call("preview_order")).body.confirmation_id)).outcome).toBe(
    "placed",
  );
  for (const dish_id of ["D0001", "D0002"]) await call("add_to_cart", { dish_id });
  expect((await call("preview_order")).body.asks_again_because).toEqual(["SAME_ORDER_AGAIN"]);
});

test("a cart-only token cannot place or cancel through MCP or commerce", async () => {
  const { commerce } = twiggy;
  const full = await newUser(commerce);
  const user = await commerce.resolveAccessToken(full.token);
  if (!user) throw Error("Missing test user");
  expect(user.access.canOrder).toBe(true);
  const { userId } = user;
  const limited = await commerce.issueAccessToken(userId, "Shopping", { canOrder: false });
  const normal = await commerce.issueAccessToken(userId, "Ordering");
  expect(await commerce.listAccessTokens(userId)).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ id: limited.id, can_order: false }),
      expect.objectContaining({ id: normal.id, can_order: true }),
    ]),
  );
  const session = await connect(twiggy, limited.token);
  const { client } = session;
  expect(client.getInstructions()).toMatch(/prepare the cart.*website/i);
  const names = (await client.listTools()).tools.map((tool) => tool.name);
  expect(names).not.toContain("place_order");
  expect(names).not.toContain("cancel_order");
  const confirmation_id = await previewed(session);
  expect((await session.call("preview_order")).body.next_step).toContain("website");
  const found = await commerce.resolveAccessToken(limited.token);
  if (!found) throw Error("Missing token");
  const restricted = commerceFor(commerce, found.access);
  const denied = { code: "ORDERING_DISABLED" };
  await expect(restricted.placeOrder(userId, confirmation_id)).rejects.toMatchObject(denied);
  const refused = async (name: string, args: Record<string, string>) =>
    client.callTool({ name, arguments: args }).then(
      (result) => result.isError,
      () => true,
    );
  expect(await refused("place_order", { confirmation_id })).toBe(true);
  const { order_id } = await place(await connect(twiggy, normal.token), confirmation_id);
  expect(order_id).toBeTruthy();
  await expect(restricted.cancelOrder(userId, order_id)).rejects.toMatchObject(denied);
  expect(await refused("cancel_order", { order_id })).toBe(true);
  expect((await commerce.trackOrder(userId, order_id)).status).toBe("PLACED");
});

test("a token cannot spend more than its limit, and a cancelled order costs nothing", async () => {
  const { commerce } = twiggy;
  const { userId } = await owner();
  const { id, token } = await commerce.issueAccessToken(userId, "Claude", { spendingLimit: 500 });
  const claude = await connect(twiggy, token);
  const spent = async () => (await commerce.listAccessTokens(userId)).find((t) => t.id === id);

  const { order_id } = await place(claude, await previewed(claude));
  expect(await spent()).toMatchObject({ spending_limit: 500, spent: 343 });

  await claude.call("add_to_cart", { dish_id: "D0002" });
  const refused = await claude.call("preview_order");
  expect(refused).toMatchObject({ failed: true, body: { code: "OVER_SPENDING_LIMIT" } });
  expect(refused.body.message).toMatch(/“Claude” may still spend ₹157 of its ₹500.*website/);
  // A yes to a preview from the website does not help the assistant, and works on the website.
  const { confirmation_id } = await commerce.previewOrder(userId, {});
  expect((await place(claude, confirmation_id)).code).toBe("OVER_SPENDING_LIMIT");
  expect(await commerce.listOrders(userId)).toMatchObject({ orders: [{ order_id }] });

  await claude.call("cancel_order", { order_id });
  expect(await spent()).toMatchObject({ spent: 0 });
  expect((await place(claude, confirmation_id)).outcome).toBe("placed");
});

test("the limit of a token also holds when it talks to Genie", async () => {
  const { userId } = await owner();
  const { token } = await twiggy.commerce.issueAccessToken(userId, "Script", {
    spendingLimit: 100,
  });
  const found = await twiggy.commerce.resolveAccessToken(token);
  if (!found) throw Error("Missing token");
  const { client, call } = await connectWith(twiggy.endpoint.fetchAs(userId, found.access));
  await call("add_to_cart", { dish_id: "D0001" });
  expect((await call("preview_order")).body.code).toBe("OVER_SPENDING_LIMIT");
  await client.close();
});

test("an order keeps who passed on the yes, and why we asked twice", async () => {
  const { commerce, endpoint } = twiggy;
  const { userId } = await owner({ budget: 300 });
  const { id, token } = await commerce.issueAccessToken(userId, "Claude");
  const twice = async (session: Pick<Session, "call">) => {
    await session.call("add_to_cart", { dish_id: "D0001" });
    const first = (await session.call("preview_order")).body.confirmation_id;
    const { confirmation_id } = (await session.call("place_order", { confirmation_id: first }))
      .body;
    return (await session.call("place_order", { confirmation_id })).body.order;
  };
  const asked_twice_because = ["OVER_BUDGET"];
  const byClaude = await twice(await connect(twiggy, token));
  expect(byClaude.approval).toEqual({ via: "assistant", assistant: "Claude", asked_twice_because });
  // The name stays when the token is gone.
  await commerce.revokeAccessToken(userId, id);
  expect(await commerce.trackOrder(userId, byClaude.order_id)).toMatchObject({
    approval: byClaude.approval,
  });
  twiggy.clock.offsetMs = 3 * 60_000;
  const byGenie = await twice(await connectWith(endpoint.fetchAs(userId)));
  expect(byGenie.approval).toEqual({ via: "genie", assistant: null, asked_twice_because });

  await commerce.saveProfile(userId, { diet: "nonveg", allergens: [], city: "Bengaluru" });
  await commerce.addToCart(userId, { dish_id: "D0002", quantity: 1, replace_cart: false });
  const { confirmation_id } = await commerce.previewOrder(userId, {});
  expect((await commerce.placeOrder(userId, confirmation_id)).order?.approval).toEqual({
    via: "website",
    assistant: null,
    asked_twice_because: [],
  });
  const { orders } = schema;
  const before = { approvedVia: null, askedTwiceBecause: null };
  await twiggy.db.update(orders).set(before).where(eq(orders.id, byClaude.order_id));
  expect((await commerce.trackOrder(userId, byClaude.order_id)).approval).toBeNull();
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

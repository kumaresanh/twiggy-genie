import { schema } from "@twiggy/database";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { connect, newUser, startTwiggy, type Twiggy } from "./harness.ts";

const DOSA = "D0001"; // ₹343, spice 4
const MILD = "D0020"; // ₹286, spice 1
const RICE = "D0023"; // ₹228, spice 1, peanut
const ELSEWHERE = "D1810"; // ₹341, restaurant R073
const CLOSED = "D0301"; // restaurant R013, closed

let twiggy: Twiggy;
beforeAll(async () => {
  twiggy = await startTwiggy();
}, 60_000);
afterAll(() => twiggy.close());

async function signedIn(profile?: Record<string, unknown>) {
  const { token } = await newUser(twiggy.commerce, profile);
  const session = await connect(twiggy, token);
  const { call } = session;
  return {
    call,
    add: (dish_id: string, args: Record<string, unknown> = {}) =>
      call("add_to_cart", { dish_id, ...args }),
    set: (dish_id: string, quantity: number, args: Record<string, unknown> = {}) =>
      call("update_cart_item", { dish_id, quantity, ...args }),
    cart: async () => (await call("view_cart")).body,
    /** "D0001x2 D0020x1" */
    lines: async () =>
      (await call("view_cart")).body.items
        .map((item: { dish_id: string; quantity: number }) => `${item.dish_id}x${item.quantity}`)
        .join(" "),
    preview: (args: Record<string, unknown> = {}) => call("preview_order", args),
    place: (confirmation_id: string) => call("place_order", { confirmation_id }),
  };
}
type Session = Awaited<ReturnType<typeof signedIn>>;

async function holding(...dishIds: string[]) {
  const session = await signedIn();
  for (const id of dishIds) expect((await session.add(id)).failed).toBe(false);
  return session;
}

/** Changes a dish in the database, then puts it back. */
async function whileDishIs(
  id: string,
  change: Partial<typeof schema.dishes.$inferInsert>,
  run: () => Promise<void>,
) {
  const { dishes } = schema;
  const [before] = await twiggy.db.select().from(dishes).where(eq(dishes.id, id));
  if (!before) throw new Error(`no dish ${id}`);
  await twiggy.db.update(dishes).set(change).where(eq(dishes.id, id));
  try {
    await run();
  } finally {
    await twiggy.db.update(dishes).set(before).where(eq(dishes.id, id));
  }
}

/** The call is refused with this code and the cart stays exactly as it was. */
async function refused(
  session: Session,
  code: string,
  attempt: () => Promise<{ failed: boolean; body: { code?: string } }>,
) {
  const before = await session.cart();
  const result = await attempt();
  expect(result).toMatchObject({ failed: true, body: { code } });
  expect(await session.cart()).toEqual(before);
}

describe("max_total", () => {
  test("counts the whole cart when adding, and allows exactly the limit", async () => {
    const s = await holding(DOSA);
    await refused(s, "OVER_PRICE_LIMIT", () => s.add(MILD, { max_total: 628 }));
    expect((await s.add(MILD, { max_total: 629 })).body.total).toBe(629);
  });

  test("refuses a first dish that is too dear and leaves the cart empty", async () => {
    const s = await signedIn();
    await refused(s, "OVER_PRICE_LIMIT", () => s.add(DOSA, { max_total: 342 }));
    expect(await s.lines()).toBe("");
  });

  test("counts the whole cart when raising a quantity", async () => {
    const s = await holding(DOSA, MILD);
    await refused(s, "OVER_PRICE_LIMIT", () => s.set(MILD, 2, { max_total: 914 }));
    expect((await s.set(MILD, 2, { max_total: 915 })).body.total).toBe(915);
  });

  test("refuses a preview above the limit", async () => {
    const s = await holding(DOSA);
    await refused(s, "OVER_PRICE_LIMIT", () => s.preview({ max_total: 342 }));
    expect((await s.preview({ max_total: 343 })).failed).toBe(false);
  });
});

describe("time and spice", () => {
  test.each([
    ["too mild", MILD, { min_spice: 3 }],
    ["too spicy", DOSA, { max_spice: 2 }],
  ])("refuses a dish that is %s", async (_case, dish, limits) => {
    const s = await holding(RICE);
    await refused(s, "OUTSIDE_SPICE_LIMIT", () => s.add(dish, limits));
  });

  test("refuses raising a dish outside the spice limit", async () => {
    const s = await holding(DOSA);
    await refused(s, "OUTSIDE_SPICE_LIMIT", () => s.set(DOSA, 2, { max_spice: 3 }));
  });

  test("refuses adding or raising past the time limit", async () => {
    const s = await holding(DOSA);
    const limits = { max_eta_minutes: (await s.cart()).eta_minutes - 1 };
    await refused(s, "OVER_TIME_LIMIT", () => s.add(MILD, limits));
    await refused(s, "OVER_TIME_LIMIT", () => s.set(DOSA, 2, limits));
  });

  test("lets the slowest dish already in the cart break the time limit", async () => {
    const s = await holding(DOSA);
    const quick = (await s.cart()).eta_minutes;
    await whileDishIs(MILD, { prep_minutes: 90 }, async () => {
      await s.add(MILD);
      await refused(s, "OVER_TIME_LIMIT", () => s.add(RICE, { max_eta_minutes: quick + 5 }));
    });
  });
});

describe("limits use the menu as it is now", () => {
  test.each([
    ["price", { price: 900 }, { max_total: 343 }, "OVER_PRICE_LIMIT"],
    ["spice", { spice_level: 5 }, { max_spice: 4 }, "OUTSIDE_SPICE_LIMIT"],
    ["cooking time", { prep_minutes: 200 }, { max_eta_minutes: 120 }, "OVER_TIME_LIMIT"],
  ])("after the %s changed since get_menu", async (_case, change, limits, code) => {
    const s = await signedIn();
    await s.call("get_menu", { restaurant_id: "R001" });
    await whileDishIs(DOSA, change, () => refused(s, code, () => s.add(DOSA, limits)));
    expect((await s.add(DOSA, limits)).failed).toBe(false);
  });
});

describe("changing quantities", () => {
  test("refuses more of a dish with an excluded allergen", async () => {
    const s = await holding(RICE);
    await refused(s, "ALLERGEN_BLOCKED", () => s.set(RICE, 2, { exclude_allergens: ["peanut"] }));
  });

  test("refuses more of a dish outside a stricter diet", async () => {
    const s = await holding(DOSA);
    await refused(s, "DIET_BLOCKED", () => s.set(DOSA, 2, { diet: "jain" }));
  });

  test.each([
    ["lowering", 1, `${RICE}x1 ${DOSA}x1`],
    ["keeping", 3, `${RICE}x3 ${DOSA}x1`],
    ["removing", 0, `${DOSA}x1`],
  ])("always allows %s, whatever the limits say", async (_case, quantity, left) => {
    const s = await holding(RICE, DOSA);
    await s.set(RICE, 3);
    const limits = {
      exclude_allergens: ["peanut"],
      diet: "jain",
      max_total: 1,
      max_eta_minutes: 1,
      min_spice: 5,
    };
    expect((await s.set(RICE, quantity, limits)).failed).toBe(false);
    expect((await s.lines()).split(" ").sort()).toEqual(left.split(" ").sort());
  });
});

describe("replaces_dish_id", () => {
  const swap = (s: Session, from: string, to: string, args: Record<string, unknown> = {}) =>
    s.add(to, { replaces_dish_id: from, ...args });

  test("swaps in one step and judges the total without the old dish", async () => {
    const s = await holding(DOSA, RICE);
    expect((await swap(s, DOSA, MILD, { max_total: 514 })).body.total).toBe(514);
    expect(await s.lines()).toBe(`${MILD}x1 ${RICE}x1`);
  });

  test.each([
    ["price", MILD, { max_total: 285 }, "OVER_PRICE_LIMIT"],
    ["allergy", RICE, { exclude_allergens: ["peanut"] }, "ALLERGEN_BLOCKED"],
    ["diet", MILD, { diet: "jain" }, "DIET_BLOCKED"],
    ["spice", MILD, { min_spice: 3 }, "OUTSIDE_SPICE_LIMIT"],
    ["time", MILD, { max_eta_minutes: 1 }, "OVER_TIME_LIMIT"],
    ["closed kitchen", CLOSED, {}, "RESTAURANT_CLOSED"],
    ["price at another restaurant", ELSEWHERE, { max_total: 340 }, "OVER_PRICE_LIMIT"],
  ])("keeps the old dish when refused for %s", async (_case, dish, args, code) => {
    const s = await holding(DOSA);
    await refused(s, code, () => swap(s, DOSA, dish, args));
  });

  test("moves a one-dish cart to another restaurant without replace_cart", async () => {
    const s = await holding(DOSA);
    expect((await swap(s, DOSA, ELSEWHERE)).body.restaurant.restaurant_id).toBe("R073");
    expect(await s.lines()).toBe(`${ELSEWHERE}x1`);
  });

  test("will not mix restaurants when another dish stays", async () => {
    const s = await holding(DOSA, MILD);
    await refused(s, "CART_RESTAURANT_CONFLICT", () => swap(s, DOSA, ELSEWHERE));
  });

  test("refuses an id that is not in the cart, even with replace_cart", async () => {
    const s = await holding(DOSA);
    await refused(s, "DISH_NOT_FOUND", () => swap(s, RICE, MILD));
    await refused(s, "DISH_NOT_FOUND", () => swap(s, RICE, ELSEWHERE, { replace_cart: true }));
  });

  test("refuses to swap a dish for itself when it is not in the cart", async () => {
    const s = await signedIn();
    expect((await swap(s, DOSA, DOSA)).body.code).toBe("DISH_NOT_FOUND");
  });
});

describe("preview restrictions still hold at place_order", () => {
  const peanutFree = { exclude_allergens: ["peanut"] };
  const nowHasPeanut = (run: () => Promise<void>) =>
    whileDishIs(DOSA, { allergens: ["peanut"] }, run);
  const placesNothing = async (s: Session, confirmation_id: string, code: string) => {
    await refused(s, code, () => s.place(confirmation_id));
    const used = await twiggy.db
      .select()
      .from(schema.orders)
      .where(eq(schema.orders.confirmationId, confirmation_id));
    expect(used).toEqual([]);
  };

  test("refuses an allergen that appeared after the preview", async () => {
    const s = await holding(DOSA);
    const { body } = await s.preview(peanutFree);
    await nowHasPeanut(() => placesNothing(s, body.confirmation_id, "ALLERGEN_BLOCKED"));
  });

  test("refuses a dish that left the diet after the preview", async () => {
    const s = await holding(DOSA);
    const { body } = await s.preview({ diet: "veg" });
    await whileDishIs(DOSA, { veg_type: "nonveg" }, () =>
      placesNothing(s, body.confirmation_id, "DIET_BLOCKED"),
    );
  });

  test("keeps the restriction through the second confirmation", async () => {
    const s = await holding(DOSA);
    await s.set(DOSA, 6);
    const first = await s.preview(peanutFree);
    const second = await s.place(first.body.confirmation_id);
    expect(second.body.outcome).toBe("needs_second_yes");
    const id = second.body.second_confirmation.confirmation_id;
    await nowHasPeanut(() => placesNothing(s, id, "ALLERGEN_BLOCKED"));
    expect((await s.place(id)).body.outcome).toBe("placed");
  });

  test("shows the items, address and total in the second confirmation", async () => {
    const s = await holding(DOSA, MILD);
    await s.set(DOSA, 6);
    const cart = await s.cart();
    const first = await s.preview();
    const { body } = await s.place(first.body.confirmation_id);
    expect(body.order).toBeNull();
    expect(body.second_confirmation).toMatchObject({
      restaurant: cart.restaurant,
      items: cart.items,
      address: cart.address,
      total: 6 * 343 + 286,
    });
  });
});

test("an ordinary add, preview and order needs none of the new inputs", async () => {
  const s = await holding(DOSA);
  const preview = await s.preview();
  const { body } = await s.place(preview.body.confirmation_id);
  expect(body).toMatchObject({ outcome: "placed", order: { total: 343 } });
  expect(await s.lines()).toBe("");
});

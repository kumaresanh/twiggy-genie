import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { connect, newUser, startTwiggy, type Twiggy } from "./harness.ts";

/** One host, friends with a link, one yes. */

let twiggy: Twiggy;
beforeAll(async () => {
  twiggy = await startTwiggy();
}, 60_000);
afterAll(() => twiggy.close());

async function someone(profile: Record<string, unknown> = {}) {
  const { commerce } = twiggy;
  const { token } = await newUser(commerce, profile);
  const id = (await commerce.resolveAccessToken(token))?.userId ?? "";
  const add = (dish_id: string, quantity = 1) =>
    commerce.addToCart(id, { dish_id, quantity, replace_cart: false });
  const join = (group: string, name: string, replace_cart = false) =>
    commerce.joinGroup(id, group, { name, replace_cart });
  return { id, token, add, join, cart: () => commerce.viewCart(id) };
}

/** Open restaurants with a peanut dish and a dish that everybody can eat. */
async function findMenu() {
  const { commerce } = twiggy;
  const guest = { guest: "Bengaluru" } as const;
  for (const { restaurant_id } of await commerce.listRestaurants(guest)) {
    const { dishes } = await commerce.getMenu(guest, restaurant_id);
    const open = dishes.filter(({ orderable }) => orderable);
    const peanut = open.find(({ allergens }) => allergens.includes("peanut"));
    const plain = open.filter((dish) => dish.jain_friendly && dish.allergens.length === 0);
    const [mine, theirs] = plain;
    if (peanut && mine && theirs) return { restaurant_id, peanut, mine, theirs };
  }
  throw new Error("The dataset has no such restaurant.");
}

async function startGroup() {
  const menu = await findMenu();
  const host = await someone({ allergens: ["peanut"] });
  await host.add(menu.mine.dish_id);
  const { group_id } = await twiggy.commerce.shareCart(host.id);
  const friend = await someone();
  await friend.join(group_id, "Ravi");
  const view = (id: string) => twiggy.commerce.viewGroup(id, group_id);
  return { menu, host, friend, group_id, view };
}

const refused = (code: string) => expect.objectContaining({ code });

describe("a group order", () => {
  test("friends add dishes, the host orders with one yes, and everyone sees their part", async () => {
    const { commerce } = twiggy;
    const { menu, host, friend, view } = await startGroup();
    await friend.add(menu.mine.dish_id, 2);
    await friend.add(menu.theirs.dish_id);
    const [mine, theirs] = [menu.mine.price, 2 * menu.mine.price + menu.theirs.price];

    const preview = await commerce.previewOrder(host.id, {});
    expect(preview).toMatchObject({ total: mine + theirs, group: { role: "host" } });
    expect(preview.items).toHaveLength(1);
    expect(preview.friends).toMatchObject([{ name: "Ravi", total: theirs }]);
    expect((await view(friend.id)).people).toMatchObject([
      { is_you: false, total: mine },
      { name: "Ravi", is_you: true, total: theirs },
    ]);

    const { order } = await commerce.placeOrder(host.id, preview.confirmation_id);
    expect(order?.items.find(({ dish_id }) => dish_id === menu.mine.dish_id)?.quantity).toBe(3);
    expect(order?.split.map(({ total }) => total).toSorted((a, b) => a - b)).toEqual(
      [mine, theirs].toSorted((a, b) => a - b),
    );
    expect(await view(friend.id)).toMatchObject({ order: { status: "PLACED" }, role: "friend" });
    expect(await friend.cart()).toMatchObject({ items: [], group: null });
    expect(await host.cart()).toMatchObject({ items: [], friends: [], group: null });
  });

  test("everyone is held to their own allergies, also at the preview", async () => {
    const { commerce } = twiggy;
    const { menu, host, friend } = await startGroup();
    const other = await someone({ allergens: ["peanut"] });
    await other.join((await commerce.shareCart(host.id)).group_id, "Meera");
    // The host avoids peanut, and the friend does not.
    await friend.add(menu.peanut.dish_id);
    await expect(host.add(menu.peanut.dish_id)).rejects.toEqual(refused("ALLERGEN_BLOCKED"));
    await expect(other.add(menu.peanut.dish_id)).rejects.toEqual(refused("ALLERGEN_BLOCKED"));
    expect(await commerce.previewOrder(host.id, {})).toMatchObject({
      friends: [{ name: "Ravi" }],
    });

    await commerce.saveProfile(friend.id, {
      diet: "nonveg",
      allergens: ["peanut"],
      city: "Bengaluru",
    });
    await expect(commerce.previewOrder(host.id, {})).rejects.toEqual(refused("ALLERGEN_BLOCKED"));
  });

  test("a dish that a friend adds after the preview voids the yes", async () => {
    const { commerce } = twiggy;
    const { menu, host, friend } = await startGroup();
    const { confirmation_id } = await commerce.previewOrder(host.id, {});
    await friend.add(menu.theirs.dish_id);
    await expect(commerce.placeOrder(host.id, confirmation_id)).rejects.toEqual(
      refused("CART_CHANGED"),
    );
  });

  test("a friend cannot place the order, use another restaurant or see the address", async () => {
    const { commerce } = twiggy;
    const { menu, friend } = await startGroup();
    const cart = await friend.add(menu.theirs.dish_id);
    expect(cart).toMatchObject({ address: "Evaluation user’s address", group: { role: "friend" } });
    await expect(commerce.previewOrder(friend.id, {})).rejects.toEqual(refused("GROUP_ORDER"));
    const { restaurants } = await commerce.searchRestaurants(friend.id, { limit: 20 });
    expect(restaurants.map(({ restaurant_id }) => restaurant_id)).toEqual([menu.restaurant_id]);
    const others = await commerce.listRestaurants({ guest: "Bengaluru" });
    const elsewhere = others.find((one) => one.restaurant_id !== menu.restaurant_id && one.is_open);
    const { dishes } = await commerce.getMenu(friend.id, elsewhere?.restaurant_id ?? "");
    expect(dishes.every(({ orderable }) => !orderable)).toBe(true);
    await expect(friend.add(dishes[0]?.dish_id ?? "")).rejects.toEqual(refused("GROUP_ORDER"));
  });

  test("the host cannot drop the friends' dishes by accident", async () => {
    const { commerce } = twiggy;
    const { menu, host, friend, view } = await startGroup();
    await friend.add(menu.theirs.dish_id);
    const remove = { dish_id: menu.mine.dish_id, quantity: 0 };
    await expect(commerce.updateCartItem(host.id, remove)).rejects.toEqual(refused("GROUP_ORDER"));
    await commerce.leaveGroup(host.id);
    expect(await host.cart()).toMatchObject({ friends: [], group: null });
    expect((await host.cart()).items).toHaveLength(1);
    expect(await friend.cart()).toMatchObject({ items: [], group: null });
    await expect(view(friend.id)).rejects.toEqual(refused("GROUP_NOT_FOUND"));
  });

  test("a friend who leaves takes the dishes along, and the host's preview with them", async () => {
    const { commerce } = twiggy;
    const { menu, host, friend } = await startGroup();
    await friend.add(menu.theirs.dish_id);
    const { confirmation_id } = await commerce.previewOrder(host.id, {});
    await commerce.leaveGroup(friend.id);
    expect(await host.cart()).toMatchObject({ friends: [], total: menu.mine.price });
    await expect(commerce.placeOrder(host.id, confirmation_id)).rejects.toEqual(
      refused("CART_CHANGED"),
    );
  });

  test("joining asks before it empties a cart, and a stranger sees no dishes", async () => {
    const { menu, group_id, view } = await startGroup();
    const late = await someone();
    await late.add(menu.theirs.dish_id);
    expect(await view(late.id)).toMatchObject({ role: "visitor", people: [], total: 0 });
    await expect(late.join(group_id, "Late")).rejects.toEqual(refused("CART_RESTAURANT_CONFLICT"));
    await late.join(group_id, "Late", true);
    expect(await late.cart()).toMatchObject({ items: [], group: { role: "friend" } });
    await expect(late.join("no-such-group", "Late")).rejects.toEqual(refused("GROUP_NOT_FOUND"));
  });

  test("friends who add at the same moment lose nothing", async () => {
    const { menu, host, friend, group_id } = await startGroup();
    const more = await Promise.all(
      ["Asha", "Zoya", "Kabir"].map(async (name) => {
        const one = await someone();
        await one.join(group_id, name);
        return one;
      }),
    );
    await Promise.all([host, friend, ...more].map((one) => one.add(menu.theirs.dish_id)));
    const cart = await host.cart();
    expect(cart.friends).toHaveLength(4);
    expect(cart.total).toBe(menu.mine.price + 5 * menu.theirs.price);
  });
});

test("share_cart gives an assistant the link, but not for an empty cart", async () => {
  const { mine } = await findMenu();
  const host = await someone();
  const assistant = await connect(twiggy, host.token);
  expect(await assistant.call("share_cart")).toMatchObject({
    failed: true,
    body: { code: "CART_EMPTY" },
  });
  await host.add(mine.dish_id);
  const { body } = await assistant.call("share_cart");
  expect(body.link).toMatch(/\/group\/[\w-]{22}$/);
  expect((await assistant.call("share_cart")).body.link).toBe(body.link);
});

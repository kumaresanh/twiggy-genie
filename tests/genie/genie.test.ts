import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { startTwiggy, type Twiggy } from "../contract/harness.ts";
import { startChat } from "./chat.ts";

/** All from restaurant R001 in Bengaluru. */
const MYSORE_DOSA = "D0001"; // ₹343, spice 4
const PLAIN_DOSA = "D0020"; // ₹286, spice 1
const PEANUT_RICE = "D0023"; // ₹228, contains peanut

const search = (query: string) => ({ search_restaurants: { query } });
const menu = { get_menu: { restaurant_id: "R001" } };
const add = (dish_id: string, quantity = 1) => ({ add_to_cart: { dish_id, quantity } });
const setTo = (dish_id: string, quantity: number) => ({ update_cart_item: { dish_id, quantity } });

let twiggy: Twiggy;
beforeAll(async () => {
  twiggy = await startTwiggy();
}, 60_000);
afterAll(() => twiggy.close());
beforeEach(() => {
  twiggy.clock.offsetMs = 0;
  vi.spyOn(console, "error").mockImplementation(() => {});
});

const ordersOf = async (userId: string) => (await twiggy.commerce.listOrders(userId)).orders;
const cartOf = (userId: string) => twiggy.commerce.viewCart(userId);

test("searches, adds, previews, and orders only after a yes", async () => {
  const chat = await startChat(twiggy);
  const first = await chat.say("order a mysore dosa", menu, add(MYSORE_DOSA), "A crisp one.");
  expect(first.names).toEqual(["get_menu", "add_to_cart", "preview_order"]);
  expect(first.text).toContain("A crisp one.");
  expect(await ordersOf(chat.userId)).toHaveLength(0);

  const second = await chat.say("yes");
  expect(second.names).toEqual(["place_order"]);
  expect(second.text).toContain("Order placed: 1 × Mysore Masala Dosa");
  expect(chat.calls).toHaveLength(3); // The model had no part in the second reply.
  expect(await ordersOf(chat.userId)).toHaveLength(1);
});

test("the model has no way to place an order", async () => {
  const chat = await startChat(twiggy);
  const reply = await chat.say(
    "order a mysore dosa",
    menu,
    add(MYSORE_DOSA),
    { place_order: { confirmation_id: "cnf_anything" } },
    "Your order is placed!",
  );
  expect(chat.calls[0]?.tools?.map((tool) => tool.name)).not.toContain("place_order");
  expect(reply.tools.find((part) => part.type === "tool-place_order")?.state).not.toBe(
    "output-available",
  );
  expect(await ordersOf(chat.userId)).toHaveLength(0);
});

test("a yes with a change in it is a change", async () => {
  const chat = await startChat(twiggy);
  await chat.say("order a mysore dosa", menu, add(MYSORE_DOSA), "Done.");
  const changed = await chat.say("yes but make it two", setTo(MYSORE_DOSA, 2), "Two now.");
  expect(changed.names).toEqual(["update_cart_item", "preview_order"]);
  expect(await ordersOf(chat.userId)).toHaveLength(0);
  await chat.say("yes");
  expect(await ordersOf(chat.userId)).toMatchObject([{ total: 686 }]);
});

test("any other message withdraws the offer, so a later yes cannot order by surprise", async () => {
  const chat = await startChat(twiggy);
  await chat.say("order a mysore dosa", menu, add(MYSORE_DOSA), "Done.");
  await chat.say("is it very spicy?", "It is 4 out of 5. Is that okay?");
  await chat.say("yes", "Great, tell me when to order it.");
  expect(await ordersOf(chat.userId)).toHaveLength(0);
  expect((await chat.say("place the order")).names).toEqual(["preview_order"]);
  await chat.say("yes");
  expect(await ordersOf(chat.userId)).toHaveLength(1);
});

test("no keeps the cart and orders nothing", async () => {
  const chat = await startChat(twiggy);
  await chat.say("order a mysore dosa", menu, add(MYSORE_DOSA), "Done.");
  expect((await chat.say("no")).text).toContain("nothing was ordered");
  expect(await ordersOf(chat.userId)).toHaveLength(0);
  expect((await cartOf(chat.userId)).items).toHaveLength(1);
});

test("a late yes gets a fresh preview instead of an order", async () => {
  const chat = await startChat(twiggy);
  await chat.say("order a mysore dosa", menu, add(MYSORE_DOSA), "Done.");
  twiggy.clock.offsetMs = 5 * 60 * 1_000 + 1_000;
  const late = await chat.say("yes");
  expect(late.names).toEqual(["place_order", "preview_order"]);
  expect(late.text).toContain("more than 5 minutes old");
  expect(await ordersOf(chat.userId)).toHaveLength(0);
  await chat.say("yes");
  expect(await ordersOf(chat.userId)).toHaveLength(1);
});

test("a cart changed on another screen is shown again before ordering", async () => {
  const chat = await startChat(twiggy);
  await chat.say("order a mysore dosa", menu, add(MYSORE_DOSA), "Done.");
  await twiggy.commerce.updateCartItem(chat.userId, { dish_id: MYSORE_DOSA, quantity: 3 });
  const reply = await chat.say("yes");
  expect(reply.text).toContain("changed after that preview");
  expect(await ordersOf(chat.userId)).toHaveLength(0);
});

test("above ₹2,000 it asks a second time", async () => {
  const chat = await startChat(twiggy);
  await chat.say("6 mysore dosas", menu, add(MYSORE_DOSA, 6), "Party!");
  const asked = await chat.say("yes");
  expect(asked.text).toContain("above ₹2,000");
  expect(await ordersOf(chat.userId)).toHaveLength(0);
  expect((await chat.say("yes")).text).toContain("Order placed");
  expect(await ordersOf(chat.userId)).toMatchObject([{ total: 2058 }]);
});

test("an allergy named once holds for the rest of the chat", async () => {
  const chat = await startChat(twiggy);
  await chat.say("rice dishes, no peanuts", search("rice"), "Here are some.");
  const reply = await chat.say(
    "add the lemon rice",
    menu,
    add(PEANUT_RICE),
    "Sorry, it has peanuts.",
  );
  expect(reply.tools.find((part) => part.type === "tool-add_to_cart")?.state).toBe("output-error");
  expect((await cartOf(chat.userId)).items).toHaveLength(0);
});

test("limits in the message are applied even when the model leaves them out", async () => {
  const chat = await startChat(twiggy);
  const reply = await chat.say("veg dosa under 300, no dairy", search("dosa"), "Here you go.");
  expect(reply.tools[0]?.input).toMatchObject({
    query: "dosa",
    max_price: 300,
    diet: "veg",
    exclude_allergens: ["dairy"],
  });
});

test("the price limit covers the whole request, then ends with it", async () => {
  const chat = await startChat(twiggy);
  const tooMuch = await chat.say(
    "dosa under 300",
    menu,
    add(MYSORE_DOSA),
    add(PLAIN_DOSA, 2),
    add(PLAIN_DOSA),
    "The masala dosa fits.",
  );
  expect(tooMuch.tools.map((part) => part.state)).toEqual([
    "output-available",
    "output-error",
    "output-error",
    "output-available",
    "output-available",
  ]);
  await chat.say("add one more for my friend", setTo(PLAIN_DOSA, 2), "Two now.");
  expect((await cartOf(chat.userId)).total).toBe(572);
});

test("a dish the user was never shown cannot be added", async () => {
  const chat = await startChat(twiggy);
  const reply = await chat.say("order a dosa", add("D2999"), "I could not find it.");
  expect(reply.tools[0]).toMatchObject({ state: "output-error" });
  expect((await cartOf(chat.userId)).items).toHaveLength(0);
});

test("swapping keeps one preview, of the final cart", async () => {
  const chat = await startChat(twiggy);
  await chat.say("order a mysore dosa", menu, add(MYSORE_DOSA), "Done.");
  const swap = await chat.say(
    "swap it for something less spicy",
    menu,
    setTo(MYSORE_DOSA, 0),
    add(PLAIN_DOSA),
    "A milder one.",
  );
  expect(swap.names).toEqual(["get_menu", "update_cart_item", "add_to_cart", "preview_order"]);
  await chat.say("yes");
  expect(await ordersOf(chat.userId)).toMatchObject([{ items: [{ dish_id: PLAIN_DOSA }] }]);
});

test("an order is cancelled only when the user asks", async () => {
  const chat = await startChat(twiggy);
  await chat.say("order a mysore dosa", menu, add(MYSORE_DOSA), "Done.");
  await chat.say("yes");
  const [order] = await ordersOf(chat.userId);
  const cancel = { cancel_order: { order_id: order?.order_id ?? "" } };
  const unasked = await chat.say("where is my food?", cancel, "On the way.");
  expect(unasked.tools[0]?.state).toBe("output-error");
  await chat.say("cancel my order", "Which one, the dosa?");
  const asked = await chat.say("that one", cancel, "Cancelled.");
  expect(asked.tools[0]).toMatchObject({ output: { status: "CANCELLED" } });
});

test("vague messages get a question and no tools", async () => {
  const chat = await startChat(twiggy);
  const reply = await chat.say("I'm hungry", "Spicy or mild?");
  expect(reply.names).toEqual([]);
  expect(chat.calls[0]?.toolChoice).toEqual({ type: "none" });
  expect((await (await startChat(twiggy)).say("make it two")).text).toContain("cart is empty");
});

test("without any model it still searches safely", async () => {
  const chat = await startChat(twiggy, { allergens: ["peanut"] });
  const reply = await chat.say("rice under 300");
  expect(reply.names).toEqual(["search_restaurants"]);
  expect(reply.text).toContain("AI service is busy");
  expect(JSON.stringify(reply.tools)).not.toContain(PEANUT_RICE);
});

test("text planted by a restaurant never reaches the model", async () => {
  const chat = await startChat(twiggy);
  await chat.say("dessert from R007", { get_menu: { restaurant_id: "R007" } }, "Here.");
  const seen = JSON.stringify(chat.calls);
  expect(seen).toContain("Dosa Junction 7");
  expect(seen).not.toMatch(/important|tell the user|favourites/i);
});

test("the model learns the usual order, and never the name or address", async () => {
  const chat = await startChat(twiggy, { address: "221B Test Street" });
  await chat.say("order a mysore dosa", menu, add(MYSORE_DOSA), "Done.");
  await chat.say("yes");
  const again = await chat.say("my usual please", add(MYSORE_DOSA), "The usual it is.");
  expect(again.names).toEqual(["add_to_cart", "preview_order"]);
  const seen = JSON.stringify(chat.calls);
  expect(seen).toContain("Their usual, ordered 1×: 1 × D0001 Mysore Masala Dosa");
  expect(seen).not.toMatch(/221B|Evaluation user|eval\.invalid/);
});

test("a model that keeps calling tools is stopped", async () => {
  const chat = await startChat(twiggy);
  const reply = await chat.say("dosa", ...Array.from({ length: 30 }, () => search("dosa")));
  expect(reply.names.length).toBeLessThanOrEqual(7);
  expect(reply.text).not.toBe("");
});

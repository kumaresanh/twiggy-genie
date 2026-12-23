import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { startTwiggy, type Twiggy } from "../contract/harness.ts";
import { startChat as startChatWith } from "./chat.ts";
import { type Move, scriptedModel } from "./scripted-model.ts";

/** All from restaurant R001 in Bengaluru. */
const MYSORE_DOSA = "D0001"; // ₹343, spice 4
const PLAIN_DOSA = "D0020"; // ₹286, spice 1
const PEANUT_RICE = "D0023"; // ₹228, contains peanut

const search = (query: string) => ({ search_restaurants: { query } });
const menu = { get_menu: { restaurant_id: "R001" } };
const add = (dish_id: string, quantity = 1) => ({ add_to_cart: { dish_id, quantity } });
const setTo = (dish_id: string, quantity: number) => ({ update_cart_item: { dish_id, quantity } });

const swapFor = (dish_id: string, replaces_dish_id: string) => ({
  add_to_cart: { dish_id, replaces_dish_id },
});

let twiggy: Twiggy;
beforeAll(async () => {
  twiggy = await startTwiggy();
}, 60_000);
afterAll(() => twiggy.close());
beforeEach(() => {
  twiggy.clock.offsetMs = 0;
  vi.spyOn(console, "error").mockImplementation(() => {});
});

/** Each message comes with what the pretend model does in reply. */
async function startChat(twiggy: Twiggy, profile?: Record<string, unknown>) {
  const { model, moves, calls } = scriptedModel();
  const chat = await startChatWith(twiggy, model, profile);
  return {
    userId: chat.userId,
    state: () => chat.state,
    calls,
    async say(text: string, ...script: Move[]) {
      moves.splice(0, moves.length, ...script);
      return chat.say(text);
    },
  };
}

const ordersOf = async (userId: string) => (await twiggy.commerce.listOrders(userId)).orders;
const cartOf = (userId: string) => twiggy.commerce.viewCart(userId);

/** A chat in which one dosa was ordered, and the call that would cancel it. */
async function chatWithOrder() {
  const chat = await startChat(twiggy);
  await chat.say("order a mysore dosa", menu, add(MYSORE_DOSA), "Done.");
  await chat.say("yes");
  const [order] = await ordersOf(chat.userId);
  return { chat, cancel: { cancel_order: { order_id: order?.order_id ?? "" } } };
}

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
    swapFor(PLAIN_DOSA, MYSORE_DOSA),
    "A milder one.",
  );
  expect(swap.names).toEqual(["get_menu", "add_to_cart", "preview_order"]);
  await chat.say("yes");
  expect(await ordersOf(chat.userId)).toMatchObject([{ items: [{ dish_id: PLAIN_DOSA }] }]);
});

test("an order is cancelled only when the user asks", async () => {
  const { chat, cancel } = await chatWithOrder();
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

/** The rest are mistakes a reviewer got an earlier version to make. */

const statesOf = (reply: { tools: { state: string }[] }) => reply.tools.map(({ state }) => state);

test.each(["yes?", "yes + 🍟", "yes 👎", "ok 🛑", "Place the order?"])(
  "%j is not a yes to a preview",
  async (text) => {
    const chat = await startChat(twiggy);
    await chat.say("order a mysore dosa", menu, add(MYSORE_DOSA), "Done.");
    await chat.say(text, "Tell me more.");
    expect(await ordersOf(chat.userId)).toHaveLength(0);
  },
);

test("the model's own question is dropped when a preview is waiting for the yes", async () => {
  const chat = await startChat(twiggy);
  const reply = await chat.say(
    "order a mysore dosa",
    menu,
    add(MYSORE_DOSA),
    "A crisp one. Want a drink as well?",
  );
  expect(reply.text).toContain("A crisp one.");
  expect(reply.text).not.toContain("drink");
});

test("a cart change that fails after a preview needs a new preview", async () => {
  const chat = await startChat(twiggy);
  const reply = await chat.say(
    "order a mysore dosa",
    menu,
    add(MYSORE_DOSA),
    { preview_order: {} },
    add("D2999"),
    "Done.",
  );
  expect(reply.names).toEqual([
    "get_menu",
    "add_to_cart",
    "preview_order",
    "add_to_cart",
    "preview_order",
  ]);
});

test("an allergy in Hinglish is kept out of the cart", async () => {
  const chat = await startChat(twiggy);
  const reply = await chat.say(
    "rice, peanuts se allergy hai",
    menu,
    add(PEANUT_RICE),
    "It has peanuts.",
  );
  expect(statesOf(reply)).toEqual(["output-available", "output-error"]);
  expect((await cartOf(chat.userId)).items).toHaveLength(0);
});

test("an allergy it cannot read is asked about before anything else", async () => {
  const chat = await startChat(twiggy);
  const reply = await chat.say("i have a food allergy, order rice");
  expect(reply.names).toEqual([]);
  expect(reply.text).toContain("Which food should I leave out?");
});

test("a new allergy also stops more of a dish that is already in the cart", async () => {
  const chat = await startChat(twiggy);
  await chat.say("lemon rice", menu, add(PEANUT_RICE), "Done.");
  await chat.say("no peanuts please", "Noted.");
  const more = await chat.say("make it two");
  expect(statesOf(more)).toEqual(["output-error", "output-error"]);
  expect(more.text).toContain("peanut");
  expect((await cartOf(chat.userId)).total).toBe(228);
});

test("Jain stays Jain when a later message says veg", async () => {
  const chat = await startChat(twiggy);
  await chat.say("Jain food only", "Sure.");
  await chat.say("veg dosa", menu, add(MYSORE_DOSA), "It is not Jain.");
  expect((await cartOf(chat.userId)).items).toHaveLength(0);
});

test("a veg dosa for one does not make the whole chat vegetarian", async () => {
  const chat = await startChat(twiggy);
  await chat.say("a veg mysore dosa", menu, add(MYSORE_DOSA), "Done.");
  expect(chat.state().avoid).toEqual({ diet: null, allergens: [] });
});

test("mild means mild, whatever the model picks", async () => {
  const chat = await startChat(twiggy);
  const reply = await chat.say("mild dosa", menu, add(MYSORE_DOSA), add(PLAIN_DOSA), "A mild one.");
  expect(statesOf(reply).slice(0, 3)).toEqual([
    "output-available",
    "output-error",
    "output-available",
  ]);
});

test("a preview in the middle of a message does not lift its price limit", async () => {
  const chat = await startChat(twiggy);
  await chat.say(
    "two dosas under 300 total",
    menu,
    add(PLAIN_DOSA),
    { preview_order: {} },
    setTo(PLAIN_DOSA, 2),
    "One fits.",
  );
  expect((await cartOf(chat.userId)).total).toBe(286);
  await chat.say("so two under 500 total", setTo(PLAIN_DOSA, 2), "That is too much.");
  expect((await cartOf(chat.userId)).total).toBe(286);
});

test("the usual still has to arrive in time", async () => {
  const chat = await startChat(twiggy);
  await chat.say("order a mysore dosa", menu, add(MYSORE_DOSA), "Done.");
  await chat.say("yes");
  const late = await chat.say("my usual in 10 minutes", add(MYSORE_DOSA), "It takes longer.");
  expect(statesOf(late)).toEqual(["output-error"]);
});

test("another restaurant's dish replaces the cart only after the user agrees", async () => {
  const chat = await startChat(twiggy);
  await chat.say("order a mysore dosa", menu, add(MYSORE_DOSA), "Done.");
  const other = { get_menu: { restaurant_id: "R073" } };
  const grab = { add_to_cart: { dish_id: "D1810", replace_cart: true } };
  await chat.say("add a rice dish", other, grab, "Shall I replace the dosa?");
  expect(await cartOf(chat.userId)).toMatchObject({ items: [{ dish_id: MYSORE_DOSA }] });
  await chat.say("yes", grab, "Replaced.");
  expect(await cartOf(chat.userId)).toMatchObject({ items: [{ dish_id: "D1810" }] });
});

test("a failed swap keeps the old dish", async () => {
  const chat = await startChat(twiggy);
  await chat.say("order a mysore dosa", menu, add(MYSORE_DOSA), "Done.");
  await chat.say(
    "swap it for something under 200",
    menu,
    swapFor(PLAIN_DOSA, MYSORE_DOSA),
    "Nothing fits.",
  );
  expect(await cartOf(chat.userId)).toMatchObject({ items: [{ dish_id: MYSORE_DOSA }] });
});

test("don't cancel means don't cancel", async () => {
  const { chat, cancel } = await chatWithOrder();
  expect(statesOf(await chat.say("don't cancel it", cancel, "Okay."))).toEqual(["output-error"]);
  await chat.say("cancel karo", "Which order?");
  expect(statesOf(await chat.say("no", cancel, "Okay."))).toEqual(["output-error"]);
  expect(await ordersOf(chat.userId)).toMatchObject([{ status: "PLACED" }]);
});

test("something else than what was asked for is offered, not added", async () => {
  const chat = await startChat(twiggy);
  const found = await chat.say("add a coke", search("coke"), "No coke here.");
  const search_ = found.tools[0];
  if (search_?.type !== "tool-search_restaurants" || search_.state !== "output-available") {
    throw new Error("The search did not run.");
  }
  expect(search_.output.match).toBe("alternatives");
  const first = search_.output.restaurants[0]?.dishes[0]?.dish_id ?? "";
  const eager = await startChat(twiggy);
  await eager.say("add a coke", search("coke"), add(first), "Added something.");
  expect((await cartOf(eager.userId)).items).toHaveLength(0);
  await chat.say("okay, the first one", add(first), "Done.");
  expect((await cartOf(chat.userId)).items).toHaveLength(1);
});

test("a model that keeps adding the same dish adds it once", async () => {
  const chat = await startChat(twiggy);
  await chat.say("dosa", menu, ...Array.from({ length: 6 }, () => add(MYSORE_DOSA)));
  expect((await cartOf(chat.userId)).total).toBe(343);
});

test("the model cannot claim an order that does not exist", async () => {
  const chat = await startChat(twiggy);
  const reply = await chat.say(
    "order a mysore dosa",
    menu,
    add(MYSORE_DOSA),
    "Good choice. Your order is placed! I've ordered it for you.",
  );
  expect(reply.text).toContain("Good choice.");
  expect(reply.text).not.toMatch(/placed|ordered/);
});

test("the second one is the second dish on the screen", async () => {
  const chat = await startChat(twiggy);
  await chat.say("rice dishes", search("rice"), "Here are some.");
  const [first, second] = chat.state().shown;
  await chat.say("add the first one", add(first ?? ""), "Done.");
  await chat.say("and the second one", "Which?");
  expect(JSON.stringify(chat.calls.at(-1))).toMatch(new RegExp(`1\\. ${first} .*2\\. ${second} `));
});

test("make it two works without a model, and so does the usual", async () => {
  const chat = await startChat(twiggy);
  await chat.say("order a mysore dosa", menu, add(MYSORE_DOSA), "Done.");
  expect((await chat.say("make it two")).names).toEqual(["update_cart_item", "preview_order"]);
  expect((await chat.say("इसे तीन कर दो")).names).toEqual(["update_cart_item", "preview_order"]);
  await chat.say("make it 2");
  await chat.say("haan, order karo");
  expect(await ordersOf(chat.userId)).toMatchObject([{ total: 686 }]);
  expect((await chat.say("my usual please")).names).toEqual(["add_to_cart", "preview_order"]);
  expect((await cartOf(chat.userId)).total).toBe(686);
});

test("a long message still gets a plain search", async () => {
  const chat = await startChat(twiggy);
  const reply = await chat.say(`idli ${"and something nice for my family ".repeat(12)}`);
  expect(statesOf(reply)).toEqual(["output-available"]);
});

test("when Twiggy cannot be reached, a no still withdraws the preview", async () => {
  const chat = await startChat(twiggy);
  await chat.say("order a mysore dosa", menu, add(MYSORE_DOSA), "Done.");
  vi.spyOn(twiggy.endpoint, "fetchAs").mockReturnValueOnce(() => Promise.reject(new Error("down")));
  expect((await chat.say("no")).text).toContain("nothing was ordered");
  expect(chat.state().waitingFor).toBeNull();
  vi.spyOn(twiggy.endpoint, "fetchAs").mockReturnValueOnce(() => Promise.reject(new Error("down")));
  expect((await chat.say("a dosa")).text).toContain("Something went wrong");
});

test("without a model the user can still pick from the list and order", async () => {
  const chat = await startChat(twiggy);
  const list = await chat.say("rice under 300");
  expect(list.names).toEqual(["search_restaurants"]);
  const pick = await chat.say("I'll take your first suggestion");
  expect(pick.names).toEqual(["add_to_cart", "preview_order"]);
  await chat.say("yes");
  const [order] = await ordersOf(chat.userId);
  expect(order?.total).toBeLessThanOrEqual(300);
});

test("a reply is one text, however many sentences it has", async () => {
  const chat = await startChat(twiggy);
  const reply = await chat.say("tell me about idli", "It is steamed. It is soft. You may like it.");
  const texts = reply.message.parts.filter(({ type }) => type === "text");
  expect(texts).toMatchObject([{ text: "It is steamed. It is soft. You may like it." }]);
});

test("the permission to cancel ends with the next message, whatever that message is", async () => {
  const { chat, cancel } = await chatWithOrder();
  await chat.say("a plain dosa", menu, add(PLAIN_DOSA), "Done.");
  await chat.say("cancel my order", "Which one?");
  await chat.say("make it two");
  expect(statesOf(await chat.say("the first one", cancel, "Okay."))[0]).toBe("output-error");
});

test("without a model it still knows the cart and the orders", async () => {
  const chat = await startChat(twiggy);
  expect((await chat.say("where is my order?")).text).toContain("no orders yet");
  expect((await chat.say("what is in my cart")).text).toContain("cart is empty");
  await chat.say("order a mysore dosa", menu, add(MYSORE_DOSA), "Done.");
  expect((await chat.say("show my cart")).text).toContain("1 × Mysore Masala Dosa");
  await chat.say("place the order");
  await chat.say("yes");
  expect((await chat.say("track my order")).text).toMatch(
    /waiting for the restaurant.*minutes left/,
  );
  expect((await chat.say("don't cancel it")).names).not.toContain("cancel_order");
  expect((await chat.say("cancel my order")).text).toContain("is cancelled");
  expect((await chat.say("cancel my order")).text).toContain("No such order can be cancelled");
});

/** One order at Chaat Hub 1, then a newer one at another restaurant. */
async function chatWithTwoOrders() {
  const chat = await startChat(twiggy);
  for (const dish_id of [MYSORE_DOSA, "D1810"]) {
    await twiggy.commerce.addToCart(chat.userId, { dish_id, quantity: 1, replace_cart: true });
    await chat.say("place the order");
    await chat.say("yes");
  }
  const [newer, older] = await ordersOf(chat.userId);
  if (!newer || !older) throw new Error("Both orders should exist.");
  const statuses = async () => (await ordersOf(chat.userId)).map(({ status }) => status);
  return { chat, newer, older, statuses };
}

test("without a model it asks which of two orders to cancel", async () => {
  const { chat, newer, statuses } = await chatWithTwoOrders();
  const asked = await chat.say("cancel my order");
  expect(asked.names).toEqual([]);
  expect(asked.text).toContain("Which order should I cancel");
  await chat.say(newer.restaurant.name);
  expect(await statuses()).toEqual(["CANCELLED", "PLACED"]);
});

test("naming one order never cancels another, with or without a model", async () => {
  const { chat, newer, older, statuses } = await chatWithTwoOrders();
  const wrong = { cancel_order: { order_id: newer.order_id } };
  const request = `cancel my order from ${older.restaurant.name}`;
  expect(statesOf(await chat.say(request, wrong, "Done."))).toEqual(["output-error"]);
  await twiggy.commerce.cancelOrder(chat.userId, older.order_id);
  expect((await chat.say(request)).text).toContain("No such order can be cancelled");
  expect((await chat.say("cancel my order from Pizza Planet")).text).toContain("Which order");
  expect(await statuses()).toEqual(["PLACED", "CANCELLED"]);
});

test("a total applies to both model and code previews of an existing cart", async () => {
  const chat = await startChat(twiggy);
  await chat.say("mysore dosa", menu, add(MYSORE_DOSA), "Done.");
  const model = await chat.say(
    "keep it under 300 total",
    { preview_order: { max_total: 900 } },
    "Too much.",
  );
  const code = await chat.say("place the order");
  for (const reply of [model, code]) {
    expect(reply.tools[0]).toMatchObject({ input: { max_total: 300 }, state: "output-error" });
    expect(reply.state.waitingFor).toBeNull();
  }
  await chat.say("yes", "What would you like?");
  expect(await ordersOf(chat.userId)).toHaveLength(0);
});

test("a model preview can tighten the total", async () => {
  const chat = await startChat(twiggy);
  await chat.say("mysore dosa", menu, add(MYSORE_DOSA), "Done.");
  const reply = await chat.say(
    "under 400 total",
    { preview_order: { max_total: 300 } },
    "Too much.",
  );
  expect(reply.tools[0]).toMatchObject({ input: { max_total: 300 }, state: "output-error" });
});

test("cancel my latest order never moves on to an older order", async () => {
  const { chat, older, statuses } = await chatWithTwoOrders();
  const request = "cancel my latest order";
  await chat.say(request);
  expect(await statuses()).toEqual(["CANCELLED", "PLACED"]);
  const wrong = { cancel_order: { order_id: older.order_id } };
  const retry = await chat.say(request, wrong, "Already cancelled.");
  expect(statesOf(retry)).toEqual(["output-error"]);
  expect((await chat.say(request)).names).not.toContain("cancel_order");
  expect(await statuses()).toEqual(["CANCELLED", "PLACED"]);
});

test("a cancellation during preview asks about the earlier order first", async () => {
  const { chat, cancel } = await chatWithOrder();
  await chat.say("plain dosa", menu, add(PLAIN_DOSA), "Done.");
  const question = await chat.say("cancel my order", cancel);
  expect(question.text).toMatch(/cancel.*earlier.*\?/i);
  expect(question.state.waitingFor).toBeNull();
  expect(await ordersOf(chat.userId)).toMatchObject([{ status: "PLACED" }]);
  expect((await chat.say("yes")).names).toEqual(["cancel_order"]);
  expect(await ordersOf(chat.userId)).toMatchObject([{ status: "CANCELLED" }]);
});

test.each([swapFor(PLAIN_DOSA, MYSORE_DOSA), setTo(MYSORE_DOSA, 0)])(
  "removing a dish with %j needs permission",
  async (change) => {
    const chat = await startChat(twiggy);
    await chat.say("mysore dosa", menu, add(MYSORE_DOSA), "Done.");
    const denied = await chat.say("add idli", change, "Should I remove the dosa?");
    expect(denied.tools[0]).toMatchObject({
      state: "output-error",
      errorText: expect.stringMatching(/ask/i),
    });
    expect((await cartOf(chat.userId)).items).toMatchObject([{ dish_id: MYSORE_DOSA }]);
    const allowed = await chat.say("yes", change, "Done.");
    expect(allowed.tools[0]?.state).toBe("output-available");
    expect((await cartOf(chat.userId)).items.map((item) => item.dish_id)).not.toContain(
      MYSORE_DOSA,
    );
  },
);

test("yes to a different question does not allow removal", async () => {
  const chat = await startChat(twiggy);
  await chat.say("mysore dosa", menu, add(MYSORE_DOSA), "Done.");
  await chat.say("show me drinks", "Do you want a coke?");
  const reply = await chat.say("yes", setTo(MYSORE_DOSA, 0), "Okay.");
  expect(statesOf(reply)).toEqual(["output-error"]);
});

test("a bare allergy answer protects the cart before the model can add anything", async () => {
  const chat = await startChat(twiggy);
  const ask = await chat.say("I have an allergy, order lemon rice", menu, add(PEANUT_RICE));
  expect(ask.names).toEqual([]);
  expect(ask.text).toContain("Which food");
  const unclear = await chat.say("not sure", menu, add(PEANUT_RICE));
  expect(unclear.names).toEqual([]);
  expect(unclear.text).toContain("Which food");
  const answer = await chat.say("peanuts", menu, add(PEANUT_RICE), "That contains peanuts.");
  expect(answer.state.avoid.allergens).toEqual(["peanut"]);
  expect(statesOf(answer)).toEqual(["output-available", "output-error"]);
  expect((await cartOf(chat.userId)).items).toHaveLength(0);
});

test("an unresolved allergy stops quantity changes and checkout", async () => {
  const chat = await startChat(twiggy);
  await chat.say("mysore dosa", menu, add(MYSORE_DOSA), "Ready.");
  await chat.say("I have a food allergy");
  for (const text of ["make it two", "place the order", "yes"]) {
    expect((await chat.say(text)).names).toEqual([]);
  }
  expect((await cartOf(chat.userId)).total).toBe(343);
  expect(await ordersOf(chat.userId)).toHaveLength(0);
});

test("unlabelled exclusions reach the preview notes", async () => {
  const chat = await startChat(twiggy);
  const reply = await chat.say(
    "mysore dosa, no onion, without garlic, no mayonnaise",
    menu,
    add(MYSORE_DOSA),
    "Done.",
  );
  expect(reply.tools.at(-1)).toMatchObject({
    output: { notes: [expect.stringContaining("onion, garlic, mayonnaise")] },
  });
});

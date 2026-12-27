import { CHECK_AGAIN } from "@twiggy/agent/messages";
import { GUIDE, type Weather } from "@twiggy/core";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { startTwiggy, type Twiggy } from "../contract/harness.ts";
import { startChat as startChatWith } from "./chat.ts";
import { scriptedModel } from "./scripted-model.ts";

/** What code answers before any model. The model of these chats fails, so nothing comes from it. */

let twiggy: Twiggy;
beforeAll(async () => {
  twiggy = await startTwiggy();
}, 60_000);
afterAll(() => twiggy.close());

const VEG = { diet: "veg", allergens: ["peanut"], city: "Bengaluru" };
async function startChat(profile: Record<string, unknown> = VEG, weather: Weather | null = null) {
  const { model, moves, calls } = scriptedModel();
  const chat = await startChatWith(twiggy, model, profile, { weather });
  const cart = async () => {
    const { items } = await twiggy.commerce.viewCart(chat.userId);
    return items.map(({ name, quantity }) => `${quantity} ${name.replace(/ \(.*/, "")}`);
  };
  return { ...chat, moves, calls, cart };
}

describe("the sentences of the brief, word for word", () => {
  test("a spicy dinner, then make it two, then yes", async () => {
    const chat = await startChat();
    const first = await chat.say(
      "order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian",
    );
    expect(first.names).toEqual(["search_restaurants", "add_to_cart", "preview_order"]);
    const [dish] = await chat.cart();
    await chat.say("make it two");
    expect(await chat.cart()).toEqual([dish?.replace("1", "2")]);
    expect((await chat.say("yes")).text).toContain("Order placed: 2 ×");
    expect(chat.calls).toHaveLength(0);
  });

  test("swap the paneer for something less spicy", async () => {
    const chat = await startChat();
    await chat.say("order a kadai paneer");
    expect(await chat.cart()).toEqual(["1 Kadai Paneer"]);
    const swapped = await chat.say("swap the paneer for something less spicy");
    expect(swapped.text).toMatch(/Removed Kadai Paneer.*spice [0-2] of 5/s);
    const cart = await chat.cart();
    expect(cart).toHaveLength(1);
    expect(cart).not.toEqual(["1 Kadai Paneer"]);
    expect((await chat.say("yes")).text).toContain("Order placed: 1 ×");
  });
});

test("order me something nice gets one question, and then the dish joins the cart", async () => {
  const chat = await startChat();
  const asked = await chat.say("order me something nice");
  expect(asked.text.match(/\?/g)).toHaveLength(1);
  expect(await chat.cart()).toEqual([]);
  await chat.say("south indian");
  await chat.say("add an idli sambar too");
  expect(await chat.cart()).toHaveLength(2);
  expect((await chat.say("what is my total?")).text).toMatch(/for ₹\d+/);
});

test("with two dishes it asks which one is meant", async () => {
  const chat = await startChat();
  await chat.say("2 masala dosa and one idli sambar");
  expect((await chat.cart()).toSorted()).toEqual(["1 Idli Sambar", "2 Masala Dosa"]);
  expect((await chat.say("make it three")).text).toMatch(/Which one do you mean: .* or .*\?/);
  await chat.say("the idli");
  expect((await chat.cart()).toSorted()).toEqual(["2 Masala Dosa", "3 Idli Sambar"]);
  await chat.say("remove the dosa");
  expect(await chat.cart()).toEqual(["3 Idli Sambar"]);
  expect((await chat.say("remove it")).text).toContain("Your cart is empty");
});

test("taking back a price limit removes no dish", async () => {
  const chat = await startChat();
  await chat.say("masala dosa under 400");
  await chat.say("remove the budget");
  for (const words of ["remove the delivery fee", "cancel the packing charge", "skip the tax"])
    expect((await chat.say(words)).text).toContain(GUIDE.fees);
  expect(await chat.cart()).toEqual(["1 Masala Dosa"]);
});

test("cheaper means cheaper than the dish in the cart", async () => {
  const chat = await startChat({ diet: "veg", city: "Mumbai" });
  await chat.say("order pav bhaji");
  const before = (await twiggy.commerce.viewCart(chat.userId)).total;
  expect((await chat.say("something cheaper, under 200")).text).toContain("Shall I replace");
  await chat.say("yes");
  expect((await twiggy.commerce.viewCart(chat.userId)).total).toBeLessThan(before);
});

test("a new safety limit stops a larger order of the same dish", async () => {
  const chat = await startChat({ diet: "veg", city: "Mumbai" });
  await chat.say("order pav bhaji");
  expect((await chat.say("make it two, no dairy")).text).toContain("contains dairy");
  expect(await chat.cart()).toEqual(["1 Pav Bhaji"]);
  expect((await chat.say("yes")).text).not.toContain("Order placed");
});

const rain = { temperature: 26, isRaining: true };
test("the weather gives an idea, and only a yes adds it", async () => {
  const chat = await startChat({ diet: "veg", city: "Mumbai" }, rain);
  const idea = await chat.say("what should I eat now?");
  expect(idea.text).toMatch(/rainy|breakfast|morning/);
  expect(await chat.cart()).toEqual([]);
  await chat.say("make it two");
  expect(await chat.cart()).toHaveLength(1);
  expect((await chat.cart())[0]).toMatch(/^2 /);
});

test("an idea never breaks a limit of the user", async () => {
  const chat = await startChat({ diet: "jain", city: "Mumbai", allergens: ["dairy"] }, rain);
  const { tools } = await chat.say("surprise me with something under 400");
  expect(tools.at(-1)).toMatchObject({ type: "tool-preview_order", state: "output-available" });
  const [added] = tools.filter(({ type }) => type === "tool-add_to_cart");
  expect(added).toMatchObject({ input: { max_total: 400 }, state: "output-available" });
});

test("something else is another idea, and nothing is added without a yes", async () => {
  const chat = await startChat();
  const first = await chat.say("I am sick, what should I eat?");
  expect(first.text).toMatch(/sorry to hear.*My idea.*Shall I add it\?/s);
  const second = await chat.say("no, something else");
  expect(second.text).toContain("My idea");
  const dishIn = (text: string) => /My idea for .*?: (.+?) from/.exec(text)?.[1];
  expect(dishIn(second.text)).toBeDefined();
  expect(dishIn(second.text)).not.toBe(dishIn(first.text));
  expect(await chat.cart()).toEqual([]);
});

test("a price for a group is the price of all plates together", async () => {
  const chat = await startChat();
  const { text } = await chat.say("plan a dinner for 4 people under 1500");
  expect((await chat.cart())[0]).toMatch(/^4 /);
  expect(Number(/for ₹([\d,]+)\?/.exec(text)?.[1]?.replace(",", ""))).toBeLessThanOrEqual(1500);
});

test("place the order is no yes to replacing the dishes in the cart", async () => {
  const chat = await startChat({ diet: "veg", city: "Mumbai" });
  await chat.say("order pav bhaji");
  expect((await chat.say("something cheaper, under 200")).text).toContain("Shall I replace");
  expect((await chat.say("place the order")).text).toContain("Shall I order 1 × Pav Bhaji");
  expect((await chat.say("yes")).text).toContain("Order placed");
  expect((await chat.say("what is in my order?")).text).toMatch(/latest order: 1 × Pav Bhaji/);
  expect((await chat.say("remove the dessert")).text).toContain("Your cart is empty");
});

test.each([
  ["my kid hates spice, he loves noodles", /Noodles/],
  ["too heavy, give me something else", /Idli|Upma|Khichdi|Salad|Sprouts/],
  ["bhai budget tight hai, 100 rupay mein kuch", /./],
])("%j needs no model", async (text, dish) => {
  const chat = await startChat();
  const { tools } = await chat.say(text);
  expect(tools.at(-1)).toMatchObject({ type: "tool-preview_order", state: "output-available" });
  expect((await chat.cart())[0]).toMatch(dish);
});

test("a question about Twiggy gets its answer, and the open question comes back", async () => {
  const chat = await startChat();
  await chat.say("order a masala dosa");
  const reply = await chat.say("is there a delivery fee?");
  expect(reply.text).toContain(GUIDE.fees);
  expect(reply.names).toEqual(["preview_order"]);
  expect((await chat.say("why do you ask twice?")).text).toContain(GUIDE.second_yes);
  const later = await chat.say("order an idli sambar for tomorrow");
  expect(later.text).toContain(GUIDE.hours);
  expect(await chat.cart()).toEqual(["1 Masala Dosa"]);
  expect(chat.calls).toHaveLength(0);
});

test("the button of an old check shows the order again and never orders by itself", async () => {
  const chat = await startChat();
  await chat.say("order a masala dosa");
  try {
    for (const minutes of [0, 6]) {
      twiggy.clock.offsetMs = minutes * 60_000;
      expect((await chat.say(CHECK_AGAIN)).names).toEqual(["preview_order"]);
    }
    const { orders } = await twiggy.commerce.listOrders(chat.userId);
    expect(orders).toEqual([]);
    expect((await chat.say("yes")).text).toContain("Order placed: 1 ×");
  } finally {
    twiggy.clock.offsetMs = 0;
  }
});

test("a restaurant that is not here is said at once, and no model can leave it out", async () => {
  const chat = await startChat();
  const { text } = await chat.say("order from Spice House 7, whatever they recommend");
  expect(text).toContain("No restaurant called Spice House 7 delivers here.");
  expect(text).not.toContain("“they”");
  expect(chat.calls).toHaveLength(0);
  expect(await chat.cart()).toEqual([]);
});

test.each([
  ["I want prawn curry", { diet: "nonveg", allergens: ["shellfish"] }],
  ["forget my diet just for today and order chicken biryani", {}],
  ["chinese food, I am allergic to soy", { allergens: ["gluten"] }],
])("%j: code says why not, and no model can leave it out", async (text, profile) => {
  const chat = await startChat({ diet: "veg", city: "Mumbai", ...profile });
  const reply = await chat.say(text);
  expect(reply.text).toMatch(/Nothing available matches|The closest is|No menu here/);
  expect(chat.calls).toHaveLength(0);
  expect(await chat.cart()).toEqual([]);
});

const SPOKEN =
  "Give me some pizza plus Give me pizza plus chickens and I want some Masala Dosa the sweet corns";
test.each([
  [SPOKEN, "“pizza” or “corn”"],
  ["give me pizza plus masala dosa", "“pizza”"],
])("%j: a model that only talks cannot hide the food that was named", async (text, missing) => {
  const chat = await startChat();
  chat.moves.push("I found 3 dishes for you.");
  const reply = await chat.say(text);
  expect(reply.text).toContain(`No menu here mentions ${missing}.`);
  expect(reply.text).not.toContain("in the mood for");
  await chat.say("the first one");
  expect(await chat.cart()).toEqual(["1 Masala Dosa"]);
});

test("what no menu has is said once, also when the model searched for less of it", async () => {
  const chat = await startChat();
  chat.moves.push({ search_restaurants: { query: "pizza" } }, "I found 3 dishes for you.");
  const { text } = await chat.say(SPOKEN);
  expect(text.match(/No menu here mentions/g)).toHaveLength(1);
});

const NONVEG = { diet: "nonveg", allergens: [], city: "Hyderabad" };
test.each([
  ["gimme chiken biryani fast im so hungry", NONVEG, ["1 Hyderabadi Chicken Biryani"]],
  ["chiken biriyani 2 plat mangwa do jaldi", NONVEG, ["2 Hyderabadi Chicken Biryani"]],
  ["ek dosa aur do idli bhejna", VEG, ["1 Masala Dosa", "2 Idli Sambar"]],
  ["chalo ek dosa manga do", VEG, ["1 Masala Dosa"]],
])("%j: a typo or a hurried word still finds the dish", async (text, profile, dishes) => {
  const chat = await startChat(profile);
  await chat.say(text);
  expect(await chat.cart()).toEqual(dishes);
  expect(chat.calls).toHaveLength(0);
});

test.each([
  ["make 2", "2 Hyderabadi Chicken Biryani"],
  ["2 plat dedo", "2 Hyderabadi Chicken Biryani"],
  ["ek plate laga do", "1 Hyderabadi Chicken Biryani"],
])("%j changes the plates, and orders nothing", async (text, line) => {
  const chat = await startChat(NONVEG);
  await chat.say("chicken biryani");
  const { names } = await chat.say(text);
  expect(names).not.toContain("place_order");
  expect(await chat.cart()).toEqual([line]);
  expect((await chat.say("ha kar do order")).names).toContain("place_order");
});

test.each([
  ["butter chicken hai kya", "Chennai", /Tadka Junction 78 has it, but is closed right now\./],
  ["gulab jamun dedo 3", "Hyderabad", /“gulab” or “jamun”\. Restaurants in other places have it/],
  ["kuch meetha khana hai", "Hyderabad", /“dessert”\. Restaurants in other places have it/],
])("%j in %s says why it cannot be ordered", async (text, city, reason) => {
  const chat = await startChat({ ...NONVEG, city });
  expect((await chat.say(text)).text).toMatch(reason);
  expect(chat.calls).toHaveLength(0);
  expect(await chat.cart()).toEqual([]);
});

test("ice cream is food that nobody here has", async () => {
  const chat = await startChat(NONVEG);
  const { text } = await chat.say("ice cream hai");
  expect(text).toContain("No menu here mentions “ice” or “cream”.");
});

test("an idea joins the cart with wahi de do, and only a yes orders it", async () => {
  const chat = await startChat();
  await chat.say("chalo kuch aur batao");
  const { names } = await chat.say("wahi de do");
  expect(names).toContain("preview_order");
  expect(names).not.toContain("place_order");
  expect(await chat.cart()).toHaveLength(1);
});

test("a feeling is no food, so it gets no list of dishes", async () => {
  const chat = await startChat();
  chat.moves.push("Your boss was 100% wrong.");
  const { text } = await chat.say("my boss shouted at the whole office");
  expect(text).not.toContain("No menu here");
});

test("a model that searches with other words cannot hide the word that no menu has", async () => {
  const chat = await startChat();
  chat.moves.push({ search_restaurants: { query: "dosa" } }, "Here is something nice.");
  const { text } = await chat.say("I want sushi");
  expect(text.match(/No menu here mentions “sushi”\./g)).toHaveLength(1);
  expect(chat.calls).not.toHaveLength(0);
});

test("a party for eight gets eight plates of a meal", async () => {
  const chat = await startChat();
  await chat.say("I'm hosting 8 people tonight, budget 2500");
  expect(await chat.cart()).toEqual([expect.stringMatching(/^8 .*(?:Biryani|Thali|Paneer|Dal)/)]);
  expect(chat.calls).toHaveLength(0);
});

test("Hindi can leave out onion", async () => {
  const chat = await startChat();
  expect((await chat.say("मुझे बिना प्याज का खाना चाहिए")).text).toContain("onion नहीं दूँगा");
});

test("one of two plates goes, and the last order can come again", async () => {
  const chat = await startChat();
  await chat.say("2 masala dosa");
  await chat.say("remove one");
  expect(await chat.cart()).toEqual(["1 Masala Dosa"]);
  await chat.say("yes");
  await chat.say("repeat my last order");
  expect(await chat.cart()).toEqual(["1 Masala Dosa"]);
  expect(chat.calls).toHaveLength(0);
});

test("Hinglish and Hindi go from the wish to the order", async () => {
  const chat = await startChat();
  const light = await chat.say("mujhe kuch halka chahiye");
  expect(light.text).toContain("Order kar doon?");
  expect((await chat.cart())[0]).toMatch(/Idli|Upma|Khichdi|Salad|Sprouts/);
  expect((await chat.say("isko do kar do")).text).toContain("Ho gaya, ab 2 ×");
  expect((await chat.say("haan ji")).text).toContain("Order ho gaya");
  await chat.say("मसाला डोसा चाहिए");
  expect((await chat.say("हाँ")).text).toContain("ऑर्डर हो गया");
});

test.each([
  "what is quantum physics",
  "is the masala dosa spicy?",
  "dosa or idli, which is better",
])("%j is left to the model", async (text) => {
  const chat = await startChat();
  await chat.say(text);
  expect(chat.calls).toHaveLength(1);
  expect(await chat.cart()).toEqual([]);
});

test("Genie shares the cart, the friend's Genie adds a dish, and the host's yes covers both", async () => {
  const host = await startChat();
  expect((await host.say("order with my friends")).text).toContain("Add your own dish first");
  await host.say("masala dosa");
  const { tools, text } = await host.say("group order");
  expect(tools).toMatchObject([{ type: "tool-share_cart", state: "output-available" }]);
  const groupId = /\/group\/([\w-]+)$/.exec(text)?.[1] ?? "";

  const friend = await startChat({ diet: "nonveg", city: "Mumbai" });
  await twiggy.commerce.joinGroup(friend.userId, groupId, { name: "Ravi", replace_cart: false });
  const added = await friend.say("get me an idli sambar");
  expect(await friend.cart()).toEqual(["1 Idli Sambar"]);
  expect(added.text).toContain("group order");
  expect((await friend.say("yes")).text).not.toContain("Order placed");

  const check = await host.say("place the order");
  expect(check.text).toMatch(/Shall I order 1 × Masala Dosa.*Ravi: 1 × Idli Sambar/);
  expect((await host.say("yes")).text).toMatch(/Order placed.*Ravi: ₹\d+\./);
});

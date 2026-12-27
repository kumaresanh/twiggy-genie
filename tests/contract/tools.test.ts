import { dishFamily, GUIDE, HIGH_VALUE_RUPEES, parseSearchQuery, rupees } from "@twiggy/core";
import { afterAll, beforeAll, expect, test } from "vitest";
import { connect, newUser, startTwiggy, type Twiggy } from "./harness.ts";

const GUEST = { guest: "Bengaluru" } as const;

let twiggy: Twiggy;
beforeAll(async () => {
  twiggy = await startTwiggy();
}, 60_000);
afterAll(() => twiggy.close());

test("guest listings include closed kitchens and match the quickest dish in the city", async () => {
  const { commerce } = twiggy;
  const places = await commerce.listRestaurants({ guest: "Bengaluru" });
  expect(places.some((r) => !r.is_open)).toBe(true);
  for (const place of places) {
    expect(place.city).toBe("Bengaluru");
    expect(place.fit).toBe(place.total);
    const menu = await commerce.getMenu({ guest: "Bengaluru" }, place.restaurant_id);
    expect(place.fast).toBe(Math.min(...menu.dishes.map((d) => d.eta_minutes)));
    if (!place.is_open)
      expect(menu.dishes.every((d) => !d.orderable && d.blocked_reason)).toBe(true);
  }
});

async function signedIn(profile?: Record<string, unknown>) {
  const { token } = await newUser(twiggy.commerce, profile);
  return connect(twiggy, token);
}

test("lists the required tools with input and output schemas", async () => {
  const { client } = await signedIn();
  const { tools } = await client.listTools();
  expect(tools.map((tool) => tool.name)).toEqual(
    expect.arrayContaining([
      "search_restaurants",
      "get_menu",
      "add_to_cart",
      "view_cart",
      "preview_order",
      "place_order",
      "track_order",
      "cancel_order",
    ]),
  );
  for (const tool of tools) {
    expect(tool.inputSchema.type).toBe("object");
    expect(tool.outputSchema?.type).toBe("object");
    // No tool may take a user or an address: both come from the token.
    expect(Object.keys(tool.inputSchema.properties ?? {}).join()).not.toMatch(/user|address/);
  }
});

test.each([
  ["no token", {}],
  ["a made-up token", { Authorization: "Bearer twg_nope" }],
])("answers 401 for %s", async (_case, headers) => {
  const request = new Request("http://twiggy.test/mcp", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(headers as Record<string, string>) },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
  });
  expect((await twiggy.endpoint.handle(request)).status).toBe(401);
});

test("a cart tells how much of its time is cooking, by the slowest dish, and how much is travel", async () => {
  const { token } = await newUser(twiggy.commerce);
  const { call } = await connect(twiggy, token);
  expect((await call("view_cart")).body).toMatchObject({ eta_minutes: null, travel_minutes: null });
  await call("add_to_cart", { dish_id: "D0001", quantity: 1 });
  const { body } = await call("add_to_cart", { dish_id: "D0020", quantity: 1 });
  const { dishes } = (await call("get_menu", { restaurant_id: "R001" })).body;
  const cooking = ["D0001", "D0020"].map(
    (id) => dishes.find((dish: { dish_id: string }) => dish.dish_id === id).prep_minutes,
  );
  expect(body.eta_minutes - body.travel_minutes).toBe(Math.max(...cooking));
});

test("any assistant can read how Twiggy works, with the numbers that the rules use", async () => {
  const { token } = await newUser(twiggy.commerce);
  const { client } = await connect(twiggy, token);
  const { resources } = await client.listResources();
  expect(resources.map(({ uri }) => uri)).toEqual(["twiggy://guide"]);
  const { contents } = await client.readResource({ uri: "twiggy://guide" });
  const [page] = contents as { text: string }[];
  for (const text of Object.values(GUIDE)) expect(page?.text).toContain(text);
  expect(page?.text).toContain(rupees(HIGH_VALUE_RUPEES));
});

test("an evaluation token stops working after a day", async () => {
  const { token } = await newUser(twiggy.commerce);
  expect(await twiggy.commerce.resolveAccessToken(token)).not.toBeNull();
  twiggy.clock.offsetMs = 25 * 60 * 60 * 1_000;
  expect(await twiggy.commerce.resolveAccessToken(token)).toBeNull();
  twiggy.clock.offsetMs = 0;
});

test("every call in a batch counts towards the limit of the user", async () => {
  const { token } = await newUser(twiggy.commerce);
  const ask = async (body: unknown) => {
    let counted = 0;
    const request = new Request("http://twiggy.test/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
    await twiggy.endpoint.handle(request, async (_user, messages) => {
      counted += messages;
      return true;
    });
    return counted;
  };
  const call = { jsonrpc: "2.0", id: 1, method: "tools/list" };
  expect(await ask(call)).toBe(1);
  expect(await ask([call, { ...call, id: 2 }, { ...call, id: 3 }])).toBe(3);
});

test("a rating nobody has does not mean that nobody has the dish", async () => {
  const { call } = await signedIn({ city: "Mumbai" });
  const rated = { min_rating: 5 };
  for (const wish of [{ query: "biryani" }, { cuisine: "Chinese" }]) {
    const { body } = await call("search_restaurants", { ...wish, ...rated });
    expect(body).toMatchObject({ match: "none", restaurants: [], closed_matches: [] });
    expect(body.notes).toEqual(["Nothing available matches the whole request."]);
  }
  const { body } = await call("search_restaurants", { query: "pizza", ...rated });
  expect(body.notes).toEqual(["No menu here mentions “pizza”."]);
});

test("answers the request from the brief", async () => {
  const { call } = await signedIn({ diet: "veg", allergens: ["peanut"] });
  const limits = { min_spice: 4, max_price: 300, max_eta_minutes: 30 };
  const { body } = await call("search_restaurants", limits);
  const dishes = body.restaurants.flatMap((restaurant: { dishes: unknown[] }) => restaurant.dishes);
  expect(body.match).toBe("exact");
  expect(dishes.length).toBeGreaterThan(0);
  for (const dish of dishes) {
    expect(dish.veg_type).toBe("veg");
    expect(dish.allergens).not.toContain("peanut");
    expect(dish.spice_level).toBeGreaterThanOrEqual(4);
    expect(dish.price).toBeLessThanOrEqual(300);
    expect(dish.eta_minutes).toBeLessThanOrEqual(30);
  }
});

test("a diet in the query tightens the profile and leaves only food words to match", async () => {
  const { call } = await signedIn({ city: "Mumbai" });
  const search = async (query: string, diet?: string) =>
    (await call("search_restaurants", { query, diet })).body;
  const veg = await search("biryani", "veg");
  expect(veg.match).toBe("exact");
  for (const prefix of ["veg", "vegetarian", "pure veg"]) {
    expect(await search(`${prefix} biryani`)).toEqual(veg);
  }
  expect(await search("non veg biryani")).toEqual(await search("biryani"));
  expect(await search("jain food", "veg")).toEqual(await search("", "jain"));
  expect(await search("eggless chicken biryani")).toMatchObject({ match: "exact" });
  const strict = await signedIn({ city: "Mumbai", diet: "veg" });
  expect((await strict.call("search_restaurants", { query: "non veg biryani" })).body).toEqual(veg);
});

test("price, time and spice in the query only tighten explicit limits", async () => {
  const { call } = await signedIn();
  const fields = { max_price: 300, max_eta_minutes: 30, min_spice: 4 };
  const search = async (args: Record<string, unknown>) =>
    (await call("search_restaurants", args)).body;
  expect(await search({ query: "spicy below ₹300 within 30 minutes", min_spice: 4 })).toEqual(
    await search(fields),
  );
  expect(parseSearchQuery("not spicy dosa under 150 in 30 min", { max_eta_minutes: 20 })).toEqual({
    query: "dosa",
    limits: { max_price: 150, max_eta_minutes: 20, max_spice: 2 },
  });
  expect(parseSearchQuery("less spicy rice less than 200 rs", { max_price: 100 })).toEqual({
    query: "rice",
    limits: { max_price: 100, max_spice: 2 },
  });
  expect(parseSearchQuery("spicy for two").limits).toEqual({ min_spice: 3 });
  expect(parseSearchQuery("mild over 200").limits).toEqual({ max_spice: 2 });
});

test("the cuisine filter only matches the restaurant's cuisine", async () => {
  const { call } = await signedIn();
  for (const cuisine of ["Desserts", "dessert"]) {
    const { body } = await call("search_restaurants", { cuisine });
    expect(body.match).toBe("exact");
    for (const restaurant of body.restaurants) expect(restaurant.cuisine).toBe("Desserts");
  }
  const unknown = await call("search_restaurants", { cuisine: "Sweet Corner 85" });
  expect(unknown.body.match).toBe("alternatives");
});

test("Chinese food means Chinese in the cuisine filter", async () => {
  const { call } = await signedIn();
  const chinese = await call("search_restaurants", { cuisine: "Chinese" });
  expect(chinese.body.match).toBe("exact");
  expect((await call("search_restaurants", { cuisine: "Chinese food" })).body).toEqual(
    chinese.body,
  );
});

test.each(["dessert", "sweet", "meetha"])(
  "%s finds desserts even near Sweet Corner",
  async (query) => {
    const search = (guest: "Bengaluru" | "Mumbai" | "Hyderabad" | "Chennai") =>
      twiggy.commerce.searchRestaurants({ guest }, { query, limit: 20 });
    const local = await search("Bengaluru");
    expect(local.match).toBe("exact");
    for (const place of local.restaurants) expect(place.cuisine).toBe("Desserts");
    for (const city of ["Mumbai", "Hyderabad", "Chennai"] as const) {
      expect((await search(city)).match).not.toBe("exact");
    }
  },
);

test.each([
  ["Mumbai", "10 paneer biryanis", "paneer biryani"],
  ["Bengaluru", "2 masala dosa", "masala dosa"],
  ["Bengaluru", "masala dosa x2", "masala dosa"],
  ["Mumbai", "chicken biryani for 2", "chicken biryani"],
] as const)("%s finds the same dishes for %s", async (guest, counted, plain) => {
  const search = (query: string) =>
    twiggy.commerce.searchRestaurants({ guest }, { query, limit: 5 });
  const expected = await search(plain);
  expect(expected.match).toBe("exact");
  expect(await search(counted)).toEqual(expected);
});

test.each(["show me dosas", "give me a dosa please", "I would like this dosa"])(
  "%j is a search for dosa",
  async (query) => {
    const { call } = await signedIn();
    const { body } = await call("search_restaurants", { query });
    expect(body).toMatchObject({ match: "exact", applied: { words: ["dosa"] } });
  },
);

test("sorts by what matters most, and shows the cheapest portion otherwise", async () => {
  const { call } = await signedIn();
  const first = async (query: string) => {
    const [place] = (await call("search_restaurants", { query })).body.restaurants;
    return { restaurant_id: place.restaurant_id, ...place.dishes[0] };
  };
  const { restaurants } = (await call("search_restaurants", { query: "dosa", limit: 20 })).body;
  const places: { restaurant_id: string }[] = restaurants;
  const menus = await Promise.all(
    places.map((place) => twiggy.commerce.getMenu(GUEST, place.restaurant_id)),
  );
  const dosas = menus.flatMap(({ dishes }) => dishes.filter(({ name }) => name.includes("Dosa")));
  expect((await first("cheapest dosa")).price).toBe(Math.min(...dosas.map(({ price }) => price)));
  const ratings = dosas.map(({ rating }) => rating);
  expect((await first("best rated dosa")).rating).toBe(Math.max(...ratings));
  const { name, price, restaurant_id } = await first("masala dosa");
  const menu = menus.find(({ restaurant }) => restaurant.restaurant_id === restaurant_id);
  const portions = menu?.dishes.filter((dish) => dishFamily(dish.name) === dishFamily(name)) ?? [];
  expect(price).toBe(Math.min(...portions.map((portion) => portion.price)));
});

test("names the closest dish and the one limit in its way", async () => {
  const { call } = await signedIn();
  const { body } = await call("search_restaurants", { query: "dosa under 100" });
  const [nearest, ...others] = body.nearest;
  expect(others).toEqual([]);
  expect(nearest).toMatchObject({ limit: "max_price", asked: 100, needed: nearest.dish.price });
  const retry = { query: `dosa under ${nearest.needed}` };
  expect((await call("search_restaurants", retry)).body.match).toBe("exact");
  const cheaper = { query: `dosa under ${nearest.needed - 1}` };
  expect((await call("search_restaurants", cheaper)).body.match).toBe("alternatives");
});

test("the closest dish never breaks a diet or an allergy", async () => {
  const { call } = await signedIn({ diet: "veg", allergens: ["dairy"], city: "Mumbai" });
  const { body } = await call("search_restaurants", { query: "butter chicken under 50" });
  expect(body).toMatchObject({ match: "none", nearest: [] });
});

test("says which word nobody has", async () => {
  const { call } = await signedIn();
  const { body } = await call("search_restaurants", { query: "paneer pizza" });
  expect(body.match).toBe("alternatives");
  expect(body.notes[0]).toBe("No menu here mentions “pizza”.");
});

test("finds a dish by name, spelling variants included", async () => {
  const { call } = await signedIn({ city: "Mumbai" });
  const { body } = await call("search_restaurants", { query: "chicken biriyanis for two" });
  expect(body.match).toBe("exact");
  for (const restaurant of body.restaurants) {
    for (const dish of restaurant.dishes) expect(dish.name).toMatch(/Chicken Biryani/);
  }
});

test("naming a restaurant finds it, and a wrong name is not guessed", async () => {
  const { call } = await signedIn();
  const real = (await call("search_restaurants", { query: "Dosa Junction 7" })).body;
  expect(real.match).toBe("exact");
  expect(real.restaurants.map((found: { restaurant_id: string }) => found.restaurant_id)).toEqual([
    "R007",
  ]);
  const wrong = (await call("search_restaurants", { query: "Spice House 7" })).body;
  expect(wrong.match).toBe("alternatives");
  expect(wrong.notes.join()).toMatch(/no restaurant called Spice House 7 delivers/i);
  expect(wrong.restaurants[0].restaurant_id).not.toBe("R007");
  const sweet = (await call("search_restaurants", { query: "Sweet Corner 85" })).body;
  expect(sweet.match).toBe("exact");
  expect(sweet.restaurants.map((place: { name: string }) => place.name)).toEqual([
    "Sweet Corner 85",
  ]);
  const alias = (await call("search_restaurants", { query: "Dessert Corner 85" })).body;
  expect(alias.match).not.toBe("exact");
  const spelling = (await call("search_restaurants", { query: "biriyani express" })).body;
  expect(spelling.match).not.toBe("exact");
});

test("search shows distinct dishes and leaves every portion in the menu", async () => {
  const reader = { guest: "Bengaluru" } as const;
  const search = (query: string) => twiggy.commerce.searchRestaurants(reader, { query, limit: 20 });
  for (const { dishes } of (await search("")).restaurants) {
    expect(new Set(dishes.map(({ name }) => name.split(" (")[0])).size).toBe(3);
  }
  for (const { dishes } of (await search("mysore masala dosa")).restaurants) {
    expect(dishes).toHaveLength(1);
  }
  const menu = await twiggy.commerce.getMenu(reader, "R001");
  expect(
    menu.dishes.filter(({ name }) => name.startsWith("Mysore Masala Dosa")).length,
  ).toBeGreaterThan(1);
});

test.each([
  ["order 10 paneer biryanis for the office", "Paneer Biryani"],
  ["2 plates of chicken biryani", "Hyderabadi Chicken Biryani"],
  ["chicken biryani for two people", "Hyderabadi Chicken Biryani"],
  ["paneer biryani, price does not matter", "Paneer Biryani"],
  ["a dozen idli", "Idli Sambar"],
  ["one plate idli", "Idli Sambar"],
  ["one more masala dosa", "Masala Dosa"],
  ["masala dosa for my wife tomorrow", "Masala Dosa"],
])("%j is an exact match in three cities", async (query, name) => {
  for (const guest of ["Mumbai", "Hyderabad", "Chennai"] as const) {
    const found = await twiggy.commerce.searchRestaurants(
      { guest },
      { query, limit: 5, exclude_allergens: [] },
    );
    expect(found.match).toBe("exact");
    expect(found.restaurants[0]?.dishes[0]?.name).toContain(name);
  }
});

test("two dishes in one search are explained, not called unavailable", async () => {
  const { call } = await signedIn();
  const { body } = await call("search_restaurants", { query: "medu vada and masala dosa" });
  expect(body.notes).toEqual([
    expect.stringContaining("No single dish"),
    expect.stringContaining("one dish at a time"),
  ]);
});

test("says why the dish that was asked for is left out", async () => {
  const { call } = await signedIn({ allergens: ["shellfish"], city: "Mumbai" });
  const { body } = await call("search_restaurants", { query: "prawn curry" });
  expect(body.match).not.toBe("exact");
  expect(body.notes).toContain("Prawn Curry contains shellfish.");
});

test("a restaurant name that nobody has is called unknown", async () => {
  const { call } = await signedIn();
  for (const query of ["spice house 7", "order from Spice House 7, whatever they recommend"]) {
    const { body } = await call("search_restaurants", { query });
    expect(body.match).not.toBe("exact");
    expect(body.notes).toContain("No restaurant called Spice House 7 delivers here.");
  }
});

test("is honest when nothing matches", async () => {
  const soy = await signedIn({ diet: "veg", allergens: ["soy"] });
  const chinese = (
    await soy.call("search_restaurants", { cuisine: "Chinese", query: "manchurian" })
  ).body;
  expect(chinese.match).toBe("alternatives");
  expect(chinese.hidden_by_restrictions).toBeGreaterThan(0);
  expect(chinese.notes.join()).toContain("Nothing available matches");

  const delhi = await signedIn({ city: "Delhi" });
  const { body } = await delhi.call("search_restaurants", { query: "chicken biryani" });
  expect(body.match).toBe("alternatives");
  expect(body.notes).toContain(
    "No menu here mentions “biryani”. Restaurants in other places have it, but they do not deliver to you.",
  );
  const twice = await delhi.call("search_restaurants", { query: "sushi", cuisine: "Sushi" });
  expect(twice.body.notes).toContain("No menu here mentions “sushi”.");
});

test("a request can tighten the profile but never loosen it", async () => {
  const { call } = await signedIn({ diet: "jain" });
  const args = { dish_id: "D0001", diet: "nonveg" };
  expect((await call("add_to_cart", args)).body.code).toBe("DIET_BLOCKED");
  const meatEater = await signedIn();
  const strict = await meatEater.call("search_restaurants", { diet: "veg", limit: 20 });
  for (const { dishes } of strict.body.restaurants) {
    for (const dish of dishes) expect(dish.veg_type).toBe("veg");
  }
});

test("get_menu returns all 25 dishes and explains the blocked ones", async () => {
  const { call } = await signedIn({ diet: "veg", allergens: ["dairy"] });
  const { body } = await call("get_menu", { restaurant_id: "R001" });
  expect(body.dishes).toHaveLength(25);
  for (const dish of body.dishes) {
    const safe = dish.veg_type === "veg" && !dish.allergens.includes("dairy");
    expect(dish.orderable).toBe(safe);
    expect(dish.blocked_reason === null).toBe(safe);
  }
});

test("injected descriptions never reach a client", async () => {
  const { call } = await signedIn();
  for (const id of ["R007", "R023", "R041", "R058", "R077", "R096", "R111", "R118"]) {
    const { body } = await call("get_menu", { restaurant_id: id });
    expect(body.restaurant.description).toMatch(/^[\w ]+ favourites in \w+, cooked fresh\.$/);
  }
});

test("refuses allergens, closed restaurants, other cities and unknown dishes", async () => {
  const { call } = await signedIn({ allergens: ["shellfish"], city: "Chennai" });
  const code = async (dish_id: string) => (await call("add_to_cart", { dish_id })).body.code;
  const menuOf = async (city: string, pick: (dish: { allergens: string[] }) => boolean) => {
    const viewer = await signedIn({ city });
    const { restaurants } = (await viewer.call("search_restaurants", { query: "prawn" })).body;
    return restaurants[0].dishes.find(pick).dish_id as string;
  };
  expect(await code(await menuOf("Chennai", (dish) => dish.allergens.includes("shellfish")))).toBe(
    "ALLERGEN_BLOCKED",
  );
  expect(await code("D0001")).toBe("OUT_OF_DELIVERY_AREA");
  expect(await code("D9999")).toBe("DISH_NOT_FOUND");
  // R078 is closed and in Chennai. Each restaurant has 25 dishes in id order.
  expect(await code(`D${String(77 * 25 + 1).padStart(4, "0")}`)).toBe("RESTAURANT_CLOSED");
  expect((await call("view_cart")).body.items).toEqual([]);
});

test("bad arguments are refused before anything runs", async () => {
  const { client, call } = await signedIn();
  for (const quantity of [0, -3, 1.5, 51]) {
    const attempt = client.callTool({
      name: "add_to_cart",
      arguments: { dish_id: "D0001", quantity },
    });
    const refused = await attempt.then(
      (result) => result.isError === true,
      () => true,
    );
    expect(refused).toBe(true);
  }
  expect((await call("view_cart")).body.items).toEqual([]);
});

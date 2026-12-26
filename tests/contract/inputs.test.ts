import { addToCartInput, searchInput } from "@twiggy/core";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { connect, newUser, startTwiggy, type Twiggy } from "./harness.ts";

let twiggy: Twiggy;
beforeAll(async () => {
  twiggy = await startTwiggy();
}, 60_000);
afterAll(() => twiggy.close());

async function signedIn() {
  const { token } = await newUser(twiggy.commerce);
  return connect(twiggy, token);
}

test("every tool has a policy for unknown arguments", async () => {
  const { client, call } = await signedIn();
  const dish = { dish_id: "D0001" };
  await call("add_to_cart", dish);
  const first = (await call("preview_order")).body;
  const placed = await call("place_order", { confirmation_id: first.confirmation_id });
  const { order_id } = placed.body.order;
  const context = { user_id: "other", cart_id: "x", session_id: "x", city: "Pune", confirm: true };
  await call("add_to_cart", { ...context, ...dish });
  await call("update_cart_item", { ...context, ...dish, quantity: 2 });
  const preview = (await call("preview_order", context)).body;
  expect(preview.items[0].quantity).toBe(2);
  const { confirmation_id } = preview;
  const cases = [
    ["search_restaurants", {}, "query, cuisine"],
    ["get_menu", { restaurant_id: "R001" }, "restaurant_id"],
    ["view_cart", {}, "no arguments"],
    ["share_cart", {}, "reject"],
    ["add_to_cart", dish, "reject"],
    ["update_cart_item", { ...dish, quantity: 0 }, "reject"],
    ["preview_order", {}, "reject"],
    ["place_order", { confirmation_id }, "ignore"],
    ["track_order", { order_id }, "ignore"],
    ["cancel_order", { order_id }, "ignore"],
    ["get_past_orders", {}, "ignore"],
  ] as const;
  const { tools } = await client.listTools();
  expect(tools.map((t) => t.name).sort()).toEqual(cases.map(([name]) => name).sort());
  for (const [name, args, policy] of cases) {
    const { failed, body } = await call(name, { ...args, budget: 200 });
    expect(failed, name).toBe(policy === "reject");
    if (failed) {
      expect(body.code).toBe("INVALID_INPUT");
      expect(body.message).toMatch(/budget.*This tool takes (?:no arguments|.*max_total)/);
    } else if (policy !== "ignore") {
      expect(body.notes.join()).toContain(`Ignored: budget. This tool takes ${policy}`);
    }
  }
});

test("tools/list still documents the inputs a client should send", async () => {
  const { client } = await signedIn();
  const { tools } = await client.listTools();
  const schemas = Object.fromEntries(tools.map((t) => [t.name, t.inputSchema]));
  expect(schemas.search_restaurants?.properties).toMatchObject({
    veg: { type: "boolean", description: "Only vegetarian dishes" },
    limit: { type: "integer", default: 5, minimum: 1, maximum: 20 },
    max_price: { type: "number" },
  });
  expect(schemas.add_to_cart).toMatchObject({
    required: ["dish_id"],
    properties: {
      restaurant_id: { type: "string", description: expect.stringMatching(/restaurant/) },
      quantity: { type: "integer", default: 1 },
      replace_cart: { type: "boolean", default: false },
    },
  });
});

test("bad inputs give readable JSON errors and leave the cart alone", async () => {
  const { call } = await signedIn();
  const dish = { dish_id: "D0001" };
  for (const [name, args, field] of [
    ["add_to_cart", { ...dish, qty: 3 }, "qty"],
    ["add_to_cart", { ...dish, restaurant_id: "R002" }, "restaurant_id"],
    ["add_to_cart", { ...dish, quantity: 51 }, "quantity"],
    ["add_to_cart", { ...dish, replace_cart: "no" }, "replace_cart"],
    ["update_cart_item", { ...dish, quantity: null }, "quantity"],
    ["update_cart_item", { ...dish, quantity: "" }, "quantity"],
    ["get_menu", {}, "required"],
    ["place_order", { confirmation_id: 42 }, "confirmation_id"],
    ["search_restaurants", { limit: 20.5 }, "limit"],
    ["search_restaurants", { exclude_allergens: ["pea\0nut"] }, "NUL"],
    ["track_order", { order_id: "\0" }, "NUL"],
  ] as const) {
    expect(await call(name, args)).toMatchObject({
      failed: true,
      body: { code: "INVALID_INPUT", message: expect.stringContaining(field) },
    });
  }
  expect((await call("view_cart")).body.items).toEqual([]);
});

test("unambiguous text and omitted values work through the shared schemas and MCP", async () => {
  expect(searchInput.parse({ limit: 50, veg: "false", min_rating: "4" })).toEqual({
    limit: 20,
    veg: false,
    min_rating: 4,
  });
  expect(addToCartInput.parse({ dish_id: "d0001", quantity: null, replace_cart: null })).toEqual({
    dish_id: "D0001",
    quantity: 1,
    replace_cart: false,
  });
  const { call } = await signedIn();
  const search = await call("search_restaurants", { veg: "true", query: null, limit: "50" });
  expect(search.body.applied.diet).toBe("veg");
  const restaurant_id = " r001 ";
  expect((await call("get_menu", { restaurant_id })).body.restaurant.restaurant_id).toBe("R001");
  const cart = await call("add_to_cart", {
    restaurant_id,
    dish_id: " d0001 ",
    quantity: "2",
    replace_cart: "true",
    diet: null,
  });
  expect(cart.body.items).toMatchObject([{ dish_id: "D0001", quantity: 2 }]);
});

test.each([undefined, "application/json", "*/*"])(
  "POST /mcp returns JSON for Accept %s",
  async (accept) => {
    const { token } = await newUser(twiggy.commerce);
    const headers = new Headers({
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    });
    if (accept) headers.set("Accept", accept);
    const request = new Request("http://twiggy.test/mcp", {
      method: "POST",
      headers,
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: "view_cart" },
      }),
    });
    const response = await twiggy.endpoint.handle(request);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(await response.json()).toMatchObject({
      id: 1,
      result: { structuredContent: { items: [] } },
    });
  },
);

// Supply Next's aliases and use the contract database for real route handlers.
vi.mock("@/server/http", () => vi.importActual("../../apps/web/src/server/http.ts"));
vi.mock("@/server/conversations", () =>
  vi.importActual("../../apps/web/src/server/conversations.ts"),
);
vi.mock("@/server/rate-limit", () => vi.importActual("../../apps/web/src/server/rate-limit.ts"));
vi.mock("@/server/services", () => ({ services: () => twiggy }));
vi.mock("../../apps/web/src/server/services.ts", () => ({ services: () => twiggy }));

const api = "../../apps/web/src/app/api";
test("REST rejects NUL in bodies and path parameters", async () => {
  const { POST } = await import(`${api}/eval/token/route.ts`);
  const { GET } = await import(`${api}/orders/[orderId]/route.ts`);
  const { token } = await newUser(twiggy.commerce);
  const headers = { Authorization: `Bearer ${token}` };
  const request = new Request("http://twiggy.test/api/eval/token", {
    method: "POST",
    body: JSON.stringify({ diet: "veg", city: "Pune", address: "House\0 1" }),
  });
  expect((await POST(request)).status).toBe(400);
  const order = new Request("http://twiggy.test/api/orders/%00", { headers });
  expect((await GET(order, { params: Promise.resolve({ orderId: "\0" }) })).status).toBe(400);
});

test("REST veg accepts clear true and false values and rejects ambiguous ones", async () => {
  const { GET } = await import(`${api}/restaurants/route.ts`);
  const { token } = await newUser(twiggy.commerce);
  const headers = { Authorization: `Bearer ${token}` };
  const search = (query: string) =>
    GET(new Request(`http://twiggy.test/api/restaurants?${query}`, { headers }), {
      params: Promise.resolve({}),
    });
  for (const veg of ["1", "yes", "True", "on", "0", "NO", "false", "off"]) {
    const response = await search(`veg=${veg}&min_rating=3.5`);
    const diet = ["1", "yes", "True", "on"].includes(veg) ? "veg" : "nonveg";
    expect((await response.json()).applied.diet).toBe(diet);
  }
  for (const query of ["veg=maybe", "veg=", "veg=0&veg=yes", "query=%00"]) {
    expect((await search(query)).status).toBe(400);
  }
});

test("REST menu and cart routes use the same catalog ids as MCP", async () => {
  const { GET } = await import(`${api}/restaurants/[restaurantId]/menu/route.ts`);
  const { POST } = await import(`${api}/cart/items/route.ts`);
  const { PATCH } = await import(`${api}/cart/items/[dishId]/route.ts`);
  const { token } = await newUser(twiggy.commerce);
  const headers = { Authorization: `Bearer ${token}` };
  const menu = new Request("http://twiggy.test/api/restaurants/r001/menu", { headers });
  expect((await GET(menu, { params: Promise.resolve({ restaurantId: "r001" }) })).status).toBe(200);
  const url = "http://twiggy.test/api/cart/items";
  for (const [restaurant_id, status] of [
    ["R002", 400],
    ["r001", 200],
  ]) {
    const body = JSON.stringify({ dish_id: "d0001", restaurant_id });
    const add = new Request(url, { method: "POST", headers, body });
    expect((await POST(add, { params: Promise.resolve({}) })).status).toBe(status);
  }
  const body = JSON.stringify({ quantity: "0" });
  const remove = new Request(`${url}/d0001`, { method: "PATCH", headers, body });
  const result = await PATCH(remove, { params: Promise.resolve({ dishId: "d0001" }) });
  expect((await result.json()).items).toEqual([]);
});

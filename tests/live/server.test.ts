import { randomUUID } from "node:crypto";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { beforeAll, describe, expect, test } from "vitest";

/** Checks a running site: `TWIGGY_URL=http://localhost:3000 npm run test:live`. */
const site = process.env.TWIGGY_URL;

async function http(path: string, { method = "GET", body, headers = {} }: RequestOptions = {}) {
  const response = await fetch(`${site}${path}`, {
    method,
    headers: { "Content-Type": "application/json", Origin: `${site}`, ...headers },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  // Assertions read many different responses, so the shape is left open here.
  // biome-ignore lint/suspicious/noExplicitAny: see above
  const json: any = await response.json();
  return { status: response.status, headers: response.headers, body: json };
}

interface RequestOptions {
  method?: string;
  body?: unknown;
  headers?: Record<string, string>;
}

const evalToken = (body: unknown) => http("/api/eval/token", { method: "POST", body });

describe.skipIf(!site)("running site", () => {
  let bearer: { Authorization: string };

  beforeAll(async () => {
    const profile = { diet: "veg", allergens: ["peanut"], city: "Bengaluru", budget: 500 };
    const { status, body } = await evalToken(profile);
    expect(status).toBe(200);
    expect(Object.keys(body)).toEqual(["token"]);
    bearer = { Authorization: `Bearer ${body.token}` };
  }, 30_000);

  test.each([
    [{ diet: "keto", city: "Pune" }],
    [{ diet: "veg", city: "Atlantis" }],
    [{ diet: "veg", city: "Pune", budget: -5 }],
    [{}],
  ])("the token endpoint refuses %j", async (profile) => {
    const { status, body } = await evalToken(profile);
    expect(status).toBe(400);
    expect(body.error.code).toBe("INVALID_INPUT");
  });

  test("a real MCP client can order with the token", async () => {
    const client = new Client({ name: "live-test", version: "1.0.0" });
    await client.connect(
      new StreamableHTTPClientTransport(new URL(`${site}/mcp`), {
        requestInit: { headers: bearer },
      }),
    );
    const call = async (name: string, args = {}) =>
      (await client.callTool({ name, arguments: args })).structuredContent as Record<
        string,
        unknown
      >;

    expect((await client.listTools()).tools).toHaveLength(11);
    await call("add_to_cart", { dish_id: "D0001" });
    const { confirmation_id } = await call("preview_order");
    const placed = await call("place_order", { confirmation_id });
    expect(placed).toMatchObject({ outcome: "placed", order: { status: "PLACED", total: 343 } });
    const { order_id } = placed.order as { order_id: string };
    expect(await call("cancel_order", { order_id })).toMatchObject({ status: "CANCELLED" });
    await client.close();
  }, 30_000);

  test.each([{}, { Accept: "*/*" }, { Accept: "application/json" }])(
    "a small script gets plain JSON from /mcp with %j",
    async (accept) => {
      const ask = (method: string, params: object) =>
        http("/mcp", {
          method: "POST",
          headers: { ...bearer, ...accept },
          body: { jsonrpc: "2.0", id: 1, method, params },
        });
      const { status, body } = await ask("tools/list", {});
      expect(status).toBe(200);
      expect(body.result.tools).toHaveLength(11);
      const cart = await ask("tools/call", { name: "view_cart", arguments: {} });
      expect(cart.body.result.structuredContent.address).toContain("Bengaluru");
    },
  );

  test("MCP and REST answer 401 without a token", async () => {
    const list = { jsonrpc: "2.0", id: 1, method: "tools/list" };
    const mcp = await http("/mcp", { method: "POST", body: list });
    expect(mcp.status).toBe(401);
    expect(mcp.headers.get("www-authenticate")).toMatch(/^Bearer/);
    expect((await http("/api/cart")).status).toBe(401);
    const wrong = { headers: { Authorization: "Bearer twg_nope" } };
    expect((await http("/api/cart", wrong)).status).toBe(401);
  });

  test("REST covers search, menu, cart and orders", async () => {
    const search = await http("/api/restaurants?veg=true&max_price=300&min_spice=4&limit=2", {
      headers: bearer,
    });
    expect(search.body.restaurants).toHaveLength(2);
    expect((await http("/api/restaurants?max_price=cheap", { headers: bearer })).status).toBe(400);

    const [restaurant] = search.body.restaurants;
    const menu = await http(`/api/restaurants/${restaurant.restaurant_id}/menu`, {
      headers: bearer,
    });
    expect(menu.body.dishes).toHaveLength(25);
    expect((await http("/api/restaurants/R999/menu", { headers: bearer })).status).toBe(404);

    const { dish_id } = restaurant.dishes[0];
    const post = (path: string, body: unknown) =>
      http(path, { method: "POST", headers: bearer, body });
    await post("/api/cart/items", { dish_id, replace_cart: true });
    const edited = await http(`/api/cart/items/${dish_id}`, {
      method: "PATCH",
      headers: bearer,
      body: { quantity: 1 },
    });
    expect(edited.body.items[0].quantity).toBe(1);
    const preview = await post("/api/orders/preview", {});
    const placed = await post("/api/orders", { confirmation_id: preview.body.confirmation_id });
    expect(placed.body.outcome).toBe("placed");
    const order = `/api/orders/${placed.body.order.order_id}`;
    expect((await http(order, { headers: bearer })).body.status).toBe("PLACED");
    // A client that lost the first answer asks again and gets the same one.
    for (const attempt of ["first", "again"]) {
      const { status, body } = await post(`${order}/cancel`, {});
      expect([attempt, status, body.status]).toEqual([attempt, 200, "CANCELLED"]);
    }
  }, 30_000);

  test("sign up, log in, save a profile and manage tokens", async () => {
    const login = { email: `${randomUUID()}@test.invalid`, password: randomUUID() };
    const signUp = await http("/api/auth/sign-up/email", {
      method: "POST",
      body: { ...login, name: "Live test" },
    });
    expect(signUp.status).toBe(200);
    const wrong = await http("/api/auth/sign-in/email", {
      method: "POST",
      body: { ...login, password: "not-the-password" },
    });
    expect(wrong.status).toBe(401);

    const signIn = await http("/api/auth/sign-in/email", { method: "POST", body: login });
    const [cookie = ""] = signIn.headers.getSetCookie();
    expect(cookie).toMatch(/HttpOnly/i);
    const headers = { Cookie: cookie.split(";")[0] ?? "" };

    expect((await http("/api/cart", { headers })).body.error.code).toBe("PROFILE_REQUIRED");
    const profile = { diet: "jain", allergens: ["nuts"], city: "Mumbai", address: "12 Hill Road" };
    const saved = await http("/api/profile", { method: "PUT", headers, body: profile });
    expect(saved.body).toMatchObject(profile);

    const issued = await http("/api/tokens", { method: "POST", headers, body: { name: "Cursor" } });
    const mine = { headers: { Authorization: `Bearer ${issued.body.token}` } };
    expect((await http("/api/cart", mine)).status).toBe(200);
    // A leaked token must not outlive its removal or send food somewhere else.
    const again = await http("/api/tokens", { method: "POST", ...mine, body: { name: "More" } });
    expect(again.status).toBe(401);
    expect((await http("/api/profile", { method: "PUT", ...mine, body: profile })).status).toBe(
      401,
    );
    const listed = await http("/api/tokens", { headers });
    expect(JSON.stringify(listed.body)).not.toContain(issued.body.token);
    await http(`/api/tokens/${issued.body.id}`, { method: "DELETE", headers });
    expect((await http("/api/cart", mine)).status).toBe(401);
  }, 30_000);
});

import { randomUUID } from "node:crypto";
import { schema } from "@twiggy/database";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { newUser, startTwiggy, type Twiggy } from "../../../tests/contract/harness.ts";
import config from "../next.config.ts";
import { citiesWith } from "../src/server/cities.ts";
import { withinLimit } from "../src/server/rate-limit.ts";

const SITE = "https://twiggy.test";

let twiggy: Twiggy;
beforeAll(async () => {
  // The library limits logins only in production, and reads that when it is imported.
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("BETTER_AUTH_SECRET", randomUUID() + randomUUID());
  vi.stubEnv("BETTER_AUTH_URL", SITE);
  twiggy = await startTwiggy();
}, 60_000);
afterAll(async () => {
  vi.unstubAllEnvs();
  await twiggy.close();
});

/** Two server instances share the database and nothing else. */
async function instance() {
  const { createAuth } = await import("../src/server/auth.ts");
  const auth = createAuth(twiggy.db);
  return (path: string, body: object, address: string) =>
    auth.handler(
      new Request(`${SITE}/api/auth/${path}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: SITE,
          "X-Forwarded-For": address,
        },
        body: JSON.stringify(body),
      }),
    );
}
const login = () => ({ email: `${randomUUID()}@test.invalid`, password: randomUUID() });

test("a demo signs in a fresh customer with a usual and no pending cart", async () => {
  const { startDemo } = await import("../src/server/demo.ts");
  const { createAuth } = await import("../src/server/auth.ts");
  const { db, commerce } = twiggy;
  const auth = createAuth(db);
  const start = (origin: string) =>
    startDemo(
      new Request(`${SITE}/login/demo`, {
        method: "POST",
        headers: { origin, "x-forwarded-for": "203.0.113.20" },
      }),
      db,
      auth,
    );
  expect((await start("https://other.test")).status).toBe(403);
  const users = new Set<string>();
  for (let i = 0; i < 2; i++) {
    const result = await start(SITE);
    expect(result.status).toBe(204);
    const cookies = result.headers.getSetCookie();
    expect(cookies.join()).toMatch(/HttpOnly/i);
    const cookie = cookies.map((value) => value.split(";")[0]).join("; ");
    const session = await auth.api.getSession({ headers: new Headers({ cookie }) });
    if (!session) throw new Error("Missing session");
    const id = session.user.id;
    users.add(id);
    expect(await commerce.getProfile(id)).toMatchObject({
      city: "Bengaluru",
      diet: "veg",
      allergens: ["peanut"],
      budget: 500,
    });
    expect((await commerce.viewCart(id)).items).toEqual([]);
    const { orders } = await commerce.listOrders(id);
    expect(orders.map((order) => order.status)).toEqual(["DELIVERED", "DELIVERED"]);
    expect(orders[0]?.items).toEqual(orders[1]?.items);
    expect(orders[0]?.items).toHaveLength(1);
    expect(orders[0]?.placed_at).not.toEqual(orders[1]?.placed_at);
  }
  expect(users.size).toBe(2);

  const key = "eval-token:203.0.113.20";
  const [limit] = await db.select().from(schema.rateLimits).where(eq(schema.rateLimits.key, key));
  expect(limit?.count).toBe(2);
  expect(limit?.resetsAt.getTime()).toBeGreaterThan(Date.now() + 59 * 60_000);
  await db.update(schema.rateLimits).set({ count: 1_000 }).where(eq(schema.rateLimits.key, key));
  expect((await start(SITE)).status).toBe(429);
});

test("no other site can show our pages in a frame, and only we may use the microphone", async () => {
  const [everywhere] = await config.headers();
  const sent = Object.fromEntries(everywhere?.headers.map(({ key, value }) => [key, value]) ?? []);
  expect(everywhere?.source).toBe("/:path*");
  expect(sent["Content-Security-Policy"]).toContain("frame-ancestors 'none'");
  expect(sent["Permissions-Policy"]).toContain("microphone=(self)");
});

test("a batch uses up the limit as fast as single requests", async () => {
  const limit = { limit: 5, windowMs: 60_000 };
  const send = (messages: number) => withinLimit(twiggy.db, "changes:batch", limit, messages);
  expect([await send(3), await send(2), await send(1)]).toEqual([true, true, false]);
  expect(await withinLimit(twiggy.db, "changes:big-batch", limit, 100)).toBe(false);
});

test("a huge name is cut before it reaches the database", async () => {
  const send = await instance();
  const user = login();
  const huge = { ...user, name: "n".repeat(1_000_000), image: "i".repeat(1_000_000) };
  expect((await send("sign-up/email", huge, "203.0.113.1")).status).toBe(200);
  const [saved] = await twiggy.db
    .select()
    .from(schema.user)
    .where(eq(schema.user.email, user.email));
  expect(saved?.name).toHaveLength(80);
  expect(saved?.image).toBeNull();
});

test("guessing a password is stopped over all server instances together", async () => {
  const instances = await Promise.all([instance(), instance()]);
  const wrong = login();
  const statuses: number[] = [];
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const send = instances[attempt % 2];
    if (send) statuses.push((await send("sign-in/email", wrong, "203.0.113.2")).status);
  }
  expect(statuses).toEqual([...Array(8).fill(401), 429, 429]);
  expect((await instances[0]("sign-in/email", wrong, "203.0.113.3")).status).toBe(401);
});

test("an empty search names only cities that have the food, for this diet and these allergies", async () => {
  const { commerce } = twiggy;
  const cities = async (query: string, profile: object = {}) => {
    const { token } = await newUser(commerce, { diet: "veg", ...profile });
    const { userId } = (await commerce.resolveAccessToken(token)) ?? { userId: "" };
    const result = await commerce.searchRestaurants(userId, { query, limit: 20 });
    return citiesWith(commerce, userId, query, result);
  };
  expect(await cities("biryani")).toEqual(["Mumbai", "Hyderabad", "Chennai"]);
  expect(await cities("masala dosa")).toEqual([]);
  expect(await cities("sushi")).toEqual([]);
  // Prawns are on the menu in other cities, but not for this customer.
  expect(await cities("prawn curry")).toEqual([]);
  expect(await cities("prawn curry", { diet: "nonveg" })).not.toEqual([]);
  expect(await cities("prawn curry", { diet: "nonveg", allergens: ["shellfish"] })).toEqual([]);
});

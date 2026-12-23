import { randomUUID } from "node:crypto";
import { schema } from "@twiggy/database";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { startTwiggy, type Twiggy } from "../../../tests/contract/harness.ts";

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

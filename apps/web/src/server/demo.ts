import { randomUUID } from "node:crypto";
import { createCommerce } from "@twiggy/commerce";
import type { Database } from "@twiggy/database";
import type { Auth } from "./auth";
import { problem, tooManyTestUsers } from "./http";
import { mayCreateTestUser } from "./rate-limit";

const PROFILE = { city: "Bengaluru", diet: "veg", allergens: ["peanut"], budget: 500 } as const;
const USUAL = "D0001";
const DAYS_AGO = [7, 2];
const DAY_MS = 24 * 60 * 60 * 1_000;

/**
 * Logs in as a new customer of one's own, with two earlier orders so that "my usual" works. The
 * password is random and nobody sees it.
 */
export async function startDemo(request: Request, db: Database, auth: Auth): Promise<Response> {
  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return problem(403, "FORBIDDEN", "Start the demo from Twiggy.");
  }
  if (!(await mayCreateTestUser(db, request))) return tooManyTestUsers();

  const { headers, response } = await auth.api.signUpEmail({
    body: { name: "Demo", email: `${randomUUID()}@demo.invalid`, password: randomUUID() },
    returnHeaders: true,
  });
  const userId = response.user.id;
  await db.transaction(async (tx) => {
    const { allergens } = PROFILE;
    await createCommerce(tx).saveProfile(userId, { ...PROFILE, allergens: [...allergens] });
    for (const days of DAYS_AGO) {
      // The same checkout as everybody's, with a clock that stands in the past.
      const then = new Date(Date.now() - days * DAY_MS);
      const shop = createCommerce(tx, () => then);
      await shop.addToCart(userId, { dish_id: USUAL, quantity: 1, replace_cart: false });
      const { confirmation_id } = await shop.previewOrder(userId, {});
      await shop.placeOrder(userId, confirmation_id);
    }
  });

  const loggedIn = new Response(null, { status: 204 });
  for (const cookie of headers.getSetCookie()) loggedIn.headers.append("set-cookie", cookie);
  return loggedIn;
}

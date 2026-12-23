import { profileInput } from "@twiggy/core";
import { problem, readBody, respond } from "@/server/http";
import { withinLimit } from "@/server/rate-limit";
import { services } from "@/server/services";

const LIMIT = { limit: 200, windowMs: 60 * 60 * 1_000 };

/** Creates a fresh user with the given profile and returns a bearer token for /mcp. */
export const POST = (request: Request) =>
  respond(async () => {
    const profile = await readBody(request, profileInput);
    const { commerce, db } = await services();
    const address = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
    if (!(await withinLimit(db, `eval-token:${address}`, LIMIT))) {
      return problem(429, "RATE_LIMITED", "Too many test users. Try again in an hour.");
    }
    const { token } = await commerce.createEvalUser(profile);
    return { token };
  });

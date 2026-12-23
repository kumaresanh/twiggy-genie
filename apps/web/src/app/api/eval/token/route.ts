import { profileInput } from "@twiggy/core";
import { readBody, respond, tooManyTestUsers } from "@/server/http";
import { mayCreateTestUser } from "@/server/rate-limit";
import { services } from "@/server/services";

/** Creates a fresh user with the given profile and returns a bearer token for /mcp. */
export const POST = (request: Request) =>
  respond(async () => {
    const profile = await readBody(request, profileInput);
    const { commerce, db } = await services();
    if (!(await mayCreateTestUser(db, request))) return tooManyTestUsers();
    const { token } = await commerce.createEvalUser(profile);
    return { token };
  });

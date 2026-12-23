import type { Commerce } from "@twiggy/commerce";
import { DomainError } from "@twiggy/core";
import { z } from "zod";
import { isDomainError } from "./domain-error";
import { CHANGES, withinLimit } from "./rate-limit";
import { services } from "./services";

function statusOf({ code }: DomainError): number {
  if (code.endsWith("_NOT_FOUND")) return 404;
  return code.startsWith("INVALID_") ? 400 : 409;
}

export function problem(status: number, code: string, message: string): Response {
  return Response.json({ error: { code, message } }, { status });
}

/** Runs a handler and turns its result or error into JSON. */
export async function respond(run: () => Promise<unknown>): Promise<Response> {
  try {
    const result = await run();
    return result instanceof Response ? result : Response.json(result ?? { ok: true });
  } catch (error) {
    if (isDomainError(error)) return problem(statusOf(error), error.code, error.message);
    if (error instanceof z.ZodError) return problem(400, "INVALID_INPUT", z.prettifyError(error));
    console.error("Request failed:", error);
    return problem(500, "INTERNAL", "Something went wrong. Please try again.");
  }
}

export async function readBody<Schema extends z.ZodType>(
  request: Request,
  schema: Schema,
): Promise<z.output<Schema>> {
  const body = await request.json().catch(() => {
    throw new DomainError("INVALID_INPUT", "Send a JSON body.");
  });
  return schema.parse(body);
}

interface RouteOptions {
  /** Only a login counts, so a leaked token cannot create more tokens or change the address. */
  loginOnly?: boolean;
}

/** The web app sends a login cookie. Scripts can send the same bearer token they use for MCP. */
async function userIdOf(request: Request, { loginOnly }: RouteOptions): Promise<string | null> {
  const { auth, commerce } = await services();
  const bearer = /^Bearer (\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  if (bearer && !loginOnly) return (await commerce.resolveAccessToken(bearer))?.userId ?? null;
  const session = await auth.api.getSession({ headers: request.headers });
  return session?.user.id ?? null;
}

interface UserRequest<Params> {
  request: Request;
  params: Params;
  userId: string;
  commerce: Commerce;
}

/** A route for one signed-in user. */
export function userRoute<Params = unknown>(
  handler: (context: UserRequest<Params>) => Promise<unknown>,
  options: RouteOptions = {},
) {
  return (request: Request, { params }: { params: Promise<Params> }) =>
    respond(async () => {
      const userId = await userIdOf(request, options);
      if (!userId) {
        const how = options.loginOnly ? "Log in first." : "Log in, or send a bearer token.";
        return problem(401, "UNAUTHENTICATED", how);
      }
      const { commerce, db } = await services();
      const mayGoOn =
        request.method === "GET" || (await withinLimit(db, `changes:${userId}`, CHANGES));
      if (!mayGoOn) return problem(429, "RATE_LIMITED", "Too many changes. Wait a minute.");
      return handler({ request, params: await params, userId, commerce });
    });
}

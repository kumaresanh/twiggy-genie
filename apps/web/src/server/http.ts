import { type Access, CART_ONLY, type Commerce, commerceFor } from "@twiggy/commerce";
import { DomainError, rejectNul } from "@twiggy/core";
import { z } from "zod";
import { isDomainError } from "./domain-error";
import { CHANGES, withinLimit } from "./rate-limit";
import { services } from "./services";

function statusOf({ code }: DomainError): number {
  if (code === "ORDERING_DISABLED" || code === "OVER_SPENDING_LIMIT") return 403;
  if (code.endsWith("_NOT_FOUND")) return 404;
  return code.startsWith("INVALID_") ? 400 : 409;
}

export function problem(
  status: number,
  code: string,
  message: string,
  extra?: { order_id?: string | undefined; details?: string },
): Response {
  return Response.json({ error: { code, message, ...extra } }, { status });
}

export const tooManyTestUsers = () =>
  problem(429, "RATE_LIMITED", "Too many test users. Try again in an hour.");

/** Runs a handler and turns its result or error into JSON. */
export async function respond(run: () => Promise<unknown>): Promise<Response> {
  try {
    const result = await run();
    return result instanceof Response ? result : Response.json(result ?? { ok: true });
  } catch (error) {
    if (isDomainError(error))
      return problem(statusOf(error), error.code, error.message, { order_id: error.orderId });
    if (error instanceof z.ZodError) {
      const message = [...new Set(error.issues.map((issue) => issue.message))].join(" ");
      // The pages show the message. The details name the field, for whoever writes a script.
      return problem(400, "INVALID_INPUT", message, { details: z.prettifyError(error) });
    }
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
  rejectNul(body);
  return schema.parse(body);
}

interface RouteOptions {
  /** Only a login counts, so a leaked token cannot create more tokens or change the address. */
  loginOnly?: boolean;
  requiresOrdering?: boolean;
}

/** The web app sends a login cookie. Scripts can send the same bearer token they use for MCP. */
async function senderOf(
  request: Request,
  { loginOnly }: RouteOptions,
): Promise<{ userId: string; access: Access } | null> {
  const { auth, commerce } = await services();
  const bearer = /^Bearer (\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  if (bearer && !loginOnly) return commerce.resolveAccessToken(bearer);
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return null;
  return { userId: session.user.id, access: { via: "website", canOrder: true, token: null } };
}

interface UserRequest<Params> {
  request: Request;
  params: Params;
  userId: string;
  access: Access;
  commerce: Commerce;
}

/** A route for one signed-in user. */
export function userRoute<Params = unknown>(
  handler: (context: UserRequest<Params>) => Promise<unknown>,
  options: RouteOptions = {},
) {
  return (request: Request, { params }: { params: Promise<Params> }) =>
    respond(async () => {
      const sender = await senderOf(request, options);
      if (!sender) {
        const how = options.loginOnly ? "Log in first." : "Log in, or send a bearer token.";
        return problem(401, "UNAUTHENTICATED", how);
      }
      const { userId, access } = sender;
      if (options.requiresOrdering && !access.canOrder)
        return problem(403, "ORDERING_DISABLED", CART_ONLY);
      const { commerce, db } = await services();
      const mayGoOn =
        request.method === "GET" || (await withinLimit(db, `changes:${userId}`, CHANGES));
      if (!mayGoOn) return problem(429, "RATE_LIMITED", "Too many changes. Wait a minute.");
      const routeParams = await params;
      rejectNul(routeParams);
      return handler({
        request,
        params: routeParams,
        userId,
        access,
        commerce: commerceFor(commerce, access),
      });
    });
}

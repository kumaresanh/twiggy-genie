import type { Commerce } from "@twiggy/commerce";
import { DomainError } from "@twiggy/core";
import { z } from "zod";
import { isDomainError } from "./domain-error";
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

/** The web app sends a login cookie. Scripts can send the same bearer token they use for MCP. */
async function userIdOf(request: Request): Promise<string | null> {
  const { auth, commerce } = await services();
  const bearer = /^Bearer (\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  if (bearer) return (await commerce.resolveAccessToken(bearer))?.userId ?? null;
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
) {
  return (request: Request, { params }: { params: Promise<Params> }) =>
    respond(async () => {
      const userId = await userIdOf(request);
      if (!userId) return problem(401, "UNAUTHENTICATED", "Log in, or send a bearer token.");
      const { commerce } = await services();
      return handler({ request, params: await params, userId, commerce });
    });
}

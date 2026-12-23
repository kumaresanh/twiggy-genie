import { z } from "zod";
import { readBody, userRoute } from "@/server/http";

const body = z.object({ name: z.string().trim().min(1).max(60) });

const loginOnly = { loginOnly: true };

export const GET = userRoute(
  async ({ commerce, userId }) => ({ tokens: await commerce.listAccessTokens(userId) }),
  loginOnly,
);

export const POST = userRoute(
  async ({ commerce, userId, request }) =>
    commerce.issueAccessToken(userId, (await readBody(request, body)).name),
  loginOnly,
);

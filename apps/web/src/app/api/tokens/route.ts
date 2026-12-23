import { z } from "zod";
import { readBody, userRoute } from "@/server/http";

const body = z.object({
  name: z.string().trim().min(1).max(60),
  can_order: z.boolean().optional(),
});

const loginOnly = { loginOnly: true };

export const GET = userRoute(
  async ({ commerce, userId }) => ({ tokens: await commerce.listAccessTokens(userId) }),
  loginOnly,
);

export const POST = userRoute(async ({ commerce, userId, request }) => {
  const { name, can_order } = await readBody(request, body);
  return commerce.issueAccessToken(userId, name, can_order);
}, loginOnly);

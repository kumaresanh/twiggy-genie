import { z } from "zod";
import { readBody, userRoute } from "@/server/http";

const body = z.object({
  name: z.string().trim().min(1, "Give the token a name.").max(60),
  can_order: z.boolean().optional(),
  spending_limit: z.int().min(1).max(1_000_000).nullish(),
});

const loginOnly = { loginOnly: true };

export const GET = userRoute(
  async ({ commerce, userId }) => ({ tokens: await commerce.listAccessTokens(userId) }),
  loginOnly,
);

export const POST = userRoute(async ({ commerce, userId, request }) => {
  const { name, can_order: canOrder, spending_limit } = await readBody(request, body);
  return commerce.issueAccessToken(userId, name, { canOrder, spendingLimit: spending_limit });
}, loginOnly);

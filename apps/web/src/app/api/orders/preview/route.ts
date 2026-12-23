import { previewInput } from "@twiggy/core";
import { readBody, userRoute } from "@/server/http";

export const POST = userRoute(async ({ commerce, userId, request }) =>
  commerce.previewOrder(userId, await readBody(request, previewInput)),
);

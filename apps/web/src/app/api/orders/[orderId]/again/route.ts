import { z } from "zod";
import { readBody, userRoute } from "@/server/http";

export const POST = userRoute<{ orderId: string }>(
  async ({ commerce, userId, request, params }) => {
    const { replace } = await readBody(request, z.object({ replace: z.boolean() }));
    return commerce.orderAgain(userId, params.orderId, replace);
  },
);

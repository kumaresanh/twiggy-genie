import { userRoute } from "@/server/http";

export const GET = userRoute<{ restaurantId: string }>(({ commerce, userId, params }) =>
  commerce.getMenu(userId, params.restaurantId),
);

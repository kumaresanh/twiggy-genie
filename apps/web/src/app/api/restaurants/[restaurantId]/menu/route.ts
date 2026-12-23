import { menuInput } from "@twiggy/core";
import { userRoute } from "@/server/http";

export const GET = userRoute<{ restaurantId: string }>(({ commerce, userId, params }) =>
  commerce.getMenu(userId, menuInput.shape.restaurant_id.parse(params.restaurantId)),
);

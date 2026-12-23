import { userRoute } from "@/server/http";

export const GET = userRoute(({ commerce, userId }) => commerce.viewCart(userId));

import { userRoute } from "@/server/http";

export const POST = userRoute(({ commerce, userId }) => commerce.shareCart(userId));
/** The host stops the group, and a friend leaves it. */
export const DELETE = userRoute(({ commerce, userId }) => commerce.leaveGroup(userId));

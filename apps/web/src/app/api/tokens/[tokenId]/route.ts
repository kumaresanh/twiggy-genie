import { userRoute } from "@/server/http";

export const DELETE = userRoute<{ tokenId: string }>(
  ({ commerce, userId, params }) => commerce.revokeAccessToken(userId, params.tokenId),
  { loginOnly: true },
);

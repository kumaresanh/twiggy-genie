import { profileInput } from "@twiggy/core";
import { readBody, userRoute } from "@/server/http";

export const GET = userRoute(({ commerce, userId }) => commerce.getProfile(userId));

export const PUT = userRoute(
  async ({ commerce, userId, request }) => {
    await commerce.saveProfile(userId, await readBody(request, profileInput));
    return commerce.getProfile(userId);
  },
  { loginOnly: true },
);

import { joinGroupInput } from "@twiggy/core";
import { readBody, userRoute } from "@/server/http";

type Params = { groupId: string };

export const GET = userRoute<Params>(({ commerce, userId, params }) =>
  commerce.viewGroup(userId, params.groupId),
);

export const POST = userRoute<Params>(async ({ commerce, userId, params, request }) => {
  await commerce.joinGroup(userId, params.groupId, await readBody(request, joinGroupInput));
  return commerce.viewGroup(userId, params.groupId);
});

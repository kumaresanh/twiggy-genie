import { rejectNul, searchInput } from "@twiggy/core";
import { z } from "zod";
import { userRoute } from "@/server/http";

const veg = z
  .stringbool({
    truthy: ["true", "1", "yes", "on"],
    falsy: ["false", "0", "no", "off"],
  })
  .array()
  .max(1, "Send veg only once.");

export const GET = userRoute(({ commerce, userId, request }) => {
  const params = new URL(request.url).searchParams;
  rejectNul([...params]);
  const input: Record<string, unknown> = Object.fromEntries(params);
  if (params.has("veg")) input.veg = veg.parse(params.getAll("veg"))[0];
  input.exclude_allergens = params.getAll("exclude_allergens");
  return commerce.searchRestaurants(userId, searchInput.parse(input));
});

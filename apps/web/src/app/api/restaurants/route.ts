import { searchInput } from "@twiggy/core";
import { userRoute } from "@/server/http";

const TEXT = new Set(["query", "cuisine", "diet"]);

/** Query strings hold only text, so numbers and booleans are read back before validation. */
function readSearch(params: URLSearchParams) {
  const input: Record<string, unknown> = {};
  for (const [name, value] of params) {
    if (name === "veg") input[name] = value === "true";
    else if (name !== "exclude_allergens") input[name] = TEXT.has(name) ? value : Number(value);
  }
  return searchInput.parse({ ...input, exclude_allergens: params.getAll("exclude_allergens") });
}

export const GET = userRoute(({ commerce, userId, request }) =>
  commerce.searchRestaurants(userId, readSearch(new URL(request.url).searchParams)),
);

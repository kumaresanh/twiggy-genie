import { z } from "zod";
import { CITY_CENTRES, parseCity } from "../delivery/cities.ts";
import { isDeliverable } from "../delivery/eta.ts";
import { parseDiet } from "../dietary/diet.ts";

/** Reads free text with a parser that returns null for anything it does not know. */
function parsedBy<T>(parse: (input: string) => T | null, message: string) {
  return z.string().transform((input, context) => {
    const value = parse(input);
    if (value !== null) return value;
    context.addIssue({ code: "custom", message });
    return z.NEVER;
  });
}

/** Used for sign-up, profile edits and the evaluation token endpoint. */
export const profileInput = z
  .object({
    diet: parsedBy(parseDiet, "Use veg, jain, eggetarian or nonveg."),
    allergens: z
      .array(z.string().trim().min(1).max(40, "Write each allergy in 40 letters or fewer."))
      .max(20, "Twiggy can check up to 20 allergies.")
      .default([]),
    city: parsedBy(parseCity, `We deliver in ${Object.keys(CITY_CENTRES).join(", ")}.`),
    budget: z.number().positive().max(100_000).nullish(),
    address: z.string().trim().min(5, "Enter your full delivery address.").max(200).nullish(),
    location: z.object({ lat: z.number(), lng: z.number() }).nullish(),
  })
  .refine(({ city, location }) => !location || isDeliverable(location, CITY_CENTRES[city]), {
    path: ["location"],
    message: "This location is outside the chosen city.",
  });

export type ProfileInput = z.infer<typeof profileInput>;

import { CITY_CENTRES, type ProfileInput } from "@twiggy/core";
import { type Database, schema } from "@twiggy/database";

export async function saveProfile(db: Database, userId: string, input: ProfileInput) {
  const { lat, lng } = input.location ?? CITY_CENTRES[input.city];
  const values = {
    diet: input.diet,
    allergens: input.allergens,
    city: input.city,
    address: input.address ?? null,
    budget: input.budget ? Math.floor(input.budget) : null,
    lat,
    lng,
  };
  await db
    .insert(schema.profiles)
    .values({ userId, ...values })
    .onConflictDoUpdate({ target: schema.profiles.userId, set: values });
}

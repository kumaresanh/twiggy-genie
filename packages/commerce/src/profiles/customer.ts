import {
  CITY_CENTRES,
  type City,
  type Coordinates,
  type Diet,
  DomainError,
  parseAllergens,
  type Restrictions,
  stricterDiet,
  type TighterRestrictions,
} from "@twiggy/core";
import { type Database, schema } from "@twiggy/database";
import { eq } from "drizzle-orm";

/** A profile with the defaults filled in. */
export interface Customer {
  userId: string;
  city: City;
  address: string;
  location: Coordinates;
  diet: Diet;
  allergens: string[];
  budget: number | null;
}

export type Reader = string | { guest: City };
type BrowserProfile = Omit<Customer, "userId">;

export function catalogCustomer(db: Database, reader: Reader): BrowserProfile | Promise<Customer> {
  if (typeof reader === "string") return loadCustomer(db, reader);
  const city = reader.guest;
  return {
    city,
    address: city,
    location: CITY_CENTRES[city],
    diet: "nonveg",
    allergens: [],
    budget: null,
  };
}

export async function loadCustomer(db: Database, userId: string): Promise<Customer> {
  const [profile] = await db
    .select()
    .from(schema.profiles)
    .where(eq(schema.profiles.userId, userId));
  if (!profile) {
    throw new DomainError("PROFILE_REQUIRED", "Save your city, diet and allergens first.");
  }
  const { city, diet, allergens, budget, lat, lng } = profile;
  const address = profile.address ?? `${city} city centre`;
  return { userId, city, address, location: { lat, lng }, diet, allergens, budget };
}

/** The saved profile plus any extra limits from this request. Limits only ever add up. */
export function restrictionsFor(
  customer: BrowserProfile,
  { diet, exclude_allergens = [] }: TighterRestrictions = {},
): Restrictions {
  return {
    diet: diet ? stricterDiet(diet, customer.diet) : customer.diet,
    allergens: parseAllergens([...customer.allergens, ...exclude_allergens]),
  };
}

/** Be honest about allergens the menu data does not label. */
export function verificationNotes({ allergens }: Restrictions): string[] {
  const unlabelled = [
    ...allergens.unverified,
    ...allergens.known.filter((allergen) => allergen === "fish"),
  ];
  if (unlabelled.length === 0) return [];
  return [
    `Menus do not label ${unlabelled.join(", ")}. Only dish names were checked, so tell the user to confirm with the restaurant.`,
  ];
}

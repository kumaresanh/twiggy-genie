import {
  CITY_CENTRES,
  type City,
  type Coordinates,
  type Diet,
  DomainError,
  NO_LABEL,
  parseAllergens,
  personName,
  type Restrictions,
  stricterDiet,
  type TighterRestrictions,
} from "@twiggy/core";
import { type Database, schema } from "@twiggy/database";
import { eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

/** A profile with the defaults filled in. */
export interface Customer {
  userId: string;
  city: City;
  address: string;
  location: Coordinates;
  diet: Diet;
  allergens: string[];
  budget: number | null;
  /** Set for a friend in a group order. Then the address is the host's. */
  group: { id: string; restaurantId: string | null; host: string } | null;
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
    group: null,
  };
}

/** The customer as they order now: a friend in a group order gets the food at the host's address. */
export async function loadCustomer(db: Database, userId: string): Promise<Customer> {
  const profile = await loadProfile(db, userId);
  const { carts, user } = schema;
  const hosts = alias(carts, "hosts");
  const [found] = await db
    .select({ host: hosts, name: user.name })
    .from(carts)
    .innerJoin(hosts, eq(hosts.id, carts.hostCartId))
    .innerJoin(user, eq(user.id, hosts.userId))
    .where(eq(carts.userId, userId));
  if (!found) return profile;
  const { city, location } = await loadProfile(db, found.host.userId);
  const host = hostName(found.name);
  const { shareId, restaurantId } = found.host;
  const group = { id: shareId ?? "", restaurantId, host };
  return { ...profile, city, location, address: `${host}’s address`, group };
}

export const hostName = (name: string) => personName(name) || "Your friend";

export async function loadProfile(db: Database, userId: string): Promise<Customer> {
  const [profile] = await db
    .select()
    .from(schema.profiles)
    .where(eq(schema.profiles.userId, userId));
  if (!profile) {
    throw new DomainError("PROFILE_REQUIRED", "Save your city, diet and allergens first.");
  }
  const { city, diet, allergens, budget, lat, lng } = profile;
  const address = profile.address ?? `${city} city centre`;
  return { userId, city, address, location: { lat, lng }, diet, allergens, budget, group: null };
}

/** The saved profile plus any extra limits from this request. Limits only ever add up. */
export function restrictionsFor(
  customer: Pick<Customer, "diet" | "allergens">,
  { diet, exclude_allergens = [] }: TighterRestrictions = {},
): Restrictions {
  return {
    diet: diet ? stricterDiet(diet, customer.diet) : customer.diet,
    allergens: parseAllergens([...customer.allergens, ...exclude_allergens]),
  };
}

/** Be honest about words that no label covers. */
export function verificationNotes({ allergens }: Restrictions): string[] {
  const unlabelled = [
    ...allergens.unverified,
    ...allergens.known.filter((allergen) => allergen === "fish"),
  ];
  if (unlabelled.length === 0) return [];
  return [
    `${NO_LABEL} ${unlabelled.join(", ")}. Only dish names were checked, so please confirm with the restaurant.`,
  ];
}

import type { Commerce } from "@twiggy/commerce";
import { type Dish, NO_LABEL, type SearchView } from "@twiggy/core";
import { ShieldCheck, Star } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { DishArt } from "@/components/ui/dish-art";
import { baseName, price, spice } from "@/components/ui/food";
import { Add } from "@/features/cart/cart";
import { whyEmpty } from "./groups";

export type Listing = Awaited<ReturnType<Commerce["listRestaurants"]>>[number];
export const cuisines: Record<string, [string, string]> = {
  "South Indian": ["#e4f0df", "Masala Dosa"],
  Chinese: ["#fbe3dc", "Veg Hakka Noodles"],
  "Street Food": ["#fff0cc", "Pav Bhaji"],
  Healthy: ["#e6f2d8", "Quinoa Salad"],
  "North Indian": ["#fce6d3", "Paneer Butter Masala"],
  Seafood: ["#dcebf3", "Prawn Curry"],
  Biryani: ["#ffebc2", "Veg Dum Biryani"],
  Desserts: ["#f6e1ee", "Gulab Jamun"],
};
export function tint(cuisine: string) {
  return { background: cuisines[cuisine]?.[0] ?? "var(--color-mist)" };
}

export function Mark({ kind }: { kind: Dish["veg_type"] }) {
  const label = { veg: "Vegetarian", nonveg: "Non-vegetarian", egg: "Contains egg" }[kind];
  return <span className={`mark ${kind}`} role="img" aria-label={label} title={label} />;
}

export function Allergens({ values }: { values: string[] }) {
  if (!values.length) return null;
  return <span className="fine block">Contains {values.join(", ").replaceAll("_", " ")}</span>;
}

export function Rating({ value }: { value: number }) {
  return (
    <span className="rating">
      <Star fill="currentColor" />
      <span className="sr-only">Rating </span>
      {value.toFixed(1)}
    </span>
  );
}

export function Plates({ place, tag = false }: { place: Listing; tag?: boolean }) {
  const names = [...new Set(place.names.map(baseName))].slice(0, 3);
  return (
    <div className="plates" style={tint(place.cuisine)}>
      {names.map((name) => (
        <DishArt key={name} name={name} />
      ))}
      {tag && (
        <span className="absolute bottom-2.5 left-2.5 z-2 rounded-lg bg-white px-2.5 py-px text-sm font-semibold">
          {eta(place)}
        </span>
      )}
    </div>
  );
}

export function eta(place: Listing) {
  return !place.is_open
    ? "Closed today"
    : place.total
      ? `${place.fast} to ${place.slow} min`
      : "No dishes";
}

export function Restaurants({ places }: { places: Listing[] }) {
  return (
    <div className="places">
      {places.map((place) => (
        <Link
          className={place.is_open ? "card" : "card closed"}
          href={`/restaurant/${place.restaurant_id}`}
          key={place.restaurant_id}
        >
          <Plates place={place} tag />
          <div className="row mt-2.5">
            <h3 className="text-lg">{place.name}</h3>
            <Rating value={place.rating} />
          </div>
          <p className="text-muted">
            {place.cuisine}
            {place.total > 0 && `, from ${price(place.from)}`}
          </p>
          <p className="fit">
            <ShieldCheck />
            {place.fit} of {place.total} dishes fit you
          </p>
        </Link>
      ))}
    </div>
  );
}

export function Results({
  result,
  limit = 18,
  elsewhere,
}: {
  result: SearchView;
  limit?: number;
  /** Shown when nothing matches: where this food can be found. */
  elsewhere?: ReactNode;
}) {
  const isEmpty = result.match !== "exact";
  const hidden = isEmpty ? 0 : result.hidden_by_restrictions;
  const dishes = result.restaurants
    .flatMap((place) => place.dishes.map((dish) => ({ place, dish })))
    .slice(0, limit);
  return (
    <>
      {isEmpty && (
        <div className="notice">
          <b>{whyEmpty(result)}</b>
          {elsewhere}
          {dishes.length > 0 && <p>Here is other food that fits you.</p>}
        </div>
      )}
      {hidden > 0 && (
        <p className="fit my-3">
          <ShieldCheck />
          {hidden} {hidden === 1 ? "dish" : "dishes"} hidden by diet or allergies
        </p>
      )}
      <Notes notes={result.notes} />
      {dishes.length > 0 && (
        <div className="found">
          {dishes.map(({ place, dish }) => (
            <article key={dish.dish_id}>
              <Link
                className="rounded-[14px] p-[7px]"
                style={tint(place.cuisine)}
                href={`/restaurant/${place.restaurant_id}?dish=${dish.dish_id}`}
                aria-label={`About ${dish.name}`}
              >
                <DishArt name={dish.name} />
              </Link>
              <div>
                <b>
                  <Mark kind={dish.veg_type} /> {dish.name}
                </b>
                <Link className="block text-muted" href={`/restaurant/${place.restaurant_id}`}>
                  {place.name}
                </Link>
                <span className="block text-muted">
                  {dish.eta_minutes} min, {spice[dish.spice_level]?.toLowerCase()}
                </span>
                <Allergens values={dish.allergens} />
                <b className="money">{price(dish.price)}</b>
              </div>
              <Add dish={dish} />
            </article>
          ))}
        </div>
      )}
    </>
  );
}

export function Notes({ notes }: { notes: string[] }) {
  return notes
    .filter((note) => note.startsWith(NO_LABEL))
    .map((note) => (
      <p className="notice" key={note}>
        {note}
      </p>
    ));
}

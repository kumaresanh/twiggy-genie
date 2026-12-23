import type { Commerce } from "@twiggy/commerce";
import type { Dish, SearchView } from "@twiggy/core";
import { ShieldCheck, Star } from "lucide-react";
import Link from "next/link";
import { DishArt } from "@/components/ui/dish-art";
import { baseName, price, spice } from "@/components/ui/food";
import { Add } from "@/features/cart/cart";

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
export function eta(r: Listing) {
  return !r.is_open ? "Closed today" : r.total ? `${r.fast} to ${r.slow} min` : "No dishes";
}
export function Restaurants({ places }: { places: Listing[] }) {
  return (
    <div className="places">
      {places.map((r) => (
        <Link
          className={r.is_open ? "card" : "card closed"}
          href={`/restaurant/${r.restaurant_id}`}
          key={r.restaurant_id}
        >
          <Plates place={r} tag />
          <div className="row mt-2.5">
            <h3 className="text-lg">{r.name}</h3>
            <Rating value={r.rating} />
          </div>
          <p className="text-muted">
            {r.cuisine}
            {r.total > 0 && `, from ${price(r.from)}`}
          </p>
          <p className="fit">
            <ShieldCheck />
            {r.fit} of {r.total} dishes fit you
          </p>
        </Link>
      ))}
    </div>
  );
}
export function Results({ result, limit = 18 }: { result: SearchView; limit?: number }) {
  const hidden = result.hidden_by_restrictions;
  const dishes = result.restaurants.flatMap((r) => r.dishes.map((d) => ({ r, d }))).slice(0, limit);
  return (
    <>
      {result.match !== "exact" && (
        <p className="notice">
          No available dishes matched your search.
          {result.match === "alternatives" && " These are alternatives that fit your limits."}
        </p>
      )}
      <p className="fit my-3">
        <ShieldCheck />
        {hidden} {hidden === 1 ? "dish" : "dishes"} hidden by diet or allergies
      </p>
      <Notes notes={result.notes} />
      {dishes.length > 0 && (
        <div className="found">
          {dishes.map(({ r, d }) => (
            <article key={d.dish_id}>
              <Link
                className="rounded-[14px] p-[7px]"
                style={tint(r.cuisine)}
                href={`/restaurant/${r.restaurant_id}?dish=${d.dish_id}`}
                aria-label={`About ${d.name}`}
              >
                <DishArt name={d.name} />
              </Link>
              <div>
                <b>
                  <Mark kind={d.veg_type} /> {d.name}
                </b>
                <Link className="block text-muted" href={`/restaurant/${r.restaurant_id}`}>
                  {r.name}
                </Link>
                <span className="block text-muted">
                  {d.eta_minutes} min, {spice[d.spice_level]?.toLowerCase()}
                </span>
                <b className="money">{price(d.price)}</b>
              </div>
              <Add dish={d} />
            </article>
          ))}
        </div>
      )}
    </>
  );
}
export function Notes({ notes }: { notes: string[] }) {
  return notes
    .filter((note) => note.startsWith("Menus do not label"))
    .map((note) => (
      <p className="notice" key={note}>
        {note.replace("tell the user to ", "")}
      </p>
    ));
}

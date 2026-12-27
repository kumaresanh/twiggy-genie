"use client";
import { X } from "lucide-react";
import { useRef, useState } from "react";
import { DishArt } from "@/components/ui/dish-art";
import { cuisines, type Listing, Restaurants } from "./cards";

const filters = ["Rating 4+", "Under 45 min", "Veg", "Dishes under ₹150", "Mostly fits you"];

export function Browse({ places, city }: { places: Listing[]; city: string }) {
  const [food, setFood] = useState("");
  const [sort, setSort] = useState("Best match");
  const [active, setActive] = useState<string[]>([]);
  const bar = useRef<HTMLDivElement>(null);
  const kitchens = new Set(places.map((place) => place.cuisine));
  const shown = places
    .flatMap((place) => {
      if (food && food !== place.cuisine) return [];
      if (active.includes("Veg") && !place.veg) return [];
      const item = active.includes("Veg") ? { ...place, ...place.veg } : place;
      if (
        (active.includes("Rating 4+") && place.rating < 4) ||
        (active.includes("Under 45 min") && item.fast >= 45) ||
        (active.includes("Dishes under ₹150") && item.from >= 150) ||
        (active.includes("Mostly fits you") && item.fit <= place.total / 2)
      )
        return [];
      return [item];
    })
    .sort(
      (a, b) =>
        Number(b.is_open) - Number(a.is_open) ||
        (sort === "Fastest"
          ? a.fast - b.fast
          : sort === "Lowest price"
            ? a.from - b.from
            : b.rating - a.rating),
    );
  const count = shown.filter((place) => place.is_open).length;
  return (
    <>
      <section className="wrap">
        <h2>Browse by food</h2>
        <div className="foods">
          {Object.entries(cuisines)
            .filter(([name]) => kitchens.has(name))
            .map(([name, [background, dish]]) => (
              <button
                type="button"
                key={name}
                aria-pressed={name === food}
                onClick={() => {
                  setFood(name === food ? "" : name);
                  if (food !== name) bar.current?.scrollIntoView();
                }}
              >
                <span style={{ background }}>
                  <DishArt name={dish} />
                </span>
                {name}
              </button>
            ))}
        </div>
      </section>
      <div className="filters stickybar" ref={bar}>
        <div className="wrap sideways">
          <label className="pill">
            Sort{" "}
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="font-semibold"
            >
              <option>Best match</option>
              <option>Fastest</option>
              <option>Lowest price</option>
            </select>
          </label>
          {filters.map((filter) => {
            const on = active.includes(filter);
            return (
              <button
                className="pill"
                type="button"
                aria-pressed={on}
                key={filter}
                onClick={() =>
                  setActive(on ? active.filter((name) => name !== filter) : [...active, filter])
                }
              >
                {filter}
                {on && <X />}
              </button>
            );
          })}
          {food && (
            <button type="button" className="pill" aria-pressed onClick={() => setFood("")}>
              {food}
              <X />
            </button>
          )}
        </div>
      </div>
      <section className="wrap">
        <h2 role="status">
          {count
            ? `${count} ${count === 1 ? "restaurant delivers" : "restaurants deliver"} to ${city}`
            : shown.length
              ? "Closed today"
              : "No restaurant matches these filters"}
        </h2>
        {shown.length ? (
          <Restaurants places={shown} />
        ) : (
          <button
            type="button"
            className="btn secondary"
            onClick={() => {
              setActive([]);
              setFood("");
            }}
          >
            Clear filters
          </button>
        )}
      </section>
    </>
  );
}

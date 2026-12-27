import type { City } from "@twiggy/core";
import Link from "next/link";
import { Restaurants, Results } from "@/features/catalogue/cards";
import { catalogueVisitor } from "@/features/catalogue/visitor";
import { citiesWith } from "@/server/cities";
import { chooseCity } from "@/server/city";
import { field, type Query } from "@/server/viewer";

export const metadata = { title: "Search" };

function Elsewhere({
  cities,
  query,
  isGuest,
}: {
  cities: City[];
  query: string;
  isGuest: boolean;
}) {
  if (!cities.length) return null;
  if (!isGuest)
    return (
      <p>
        You can find it in {new Intl.ListFormat("en").format(cities)}.{" "}
        <Link
          href={`/profile?next=${encodeURIComponent(`/search?q=${encodeURIComponent(query)}`)}`}
        >
          Change your address
        </Link>
      </p>
    );
  return (
    <form className="my-2 flex flex-wrap items-center gap-2">
      You can find it in
      {cities.map((city) => (
        <button type="submit" className="pill" key={city} formAction={chooseCity.bind(null, city)}>
          {city}
        </button>
      ))}
    </form>
  );
}

export default async function Search({ searchParams }: { searchParams: Query }) {
  const q = field((await searchParams).q)
    .trim()
    .slice(0, 200);
  const { reader, userId, commerce } = await catalogueVisitor(
    q ? `/search?q=${encodeURIComponent(q)}` : "/search",
  );
  const [result, places] = await Promise.all([
    commerce.searchRestaurants(reader, { query: q, limit: 20 }),
    commerce.listRestaurants(reader),
  ]);
  const cities = await citiesWith(commerce, userId, q, result);
  const restaurants = places.filter((place) =>
    [place.name, place.cuisine].some((value) => value.toLowerCase().includes(q.toLowerCase())),
  );
  return (
    <div className="wrap">
      <h1>{q ? `Results for “${q}”` : "Search"}</h1>
      <section>
        <h2>Dishes</h2>
        <Results
          result={result}
          elsewhere={<Elsewhere cities={cities} query={q} isGuest={!userId} />}
        />
      </section>
      {restaurants.length > 0 && (
        <section>
          <h2>Restaurants</h2>
          <Restaurants places={restaurants} />
        </section>
      )}
    </div>
  );
}

import { Restaurants, Results } from "@/features/catalogue/cards";
import { catalogueVisitor } from "@/features/catalogue/visitor";
import { field, type Query } from "@/server/viewer";

export const metadata = { title: "Search" };

export default async function Search({ searchParams }: { searchParams: Query }) {
  const q = field((await searchParams).q)
    .trim()
    .slice(0, 200);
  const { reader, commerce } = await catalogueVisitor(
    q ? `/search?q=${encodeURIComponent(q)}` : "/search",
  );
  const [result, places] = await Promise.all([
    commerce.searchRestaurants(reader, { query: q, limit: 20 }),
    commerce.listRestaurants(reader),
  ]);
  const restaurants = places.filter((place) =>
    [place.name, place.cuisine].some((value) => value.toLowerCase().includes(q.toLowerCase())),
  );
  return (
    <div className="wrap">
      <h1>{q ? `Results for “${q}”` : "Search"}</h1>
      <section>
        <h2>Dishes</h2>
        <Results result={result} />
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

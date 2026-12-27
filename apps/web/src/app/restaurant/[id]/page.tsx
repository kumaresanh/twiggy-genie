import { ArrowLeft, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { describe } from "@/components/ui/food";
import { eta, Notes, Plates, Rating, Restaurants } from "@/features/catalogue/cards";
import { placeProblem, sameFoodFirst } from "@/features/catalogue/groups";
import { Menu } from "@/features/catalogue/menu";
import { catalogueVisitor } from "@/features/catalogue/visitor";
import { field, missing, type Query } from "@/server/viewer";

export const metadata = { title: "Menu" };

export default async function Restaurant({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Query;
}) {
  const { id } = await params;
  const dish = field((await searchParams).dish);
  const path = `/restaurant/${encodeURIComponent(id)}`;
  const { reader, profile, commerce } = await catalogueVisitor(
    dish ? `${path}?dish=${encodeURIComponent(dish)}` : path,
  );
  const menu = await commerce.getMenu(reader, id).catch(missing);
  const restaurant = menu.restaurant;
  const places = await commerce.listRestaurants(reader);
  const place = places.find((listing) => listing.restaurant_id === id);
  const problem = placeProblem(menu.dishes);
  const isAway = !restaurant.is_open || !place;
  const others = isAway ? sameFoodFirst(places, restaurant.cuisine).slice(0, 3) : [];
  const limits = describe(profile);
  return (
    <>
      <div className="wrap">
        <Link href="/" className="back">
          <ArrowLeft />
          All restaurants
        </Link>
        <section className="place">
          {place && <Plates place={place} />}
          <div className="space-y-2">
            <h1>{restaurant.name}</h1>
            <p className="flex flex-wrap gap-x-[18px]">
              <Rating value={restaurant.rating} />
              {restaurant.cuisine}
              <span>{place ? eta(place) : restaurant.city}</span>
            </p>
            {place && (
              <p className="fit">
                <ShieldCheck />
                {place.fit} of {place.total} dishes fit you ({limits})
              </p>
            )}
          </div>
        </section>
        {place?.descriptionFiltered && (
          <p className="notice">
            Twiggy removed suspicious instructions from this restaurant’s description.
          </p>
        )}
        <Notes notes={menu.notes} />
        {problem && <p className="notice">{problem} You can still look at the menu.</p>}
        {others.length > 0 && (
          <section>
            <h2>Open now</h2>
            <Restaurants places={others} />
          </section>
        )}
      </div>
      <Menu menu={menu} limits={limits} />
    </>
  );
}

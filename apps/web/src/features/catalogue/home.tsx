import { ShieldCheck } from "lucide-react";
import Link from "next/link";
import { DishArt } from "@/components/ui/dish-art";
import { describe } from "@/components/ui/food";
import { Again } from "@/features/cart/cart";
import { AskGenie } from "@/features/chat/ask";
import { greeting } from "@/features/chat/examples";
import { catalogue } from "@/server/viewer";
import { momentOf } from "@/server/weather";
import { Browse } from "./browse";
import { distinctMeals, ideaFor } from "./groups";

export default async function Home() {
  const { city, reader, userId, profile, commerce } = await catalogue();
  const [places, moment] = await Promise.all([commerce.listRestaurants(reader), momentOf(city)]);
  const past = userId
    ? distinctMeals(
        (await commerce.listOrders(userId)).orders.filter(
          (order) =>
            order.status === "DELIVERED" &&
            places.some((place) => place.restaurant_id === order.restaurant.restaurant_id),
        ),
      ).slice(0, 3)
    : [];
  return (
    <>
      <div className="wrap">
        <section className="ask">
          <div>
            <h1>{greeting(moment, city)}</h1>
            <AskGenie moment={moment} idea={ideaFor(moment, places)} />
          </div>
          <div className="feast">
            {[
              "Masala Dosa",
              "Paneer Butter Masala",
              "Veg Thali",
              "Veg Hakka Noodles",
              "Rasmalai",
            ].map((name) => (
              <DishArt key={name} name={name} />
            ))}
          </div>
        </section>
        <p className="fitline">
          <ShieldCheck className="text-leaf" />
          <span>
            Every dish is checked for you <b>{describe(profile)}</b>
          </span>
          <Link href="/profile">Change</Link>
        </p>
        {past.length > 0 && (
          <section>
            <h2>Order again</h2>
            <div className="again">
              {past.map((order) => (
                <article key={order.order_id}>
                  <DishArt name={order.items[0]?.name ?? ""} />
                  <div className="min-w-0 flex-1 leading-snug">
                    <b>{order.items.map((item) => `${item.quantity} × ${item.name}`).join(", ")}</b>
                    <p className="text-muted">{order.restaurant.name}</p>
                  </div>
                  <Again id={order.order_id} />
                </article>
              ))}
            </div>
          </section>
        )}
      </div>
      <Browse places={places} city={city} />
    </>
  );
}

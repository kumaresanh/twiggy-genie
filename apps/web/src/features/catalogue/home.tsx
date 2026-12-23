import { ShieldCheck } from "lucide-react";
import Link from "next/link";
import { DishArt } from "@/components/ui/dish-art";
import { describe } from "@/components/ui/food";
import { Again } from "@/features/cart/cart";
import { catalogue } from "@/server/viewer";
import { Browse } from "./browse";

export default async function Home() {
  const { city, reader, userId, profile, commerce } = await catalogue();
  const places = await commerce.listRestaurants(reader);
  const past = userId
    ? (await commerce.listOrders(userId)).orders
        .filter(
          (o) =>
            o.status === "DELIVERED" &&
            places.some((r) => r.restaurant_id === o.restaurant.restaurant_id),
        )
        .slice(0, 3)
    : [];
  return (
    <>
      <div className="wrap">
        <section className="ask">
          <div>
            <h1>What are you hungry for?</h1>
            <form action="/chat" className="my-3.5 flex gap-2">
              <input
                name="ask"
                maxLength={500}
                autoComplete="off"
                aria-label="Tell Genie what you want"
                placeholder="Something spicy under ₹300, in 30 minutes"
              />
              <button className="btn" type="submit">
                Ask Genie
              </button>
            </form>
            <div className="chips">
              {["Something spicy under ₹300", "Mild and dairy free", "A dessert under ₹150"].map(
                (t) => (
                  <Link className="pill" key={t} href={`/chat?ask=${encodeURIComponent(t)}`}>
                    {t}
                  </Link>
                ),
              )}
            </div>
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
                    <b>{order.items.map((i) => `${i.quantity} × ${i.name}`).join(", ")}</b>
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

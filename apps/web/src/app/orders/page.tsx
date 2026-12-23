import Link from "next/link";
import { DishArt } from "@/components/ui/dish-art";
import { price } from "@/components/ui/food";
import { Again } from "@/features/cart/cart";
import { date, stage } from "@/features/orders/timing";
import { customer } from "@/server/viewer";
export const metadata = { title: "Your orders" };
export default async function Page() {
  const { commerce, userId } = await customer("/orders");
  const { orders } = await commerce.listOrders(userId);
  return (
    <div className="wrap narrow space-y-3.5">
      <h1>Your orders</h1>
      {!orders.length && (
        <p>
          No orders yet. <Link href="/">See restaurants</Link>
        </p>
      )}
      {orders.map((o) => {
        const ended = o.status === "CANCELLED" || o.status === "DELIVERED";
        return (
          <article key={o.order_id} className="panel order">
            <DishArt name={o.items[0]?.name ?? ""} />
            <div>
              <b>{o.restaurant.name}</b>
              <p>{o.items.map((i) => `${i.quantity} × ${i.name}`).join(", ")}</p>
              <p className="text-muted">
                {date(o.placed_at)}, {price(o.total)}
              </p>
            </div>
            <span
              className={
                "rounded-full px-3 py-0.5 text-sm font-semibold " +
                (o.status === "CANCELLED"
                  ? "bg-chillitint text-chilli"
                  : ended
                    ? "bg-leaftint text-leaf"
                    : "bg-mangotint")
              }
            >
              {stage[o.status]}
            </span>
            <p>
              <Link className="btn secondary" href={`/orders/${o.order_id}`}>
                {ended ? "Details" : "Track"}
              </Link>
              {ended && <Again id={o.order_id} />}
            </p>
          </article>
        );
      })}
    </div>
  );
}

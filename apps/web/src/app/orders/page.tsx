import Link from "next/link";
import { DishArt } from "@/components/ui/dish-art";
import { price } from "@/components/ui/food";
import { Again } from "@/features/cart/cart";
import { date, finished, stage } from "@/features/orders/timing";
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
      {orders.map((order) => {
        const ended = finished(order.status);
        return (
          <article key={order.order_id} className="panel order">
            <DishArt name={order.items[0]?.name ?? ""} />
            <div>
              <b>{order.restaurant.name}</b>
              <p>{order.items.map((item) => `${item.quantity} × ${item.name}`).join(", ")}</p>
              <p className="text-muted">
                {date(order.placed_at)}, {price(order.total)}
              </p>
            </div>
            <span
              className={
                "rounded-full px-3 py-0.5 text-sm font-semibold " +
                (order.status === "CANCELLED"
                  ? "bg-chillitint text-chilli"
                  : ended
                    ? "bg-leaftint text-leaf"
                    : "bg-lilac")
              }
            >
              {stage[order.status]}
            </span>
            <p>
              <Link className="btn secondary" href={`/orders/${order.order_id}`}>
                {ended ? "Details" : "Track"}
              </Link>
              {ended && <Again id={order.order_id} />}
            </p>
          </article>
        );
      })}
    </div>
  );
}

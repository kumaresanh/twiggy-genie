"use client";
import type { OrderStatus, OrderView } from "@twiggy/core";
import Link from "next/link";
import { useEffect, useState } from "react";
import { price } from "@/components/ui/food";
import { failure, request, useAction } from "@/components/ui/request";
import { Again, Lines } from "@/features/cart/cart";
import { date, nextDelay, stage } from "./timing";

const headlines: Record<OrderStatus, string> = {
  PLACED: "Waiting for the restaurant",
  ACCEPTED: "The restaurant said yes",
  PREPARING: "Your food is cooking",
  OUT_FOR_DELIVERY: "On the way to you",
  DELIVERED: "Delivered. Enjoy",
  CANCELLED: "Order cancelled",
};
function useTracking(initial: OrderView, announce?: (line: string) => void) {
  const [order, setOrder] = useState(initial);
  const [error, setError] = useState("");
  const url = `orders/${order.order_id}`;
  useEffect(() => {
    const delay = nextDelay(order, Date.now());
    if (delay === null) return;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const latest = await request<OrderView>(url);
        if (!active) return;
        if (latest.status === order.status) setError("No update yet. Refresh to check again.");
        else {
          setOrder(latest);
          announce?.(`${latest.restaurant.name} · ${headlines[latest.status]}`);
        }
      } catch (e) {
        if (active) setError(failure(e));
      }
    }, delay + 150);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [order, url, announce]);
  return {
    order,
    error,
    cancel: async () => {
      setOrder(await request<OrderView>(`${url}/cancel`, "POST", {}));
      setError("");
    },
  };
}
function Progress({ order }: { order: OrderView }) {
  return (
    <ol className="progress" aria-label="Order progress">
      {order.timeline.map((t) => (
        <li
          key={t.stage}
          aria-current={order.status === t.stage ? "step" : undefined}
          className={t.reached ? "done" : ""}
        >
          {stage[t.stage]}
        </li>
      ))}
    </ol>
  );
}
export function OrderCard({
  initial,
  announce,
}: {
  initial: OrderView;
  announce: (line: string) => void;
}) {
  const { order, error } = useTracking(initial, announce);
  return (
    <section className="preview">
      <h3>
        {order.restaurant.name} · {price(order.total)}
      </h3>
      {order.status !== "CANCELLED" && <Progress order={order} />}
      <p role="status">{headlines[order.status]}</p>
      {error && <p role="alert">{error}</p>}
      <Link href={`/orders/${order.order_id}`}>Open order {order.order_id}</Link>
    </section>
  );
}

export function Tracking({ initial }: { initial: OrderView }) {
  const { order, cancel, error } = useTracking(initial);
  const action = useAction();
  const { status, placed_at, restaurant, address, items, total, eta_minutes } = order;
  const time = new Date(Date.parse(placed_at) + eta_minutes * 60000).toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });
  const ended = status === "CANCELLED" || status === "DELIVERED";
  return (
    <div className="grid gap-5">
      <section className="panel space-y-2.5">
        <p className="text-muted">Order {order.order_id}</p>
        <h1 role="status">{headlines[status]}</h1>
        {status === "CANCELLED" ? (
          <p>Nothing was charged.</p>
        ) : (
          <>
            <p>{ended ? `Placed ${date(placed_at)}` : `Expected around ${time}`}</p>
            <Progress order={order} />
          </>
        )}
        {(status === "PLACED" || status === "ACCEPTED") && (
          <>
            <button
              type="button"
              className="btn secondary"
              disabled={action.busy}
              onClick={() => {
                if (confirm("Cancel this order?")) action.run(cancel);
              }}
            >
              Cancel order
            </button>
            <p className="fine">
              You can cancel until cooking starts. Steps are sped up in this demo.
            </p>
          </>
        )}
        {ended && <Again id={order.order_id} />}
        {(error || action.error) && <p role="alert">{error || action.error}</p>}
      </section>
      <section className="panel">
        <h2>Delivery details</h2>
        {address}
      </section>
      <section className="panel">
        <h2>{restaurant.name}</h2>
        <Lines items={items} />
        <p className="total">
          Total <b>{price(total)}</b>
        </p>
      </section>
    </div>
  );
}

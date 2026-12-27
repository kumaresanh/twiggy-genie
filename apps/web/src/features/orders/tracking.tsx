"use client";
import type { OrderStatus, OrderView } from "@twiggy/core";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useQuestion } from "@/components/ui/dialog";
import { price } from "@/components/ui/food";
import { request, useAction } from "@/components/ui/request";
import { Again, Friends, Lines } from "@/features/cart/cart";
import { ApprovedBy } from "./approval";
import { date, finished, followOrder, stage } from "./timing";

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
  const id = order.order_id;
  const ended = finished(order.status);

  useEffect(() => {
    if (ended) return;
    return followOrder(
      id,
      (latest, changed) => {
        setError("");
        setOrder(latest);
        if (changed) announce?.(`${latest.restaurant.name} · ${headlines[latest.status]}`);
      },
      (closed) => setError(closed ? "Refresh to track your order." : "Reconnecting…"),
    );
  }, [id, ended, announce]);

  return {
    order,
    error,
    cancel: async () => {
      setOrder(await request<OrderView>(`orders/${id}/cancel`, "POST", {}));
      setError("");
    },
  };
}

function Progress({ order }: { order: OrderView }) {
  return (
    <ol className="progress" aria-label="Order progress">
      {order.timeline.map((entry) => (
        <li
          key={entry.stage}
          aria-current={order.status === entry.stage ? "step" : undefined}
          className={entry.reached ? "done" : ""}
        >
          {stage[entry.stage]}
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
    <section className="preview" aria-live="off">
      <h3>
        {order.restaurant.name} · {price(order.total)}
      </h3>
      {order.status !== "CANCELLED" && <Progress order={order} />}
      <p>{headlines[order.status]}</p>
      {error && <p role="alert">{error}</p>}
      <Link href={`/orders/${order.order_id}`}>View order</Link>
    </section>
  );
}

export function Tracking({ initial }: { initial: OrderView }) {
  const { order, cancel, error } = useTracking(initial);
  const action = useAction();
  const ask = useQuestion();
  const { status, placed_at, restaurant, address, items, total, eta_minutes, split, approval } =
    order;
  const time = new Date(Date.parse(placed_at) + eta_minutes * 60000).toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });
  const ended = finished(status);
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
              onClick={async () => {
                const isSure = await ask({
                  title: "Cancel this order?",
                  text: `${restaurant.name} will not cook it.`,
                  yes: "Cancel order",
                  no: "Keep order",
                });
                if (isSure) void action.run(cancel);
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
        {split.length > 0 && <Friends friends={split.map((share) => ({ ...share, items: [] }))} />}
        <p className="total">
          Total <b>{price(total)}</b>
        </p>
      </section>
      {approval && <ApprovedBy {...approval} />}
    </div>
  );
}

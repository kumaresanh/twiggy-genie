"use client";
import type { GroupView } from "@twiggy/core";
import { ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useQuestion } from "@/components/ui/dialog";
import { DishArt } from "@/components/ui/dish-art";
import { price } from "@/components/ui/food";
import { RequestError, request, useAction } from "@/components/ui/request";
import { Friends, POLL_MS, useCart } from "@/features/cart/cart";
import { stage } from "@/features/orders/timing";
import { Invite } from "./invite";

function useGroup(id: string, initial: GroupView) {
  const [group, setGroup] = useState(initial);
  const [ended, setEnded] = useState(false);
  useEffect(() => {
    if (ended) return;
    const timer = setInterval(() => {
      if (document.hidden) return;
      request<GroupView>(`group/${id}`)
        .then(setGroup)
        .catch((error) => {
          // Any other problem is a bad connection, and the next round tries again.
          if (error instanceof RequestError && error.code === "GROUP_NOT_FOUND") setEnded(true);
        });
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [id, ended]);
  return { group, setGroup, ended };
}

function Join({
  id,
  host,
  joined,
}: {
  id: string;
  host: string;
  joined: (group: GroupView) => void;
}) {
  const { busy, error, run } = useAction();
  const { refresh } = useCart();
  const ask = useQuestion();
  async function join(name: string, replace_cart: boolean) {
    joined(await request<GroupView>(`group/${id}`, "POST", { name, replace_cart }));
    await refresh();
  }
  return (
    <form
      className="form"
      method="post"
      onSubmit={(event) => {
        event.preventDefault();
        const name = String(new FormData(event.currentTarget).get("name"));
        void run(async () => {
          try {
            await join(name, false);
          } catch (e) {
            if (!(e instanceof RequestError) || e.code !== "CART_RESTAURANT_CONFLICT") throw e;
            const isSure = await ask({
              title: "Join anyway?",
              text: e.message,
              yes: "Join the order",
              no: "Keep my order",
            });
            if (isSure) await join(name, true);
          }
        });
      }}
    >
      <label>
        Your name, so that {host} knows whose dishes they are
        <input name="name" required maxLength={24} autoComplete="given-name" />
      </label>
      {error && <p role="alert">{error}</p>}
      <button className="btn" type="submit" disabled={busy}>
        Join the order
      </button>
    </form>
  );
}

export function Group({ id, initial, limits }: { id: string; initial: GroupView; limits: string }) {
  const { group, setGroup, ended } = useGroup(id, initial);
  const { busy, error, run } = useAction();
  const ask = useQuestion();
  const { host, role, restaurant, people, total, order } = group;
  const isHost = role === "host";
  if (ended || !restaurant)
    return (
      <div className="wrap narrow empty space-y-3">
        <DishArt name="Veg Thali" />
        <h1>{ended ? "This group order has ended" : `${host} is still choosing a restaurant`}</h1>
        <Link href="/" className="btn">
          See restaurants
        </Link>
      </div>
    );
  const menu = `/restaurant/${restaurant.restaurant_id}`;
  return (
    <div className="wrap narrow space-y-4">
      <h1>
        {isHost ? "Your group order" : `${host}’s group order`} from {restaurant.name}
      </h1>
      {order ? (
        <p className="notice" role="status">
          <b>{stage[order.status]}.</b>{" "}
          {order.minutes_left > 0 && `About ${order.minutes_left} minutes left.`}
        </p>
      ) : (
        <p className="fitline">
          <ShieldCheck className="text-leaf" />
          <span>
            Each person’s dishes are checked for that person. You: <b>{limits}</b>
          </span>
          <Link href={`/profile?next=/group/${id}`}>Change</Link>
        </p>
      )}
      {role === "visitor" ? (
        <section className="panel">
          <Join id={id} host={host} joined={setGroup} />
        </section>
      ) : (
        <>
          {isHost && !order && <Invite id={id} />}
          <section className="panel">
            <h2>{order ? "Who pays what" : "Who wants what"}</h2>
            <Friends
              friends={people.map((one) => ({ ...one, name: one.is_you ? "You" : one.name }))}
            />
            <p className="total">
              Total <b>{price(total)}</b>
            </p>
          </section>
          {!order && (
            <div className="flex flex-wrap gap-2">
              {isHost && (
                <Link href="/checkout" className="btn yes">
                  Check order
                </Link>
              )}
              <Link href={menu} className={isHost ? "btn secondary" : "btn"}>
                Add your dishes
              </Link>
              <button
                type="button"
                className="btn secondary"
                disabled={busy}
                onClick={async () => {
                  const isSure = await ask({
                    title: isHost ? "Stop the group order?" : "Leave the group order?",
                    text: isHost
                      ? "Your friends’ dishes will be removed."
                      : "Your dishes will be removed.",
                    yes: isHost ? "Stop it" : "Leave",
                    no: "Go back",
                  });
                  if (!isSure) return;
                  void run(async () => {
                    await request("group", "DELETE");
                    location.assign(isHost ? "/checkout" : "/");
                  });
                }}
              >
                {isHost ? "Stop the group order" : "Leave"}
              </button>
            </div>
          )}
          {!order && !isHost && <p className="fine">Only {host} can place this order.</p>}
          {error && <p role="alert">{error}</p>}
        </>
      )}
    </div>
  );
}

"use client";
import type { CartView, PlaceOrderView, PreviewView } from "@twiggy/core";
import { ArrowLeft, Check, MapPin, Plus } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { DishArt } from "@/components/ui/dish-art";
import { price } from "@/components/ui/food";
import { failure, request, useAction } from "@/components/ui/request";
import { Lines, useCart } from "@/features/cart/cart";
import { Notes } from "@/features/catalogue/cards";
import { Confirm, Snapshot, warning } from "./confirm";
import { sameCart } from "./snapshot";

export function Checkout({ limits }: { limits: string }) {
  const { cart } = useCart();
  if (!cart?.restaurant)
    return (
      <div className="wrap narrow empty space-y-3">
        <DishArt name="Veg Thali" />
        <h1>Your order is empty</h1>
        <p>Pick a restaurant, or tell Genie what you want.</p>
        <Link href="/" className="btn">
          See restaurants
        </Link>{" "}
        <Link href="/chat" className="btn secondary">
          Ask Genie
        </Link>
      </div>
    );
  const href = `/restaurant/${cart.restaurant.restaurant_id}`;
  return (
    <div className="wrap">
      <Link className="back" href={href}>
        <ArrowLeft />
        Back to {cart.restaurant.name}
      </Link>
      <h1>Check your order</h1>
      <div className="two mt-[18px]">
        <div className="grid gap-5">
          <section className="panel">
            <h2>Deliver to</h2>
            <div className="row">
              <p className="flex gap-2">
                <MapPin />
                {cart.address}
              </p>
              <Link href="/profile?next=/checkout">Change</Link>
            </div>
            <p className="text-muted">
              Arrives in about {cart.eta_minutes} minutes, including cooking and travel.
            </p>
          </section>
          <section className="panel">
            <h2>{cart.restaurant.name}</h2>
            <Lines items={cart.items} edit />
            <Link className="back" href={href}>
              <Plus />
              Add more
            </Link>
          </section>
        </div>
        <Review key={JSON.stringify(cart.items)} limits={limits} cart={cart} />
      </div>
    </div>
  );
}

function Review({ limits, cart }: { limits: string; cart: CartView }) {
  const { busy: editing, update } = useCart();
  const [preview, setPreview] = useState<PreviewView | null>(null);
  const [second, setSecond] = useState<PlaceOrderView["second_confirmation"]>(null);
  const [problem, setProblem] = useState("");
  const { busy, error, run } = useAction();
  useEffect(() => {
    let active = true;
    // Defer the write until after a possible development mount/cleanup cycle.
    const timer = setTimeout(() => {
      request<PreviewView>("orders/preview", "POST", {})
        .then((result) => {
          if (!active) return;
          setPreview(result);
          const { items, total, address, budget, restaurant, eta_minutes, notes } = result;
          update({ items, total, address, budget, restaurant, eta_minutes, notes });
        })
        .catch((error) => {
          if (active) setProblem(failure(error));
        });
    }, 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [update]);
  const check = second ?? preview;
  const changed = check && !sameCart(check, cart);
  return (
    <aside className="panel space-y-3">
      <h2>Before you say yes</h2>
      {check ? (
        <>
          <p className="fit">
            <Check />
            {limits}. All dishes checked.
          </p>
          {second || check.is_second_ask ? null : warning(check) ? (
            <p className="notice">{warning(check)} We’ll ask you twice.</p>
          ) : (
            cart.budget && (
              <p className="fit">
                <Check />
                Within your {price(cart.budget)} budget
              </p>
            )
          )}
          <p className="fit">
            <Check />
            Same price as the menu, no extra fees
          </p>
          <Notes notes={check.notes} />
        </>
      ) : (
        !problem && <p role="status">Checking your dishes…</p>
      )}
      {second ? (
        <Snapshot check={second} />
      ) : (
        <p className="total">
          Total <b>{price(check?.total ?? cart.total)}</b>
        </p>
      )}
      {changed && <p role="alert">Your order changed. Check it again.</p>}
      {check && !error && !changed ? (
        <Confirm
          key={check.confirmation_id}
          check={check}
          second={!!second || !!check.is_second_ask}
          disabled={busy || editing}
          yes={() =>
            run(async () => {
              const result = await request<PlaceOrderView>("orders", "POST", {
                confirmation_id: check.confirmation_id,
              });
              if (result.order) location.replace(`/orders/${result.order.order_id}`);
              else setSecond(result.second_confirmation);
            })
          }
        />
      ) : (
        <p className="fine">Demo order, no real payment.</p>
      )}
      {(problem || error) && <p role="alert">{problem || error}</p>}
      <button
        type="button"
        className="btn secondary w-full"
        disabled={busy || editing}
        onClick={() => location.reload()}
      >
        {second && !error && !changed ? "No, let me change it" : "Check again"}
      </button>
    </aside>
  );
}

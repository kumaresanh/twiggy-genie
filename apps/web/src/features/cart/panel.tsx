"use client";
import { ShoppingBag } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Modal } from "@/components/ui/dialog";
import { DishArt } from "@/components/ui/dish-art";
import { price } from "@/components/ui/food";
import { Lines, useCart } from "./cart";

export function CartPanel() {
  const { cart, error } = useCart();
  return (
    <aside className="panel cart">
      <h2>Your order</h2>
      {cart?.restaurant ? (
        <>
          <p className="text-muted">
            From{" "}
            <Link href={`/restaurant/${cart.restaurant.restaurant_id}`}>
              {cart.restaurant.name}
            </Link>
            , about {cart.eta_minutes} min
          </p>
          <Lines items={cart.items} edit />
          <Link className="btn mt-3.5 mb-2 w-full justify-between" href="/checkout">
            <span>Check order</span>
            <span>{price(cart.total)}</span>
          </Link>
          <p className="fine">No extra fees. You confirm on the next page.</p>
        </>
      ) : (
        <div className="empty">
          <DishArt name="Veg Thali" />
          Nothing here yet. Add a dish, or ask Genie.
        </div>
      )}
      {error && <p role="alert">{error}</p>}
    </aside>
  );
}
export function Bag({ mobile = false }: { mobile?: boolean }) {
  const path = usePathname();
  const { cart } = useCart();
  const [open, setOpen] = useState(false);
  const count = cart?.items.reduce((n, i) => n + i.quantity, 0) ?? 0;
  const amount = price(cart?.total ?? 0);
  if (!mobile)
    return (
      <Link href="/checkout" className="bag" aria-label={`Your order, ${count} dishes`}>
        <ShoppingBag />
        {count > 0 && (
          <>
            <b>{count}</b>
            {amount}
          </>
        )}
      </Link>
    );
  if (path === "/checkout" || (!count && path !== "/chat")) return null;
  return (
    <>
      <button type="button" className="cartbar" onClick={() => setOpen(true)}>
        <b>{count}</b>
        <span className="flex-1">Your order</span>
        {amount}
      </button>
      {open && (
        <Modal title="Your order" close={() => setOpen(false)}>
          <CartPanel />
        </Modal>
      )}
    </>
  );
}

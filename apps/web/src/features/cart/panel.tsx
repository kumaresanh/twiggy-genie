"use client";
import { ShoppingBag } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useContext, useState } from "react";
import { Modal } from "@/components/ui/dialog";
import { DishArt } from "@/components/ui/dish-art";
import { price } from "@/components/ui/food";
import { ChatCart, Lines, useCart } from "./cart";

export function CartPanel() {
  const chat = useContext(ChatCart);
  const { cart } = useCart();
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
          <p className="fine">
            {chat.id
              ? "Checkout uses your saved profile. Extra limits stay in this chat."
              : "No extra fees. You confirm on the next page."}
          </p>
        </>
      ) : (
        <div className="empty">
          <DishArt name="Veg Thali" />
          Nothing here yet. Add a dish, or ask Genie.
        </div>
      )}
    </aside>
  );
}

export function Bag({ mobile = false }: { mobile?: boolean }) {
  const path = usePathname();
  const { cart } = useCart();
  const count = cart?.items.reduce((sum, item) => sum + item.quantity, 0) ?? 0;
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
  if (path === "/checkout" || !count) return null;
  return <PhoneBag count={count} amount={amount} />;
}

function PhoneBag({ count, amount }: { count: number; amount: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="cartbar"
        onClick={(event) => {
          event.currentTarget.focus();
          setOpen(true);
        }}
      >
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

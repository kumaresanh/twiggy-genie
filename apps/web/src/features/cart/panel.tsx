"use client";
import type { CartView, ShareView } from "@twiggy/core";
import { ShoppingBag, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useContext, useState } from "react";
import { Modal } from "@/components/ui/dialog";
import { DishArt } from "@/components/ui/dish-art";
import { price } from "@/components/ui/food";
import { request, useAction } from "@/components/ui/request";
import { ChatCart, Friends, Lines, useCart } from "./cart";

/** Into the group order, or out of a cart into a new one. */
function Together({ group }: { group: CartView["group"] }) {
  const { busy, error, run } = useAction();
  if (group)
    return (
      <Link className="btn secondary mb-2 w-full" href={`/group/${group.group_id}`}>
        <Users /> {group.role === "host" ? "See the group" : `Back to ${group.host}’s group`}
      </Link>
    );
  return (
    <>
      <button
        type="button"
        className="btn secondary mb-2 w-full"
        disabled={busy}
        onClick={() =>
          run(async () => {
            const { group_id } = await request<ShareView>("group", "POST");
            location.assign(`/group/${group_id}`);
          })
        }
      >
        <Users /> Order with friends
      </button>
      {error && <p role="alert">{error}</p>}
    </>
  );
}

export function CartPanel() {
  const chat = useContext(ChatCart);
  const { cart } = useCart();
  const isFriend = cart?.group?.role === "friend";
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
          <Friends friends={cart.friends} />
          {!isFriend && (
            <Link className="btn mt-3.5 mb-2 w-full justify-between" href="/checkout">
              <span>Check order</span>
              <span>{price(cart.total)}</span>
            </Link>
          )}
          <Together group={cart.group} />
          <p className="fine">
            {isFriend
              ? `Your part is ${price(cart.total)}. ${cart.group?.host} places the order.`
              : chat.id
                ? "Checkout uses your saved profile. Extra limits stay in this chat."
                : "No extra fees. You confirm on the next page."}
          </p>
        </>
      ) : (
        <div className="empty">
          <DishArt name="Veg Thali" />
          Nothing here yet. Add a dish, or ask Genie.
          {cart?.group && <Together group={cart.group} />}
        </div>
      )}
    </aside>
  );
}

export function Bag({ mobile = false }: { mobile?: boolean }) {
  const path = usePathname();
  const { cart } = useCart();
  const everyone = [cart, ...(cart?.friends ?? [])].flatMap((one) => one?.items ?? []);
  const count = everyone.reduce((sum, item) => sum + item.quantity, 0);
  const amount = price(cart?.total ?? 0);
  if (!mobile)
    return (
      <Link
        href="/checkout"
        className="bag"
        aria-label={`Your order, ${count} ${count === 1 ? "dish" : "dishes"}`}
      >
        <ShoppingBag />
        {count > 0 && (
          <>
            <b>{count}</b>
            {amount}
          </>
        )}
      </Link>
    );
  // These pages show the whole order themselves.
  if (path === "/checkout" || path.startsWith("/group/") || !count) return null;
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

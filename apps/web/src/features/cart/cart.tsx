"use client";
import type { CartView } from "@twiggy/core";
import { MAX_QUANTITY } from "@twiggy/core";
import { Minus, Plus } from "lucide-react";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { useQuestion } from "@/components/ui/dialog";
import { price } from "@/components/ui/food";
import { login, RequestError, request, useAction } from "@/components/ui/request";
import { addDish, setQuantity } from "./items";

/** How often a group order looks for what the others have added. */
export const POLL_MS = 4_000;

function useCartState(initial: CartView | null) {
  const [cart, setCart] = useState(initial);
  const [notice, notify] = useState("");
  const [owner, setOwner] = useState("");
  const version = useRef(0);
  const update = useCallback((next: CartView) => {
    version.current++;
    setCart(next);
  }, []);
  const refresh = useCallback(async () => {
    const current = ++version.current;
    const latest = await request<CartView>("cart");
    if (current === version.current) update(latest);
  }, [update]);
  const { busy, error, run } = useAction();
  const ask = useQuestion();
  const isGroup = !!cart?.group;
  useEffect(() => {
    if (!isGroup) return;
    const timer = setInterval(() => {
      if (!document.hidden) refresh().catch(() => {});
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [isGroup, refresh]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => notify(""), 2500);
    return () => clearTimeout(timer);
  }, [notice]);

  function change(
    source: string,
    work: (replace: boolean) => Promise<CartView>,
    message: string,
    done?: () => void,
  ) {
    if (!cart) {
      login();
      return;
    }
    return run(async () => {
      setOwner(source);
      notify("");
      let next: CartView;
      try {
        next = await work(false);
      } catch (e) {
        if (!(e instanceof RequestError) || e.code !== "CART_RESTAURANT_CONFLICT") throw e;
        const isNew = await ask({
          title: "Start a new order?",
          text: e.message,
          yes: "Start a new order",
          no: "Keep my order",
        });
        if (!isNew) return;
        next = await work(true);
      }
      update(next);
      notify(message);
      done?.();
    });
  }
  return { cart, busy, error, owner, notice, change, refresh, update };
}

export const ChatCart = createContext<{ id: string | undefined; busy: boolean }>({
  id: undefined,
  busy: false,
});

export function useCartActions() {
  const { change, error, owner, busy } = useCart();
  const { id: chatId } = useContext(ChatCart);
  const source = useId();

  function add(dish_id: string, quantity = 1, done?: () => void) {
    return change(
      source,
      (replace) => addDish(dish_id, quantity, replace, chatId),
      "Added to your order",
      done,
    );
  }

  function quantity(dish_id: string, quantity: number) {
    return change(
      source,
      () => setQuantity(dish_id, quantity, chatId),
      quantity ? "Quantity updated" : "Dish removed",
    );
  }

  function again(id: string) {
    return change(
      source,
      (replace) => request(`orders/${id}/again`, "POST", { replace }),
      "Order added",
      () => location.assign("/checkout"),
    );
  }
  return { busy, add, quantity, again, error: owner === source ? error : "" };
}

const Context = createContext<ReturnType<typeof useCartState> | null>(null);

export function CartProvider({
  initial,
  children,
}: {
  initial: CartView | null;
  children: ReactNode;
}) {
  const state = useCartState(initial);
  return (
    <Context.Provider value={state}>
      {children}
      <div role="status" className="toast">
        {state.notice}
      </div>
    </Context.Provider>
  );
}

export function useCart() {
  const state = useContext(Context);
  const chat = useContext(ChatCart);
  if (!state) throw Error("Missing cart");
  return { ...state, busy: state.busy || chat.busy };
}

export function Stepper({
  value,
  min = 0,
  change,
}: {
  value: number;
  min?: number;
  change: (value: number) => void;
}) {
  const { busy } = useCart();
  return (
    <span className="stepper">
      <button
        type="button"
        aria-label="One less"
        disabled={busy || value <= min}
        onClick={() => change(value - 1)}
      >
        <Minus />
      </button>
      <b>{value}</b>
      <button
        type="button"
        aria-label="One more"
        disabled={busy || value >= MAX_QUANTITY}
        onClick={() => change(value + 1)}
      >
        <Plus />
      </button>
    </span>
  );
}

export function Add({ dish }: { dish: { dish_id: string; name: string } }) {
  const { cart } = useCart();
  const { add, quantity, busy, error } = useCartActions();
  const line = cart?.items.find((item) => item.dish_id === dish.dish_id);
  return (
    <>
      {line ? (
        <Stepper value={line.quantity} change={(value) => quantity(dish.dish_id, value)} />
      ) : (
        <button
          className="add"
          type="button"
          aria-label={`Add ${dish.name}`}
          disabled={busy}
          onClick={() => add(dish.dish_id)}
        >
          Add
        </button>
      )}
      {error && (
        <p role="alert" className="col-span-full text-sm">
          {error}
        </p>
      )}
    </>
  );
}

export function Again({ id }: { id: string }) {
  const { again, busy, error } = useCartActions();
  return (
    <>
      <button type="button" className="btn secondary" disabled={busy} onClick={() => again(id)}>
        Order again
      </button>
      {error && (
        <span role="alert" className="basis-full text-sm">
          {error}
        </span>
      )}
    </>
  );
}

/** What each person in a group order added, and what it costs them. */
export function Friends({ friends }: { friends: CartView["friends"] }) {
  return friends.map(({ name, items, total }, index) => (
    // Two friends can have the same name, and nobody changes place in this list.
    // biome-ignore lint/suspicious/noArrayIndexKey: see above
    <section className="friend" key={index}>
      <h3 className="row">
        {name} <span className="money">{total > 0 ? price(total) : "Still choosing"}</span>
      </h3>
      <Lines items={items} />
    </section>
  ));
}

export function Lines({ items, edit = false }: { items: CartView["items"]; edit?: boolean }) {
  const { quantity, error } = useCartActions();
  return (
    <>
      <ul className="divide-y divide-dashed divide-line">
        {items.map((item) => (
          <li key={item.dish_id} className="flex items-center gap-2.5 py-2.5 leading-snug">
            <span className="flex-1">
              {!edit && `${item.quantity} × `}
              {item.name}
            </span>
            {edit && (
              <Stepper value={item.quantity} change={(value) => quantity(item.dish_id, value)} />
            )}
            <b className="money min-w-[52px] text-right">{price(item.line_total)}</b>
          </li>
        ))}
      </ul>
      {edit && error && <p role="alert">{error}</p>}
    </>
  );
}

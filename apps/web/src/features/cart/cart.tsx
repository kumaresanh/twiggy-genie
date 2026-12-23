"use client";
import type { CartView, OrderView } from "@twiggy/core";
import { MAX_QUANTITY } from "@twiggy/core";
import { Minus, Plus } from "lucide-react";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { price } from "@/components/ui/food";
import { login, RequestError, request, useAction } from "@/components/ui/request";

function useCartState(initial: CartView | null) {
  const [cart, setCart] = useState(initial);
  const [notice, notify] = useState("");
  const [streaming, setStreaming] = useState(false);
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
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => notify(""), 2500);
    return () => clearTimeout(timer);
  }, [notice]);
  function change(
    work: (replace: boolean) => Promise<CartView>,
    message: string,
    done?: () => void,
  ) {
    if (!cart) {
      login();
      return;
    }
    if (streaming) return;
    return run(async () => {
      notify("");
      let next: CartView;
      try {
        next = await work(false);
      } catch (e) {
        if (!(e instanceof RequestError) || e.code !== "CART_RESTAURANT_CONFLICT") throw e;
        if (!confirm(`${e.message} Start a new order?`)) return;
        next = await work(true);
      }
      update(next);
      notify(message);
      done?.();
    });
  }
  function add(dish_id: string, quantity = 1, done?: () => void) {
    return change(
      (replace_cart) => request("cart/items", "POST", { dish_id, quantity, replace_cart }),
      "Added to your order",
      done,
    );
  }
  function quantity(dish_id: string, n: number) {
    return change(
      () => request(`cart/items/${dish_id}`, "PATCH", { quantity: n }),
      n ? "Quantity updated" : "Dish removed",
    );
  }
  function again(id: string) {
    return change(
      (replace) => request(`orders/${id}/again`, "POST", { replace }),
      "Order added",
      () => location.assign("/checkout"),
    );
  }
  return {
    cart,
    busy: busy || streaming,
    error,
    notice,
    add,
    quantity,
    again,
    refresh,
    update,
    setStreaming,
  };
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
        {state.error || state.notice}
      </div>
    </Context.Provider>
  );
}
export function useCart() {
  const state = useContext(Context);
  if (!state) throw Error("Missing cart");
  return state;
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
  const { cart, add, quantity, busy } = useCart();
  const line = cart?.items.find((i) => i.dish_id === dish.dish_id);
  return line ? (
    <Stepper value={line.quantity} change={(n) => quantity(dish.dish_id, n)} />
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
  );
}
export function Again({ id }: { id: string }) {
  const { again, busy } = useCart();
  return (
    <button type="button" className="btn secondary" disabled={busy} onClick={() => again(id)}>
      Order again
    </button>
  );
}
export function Lines({ items, edit = false }: { items: OrderView["items"]; edit?: boolean }) {
  const { quantity } = useCart();
  return (
    <ul className="divide-y divide-dashed divide-line">
      {items.map((item) => (
        <li key={item.dish_id} className="flex items-center gap-2.5 py-2.5 leading-snug">
          <span className="flex-1">
            {!edit && `${item.quantity} × `}
            {item.name}
          </span>
          {edit && <Stepper value={item.quantity} change={(n) => quantity(item.dish_id, n)} />}
          <b className="money min-w-[52px] text-right">{price(item.line_total)}</b>
        </li>
      ))}
    </ul>
  );
}

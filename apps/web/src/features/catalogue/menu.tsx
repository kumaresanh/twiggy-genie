"use client";
import type { Commerce } from "@twiggy/commerce";
import { ChevronDown, Search, ShieldCheck, X } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Modal } from "@/components/ui/dialog";
import { DishArt } from "@/components/ui/dish-art";
import { price, spice, versionOf } from "@/components/ui/food";
import { Add, Stepper, useCartActions } from "@/features/cart/cart";
import { CartPanel } from "@/features/cart/panel";
import { Allergens, Mark, Rating, tint } from "./cards";
import { groupMenu, placeProblem } from "./groups";

type MenuData = Awaited<ReturnType<Commerce["getMenu"]>>;
type Item = MenuData["dishes"][number];

function DishPopup({
  dish,
  place,
  limits,
  close,
}: {
  dish: Item;
  place: MenuData["restaurant"];
  limits: string;
  close: () => void;
}) {
  const [count, setCount] = useState(1);
  const { busy, error, add } = useCartActions();
  const allergens = dish.allergens.join(", ").replaceAll("_", " ");
  return (
    <Modal title={dish.name} close={close}>
      <div className="popup-art" style={tint(place.cuisine)}>
        <DishArt name={dish.name} />
      </div>
      <div className="space-y-2.5 overflow-y-auto p-[22px]">
        <h2>
          <Mark kind={dish.veg_type} /> {dish.name}
        </h2>
        <p className="flex flex-wrap items-center gap-x-4">
          <b className="money text-xl">{price(dish.price)}</b>
          <Rating value={dish.rating} />
          {spice[dish.spice_level]} <span>{dish.prep_minutes} min to cook</span>
        </p>
        <p className="text-muted">
          {place.name}. {allergens ? `Contains ${allergens}.` : "No listed allergens."}
        </p>
        <div
          className={`flex gap-3 rounded-xl p-3 ${dish.orderable ? "bg-leaftint" : "bg-chillitint"}`}
        >
          {dish.orderable ? <ShieldCheck className="text-leaf" /> : <X className="text-chilli" />}
          <div>
            <b>{dish.orderable ? "Fits you" : "Not for you"}</b>
            <p>
              {dish.blocked_reason} {limits}. Checks use dish names and menu labels.
            </p>
          </div>
        </div>
        {error && <p role="alert">{error}</p>}
      </div>
      {dish.orderable && (
        <div className="flex gap-3 border-t border-line px-[22px] py-3.5">
          <Stepper min={1} value={count} change={setCount} />
          <button
            className="btn flex-1 justify-between"
            type="button"
            disabled={busy}
            onClick={() =>
              add(dish.dish_id, count, () => {
                if (new URLSearchParams(location.search).get("dish") === dish.dish_id) close();
              })
            }
          >
            Add <span>{price(count * dish.price)}</span>
          </button>
        </div>
      )}
    </Modal>
  );
}

function open(dish: Item, button: HTMLButtonElement) {
  button.focus({ preventScroll: true });
  const url = new URL(location.href);
  url.searchParams.set("dish", dish.dish_id);
  history.pushState({ fromMenu: true }, "", url);
}

function close() {
  if (history.state?.fromMenu) return history.back();
  const url = new URL(location.href);
  url.searchParams.delete("dish");
  history.replaceState(null, "", url);
}

export function Menu({ menu, limits }: { menu: MenuData; limits: string }) {
  const [filter, setFilter] = useState("");
  const { groups, blocked } = groupMenu(menu.dishes, filter);
  const isShut = !!placeProblem(menu.dishes);
  const id = useSearchParams().get("dish");
  const selected = menu.dishes.find((dish) => dish.dish_id === id);
  return (
    <>
      <div className="stickybar border-y border-line">
        <div className="wrap flex items-center gap-[18px]">
          <div className="sideways flex-1">
            {[...groups.keys()].map((name) => (
              <a
                href={`#${name.replaceAll(" ", "-")}`}
                className="rounded-lg px-3 py-1.5 font-medium hover:bg-lilac"
                key={name}
              >
                {name}
              </a>
            ))}
          </div>
          <label className="search menu-search">
            <Search />
            <input
              type="search"
              aria-label="Search this menu"
              placeholder="Search this menu"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
          </label>
        </div>
      </div>
      <div className="wrap two">
        <div className="pt-2">
          {[...groups].map(([name, versions]) => (
            <article className="dish" key={name} id={name.replaceAll(" ", "-")}>
              <button
                type="button"
                className="drawing"
                aria-label={`About ${name}`}
                style={tint(menu.restaurant.cuisine)}
                onClick={(event) => {
                  if (versions[0]) open(versions[0], event.currentTarget);
                }}
              >
                <DishArt name={name} />
              </button>
              <div>
                <h3>{name}</h3>
                <ul>
                  {versions.map((dish) => (
                    <li key={dish.dish_id}>
                      <Mark kind={dish.veg_type} />
                      <button type="button" onClick={(event) => open(dish, event.currentTarget)}>
                        {versionOf(dish.name)}
                      </button>
                      <span className="heat text-muted">
                        {spice[dish.spice_level]}
                        <Allergens values={dish.allergens} />
                      </span>
                      <Rating value={dish.rating} />
                      <b className="money">{price(dish.price)}</b>
                      <Add dish={dish} />
                    </li>
                  ))}
                </ul>
              </div>
            </article>
          ))}
          {!groups.size && !(isShut && blocked.length > 0) && (
            <p className="py-3 text-muted" role="status">
              {filter
                ? `No dish here matches “${filter}”.`
                : "No dish here fits your diet and allergies."}
            </p>
          )}
          {blocked.length > 0 && (
            <details className="blocked" open={!!filter}>
              <summary className="row cursor-pointer p-4 font-semibold">
                {blocked.length}{" "}
                {isShut
                  ? "dishes on the menu"
                  : blocked.length === 1
                    ? "dish doesn’t fit you"
                    : "dishes don’t fit you"}{" "}
                <span className="flex items-center gap-1 text-muted">
                  {isShut ? "Look inside" : "See why"} <ChevronDown />
                </span>
              </summary>
              <ul>
                {blocked.map((dish) => (
                  <li key={dish.dish_id}>
                    <Mark kind={dish.veg_type} />
                    <button type="button" onClick={(event) => open(dish, event.currentTarget)}>
                      {dish.name}
                    </button>
                    <span className="text-chilli">
                      {isShut ? <Allergens values={dish.allergens} /> : dish.blocked_reason}
                    </span>
                    <b className="money">{price(dish.price)}</b>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
        <CartPanel />
      </div>
      {selected && (
        <DishPopup
          key={selected.dish_id}
          dish={selected}
          place={menu.restaurant}
          limits={limits}
          close={close}
        />
      )}
      {id && !selected && (
        <Modal title="Dish unavailable" close={close}>
          <h2 className="p-6">Dish unavailable</h2>
        </Modal>
      )}
    </>
  );
}

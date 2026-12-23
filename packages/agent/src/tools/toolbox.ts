import {
  type AddToCartInput,
  addToCartInput,
  type CartView,
  menuInput,
  noInput,
  type OrderView,
  orderInput,
  previewInput,
  type SearchInput,
  searchInput,
  type UpdateCartItemInput,
  updateCartItemInput,
} from "@twiggy/core";
import { tool } from "ai";
import { showPreview } from "../actions.ts";
import {
  type ConversationState,
  dishesInMenu,
  dishesInOrder,
  dishesInSearch,
  type KnownDish,
  remember,
} from "../memory/state.ts";
import { limitChange, limitPreview, limitSearch, type Wishes } from "../policy/limits.ts";
import { SEE_ABOVE, statusOf } from "../prompts/replies.ts";
import { type InputOf, type OutputOf, Refusal, type ToolName, type Twiggy } from "./connection.ts";
import {
  cartSummary,
  menuSummary,
  orderSummary,
  previewSummary,
  searchSummary,
} from "./summary.ts";

/** Several calls fit in one step of the model, so steps alone do not bound the work. */
const MAX_CALLS = 10;

/** What one message may do, and what it has done so far. */
export interface Turn {
  state: ConversationState;
  /** A copy, because a preview in the middle of a message must not lift its limits. */
  readonly wishes: Wishes;
  readonly cartBefore: CartView;
  cart: CartView;
  /** From the user's own words, see policy/permission.ts. */
  readonly cancellable: ReadonlySet<string>;
  readonly mayReplaceCart: boolean;
  readonly mayRemoveDish: boolean;
  /** The cart changed after the last preview, so the user has not seen it as it is now. */
  needsPreview: boolean;
  /** What code says about the last tool when the model says nothing. */
  outcome: string | null;
  cancelled: boolean;
}

const say = (value: string) => ({ type: "text" as const, value });

/**
 * The tools the model may use. `place_order` is not one of them: only code calls it, after the
 * user's own yes to a preview from an earlier message. Prompts cannot talk around a missing tool.
 */
export async function createToolbox(twiggy: Twiggy, turn: Turn) {
  const { state, wishes } = turn;
  const knownBefore = new Set(state.known.map(({ dish_id }) => dish_id));
  const added = new Set<string>();
  let calls = 0;
  let onlyAlternatives = false;

  function call<Name extends ToolName>(name: Name, input: InputOf<Name>): Promise<OutputOf<Name>> {
    calls += 1;
    if (calls > MAX_CALLS) {
      throw new Refusal("ENOUGH", "That is enough for one message. Tell the user what you found.");
    }
    return twiggy.call(name, input);
  }

  function learn(found: KnownDish[]) {
    state.known = remember(state.known, found);
    turn.outcome = SEE_ABOVE;
  }

  function report(order: OrderView) {
    turn.outcome = statusOf(order);
    return order;
  }

  /** From the first attempt on, an earlier preview in this message no longer counts. */
  async function changeCart(
    removesDish: boolean,
    change: () => Promise<CartView>,
  ): Promise<CartView> {
    if (removesDish && !turn.mayRemoveDish) {
      throw new Refusal("ASK_FIRST", "Ask the user before removing or swapping a dish.");
    }
    if (state.waitingFor) {
      state.waitingFor = null;
      turn.needsPreview = true;
    }
    const cart = await change();
    turn.cart = cart;
    turn.needsPreview = cart.items.length > 0;
    turn.outcome = SEE_ABOVE;
    return cart;
  }

  function assertMayAdd(dishId: string) {
    if (!state.known.some(({ dish_id }) => dish_id === dishId)) {
      throw new Refusal("DISH_NOT_FOUND", "Find the dish with a search or a menu first.");
    }
    if (onlyAlternatives && !knownBefore.has(dishId)) {
      throw new Refusal("ASK_FIRST", "This is not what the user asked for. Offer it and ask.");
    }
    if (added.has(dishId)) {
      throw new Refusal("ALREADY_ADDED", "This dish is in the cart now. Do not add it again.");
    }
  }

  const tools = {
    search_restaurants: tool({
      description: await twiggy.describe("search_restaurants"),
      inputSchema: searchInput,
      execute: async (input) => {
        const view = await call("search_restaurants", input);
        const found = dishesInSearch(view);
        learn(found);
        state.shown = found.map(({ dish_id }) => dish_id);
        onlyAlternatives = view.match === "alternatives";
        return view;
      },
      toModelOutput: ({ output }) => say(searchSummary(output)),
    }),
    get_menu: tool({
      description: await twiggy.describe("get_menu"),
      inputSchema: menuInput,
      execute: async (input) => {
        const view = await call("get_menu", input);
        learn(dishesInMenu(view));
        return view;
      },
      toModelOutput: ({ output }) => say(menuSummary(output)),
    }),
    add_to_cart: tool({
      description: await twiggy.describe("add_to_cart"),
      inputSchema: addToCartInput,
      execute: (input) =>
        changeCart(!!input.replaces_dish_id, async () => {
          assertMayAdd(input.dish_id);
          try {
            const cart = await call("add_to_cart", input);
            added.add(input.dish_id);
            return cart;
          } catch (error) {
            if (error instanceof Refusal && error.code === "CART_RESTAURANT_CONFLICT") {
              state.replacing = true;
            }
            throw error;
          }
        }),
      toModelOutput: ({ output }) => say(`Cart ${cartSummary(output)}`),
    }),
    update_cart_item: tool({
      description: await twiggy.describe("update_cart_item"),
      inputSchema: updateCartItemInput,
      execute: (input) => changeCart(input.quantity === 0, () => call("update_cart_item", input)),
      toModelOutput: ({ output }) => say(`Cart ${cartSummary(output)}`),
    }),
    preview_order: tool({
      description: await twiggy.describe("preview_order"),
      inputSchema: previewInput,
      execute: async (input) => {
        const preview = await showPreview(state, () => call("preview_order", input));
        turn.cart = preview;
        turn.needsPreview = false;
        turn.outcome = SEE_ABOVE;
        return preview;
      },
      toModelOutput: ({ output }) => say(previewSummary(output)),
    }),
    track_order: tool({
      description: await twiggy.describe("track_order"),
      inputSchema: orderInput,
      execute: async (input) => report(await call("track_order", input)),
      toModelOutput: ({ output }) => say(orderSummary(output)),
    }),
    cancel_order: tool({
      description: await twiggy.describe("cancel_order"),
      inputSchema: orderInput,
      execute: async (input) => {
        if (!turn.cancellable.has(input.order_id)) {
          throw new Refusal("NOT_ASKED", "The user has not asked to cancel this order. Ask them.");
        }
        const order = report(await call("cancel_order", input));
        state.cancelling = false;
        turn.cancelled = true;
        return order;
      },
      toModelOutput: ({ output }) => say(orderSummary(output)),
    }),
    get_past_orders: tool({
      description: await twiggy.describe("get_past_orders"),
      inputSchema: noInput,
      execute: async () => {
        const past = await call("get_past_orders", {});
        learn(past.orders.flatMap(dishesInOrder));
        return past;
      },
      toModelOutput: ({ output }) =>
        say(output.orders.slice(0, 5).map(orderSummary).join("\n") || "No past orders."),
    }),
  };

  const limitsFor = (quantity: number, rewrites: string | undefined) =>
    limitChange(
      { avoid: state.avoid, wishes },
      { quantity, rewrites, now: turn.cart.items, before: turn.cartBefore.items },
    );

  /**
   * Runs before a tool does, so the trace shows the limits that really applied. For cart changes
   * only the ids and the quantity come from the model.
   */
  const applyLimits = {
    search_restaurants: (input: SearchInput) => limitSearch(input, { avoid: state.avoid, wishes }),
    add_to_cart: ({ dish_id, quantity, replaces_dish_id }: AddToCartInput): AddToCartInput => ({
      dish_id,
      quantity,
      replace_cart: turn.mayReplaceCart,
      ...(replaces_dish_id && { replaces_dish_id }),
      ...limitsFor(quantity, replaces_dish_id),
    }),
    update_cart_item: ({ dish_id, quantity }: UpdateCartItemInput): UpdateCartItemInput => ({
      dish_id,
      quantity,
      ...limitsFor(quantity, dish_id),
    }),
    preview_order: (input: InputOf<"preview_order">) =>
      limitPreview({ avoid: state.avoid, wishes }, input),
  };

  return { tools, applyLimits };
}

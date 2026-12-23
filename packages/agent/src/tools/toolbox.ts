import {
  type AddToCartInput,
  addToCartInput,
  type CartView,
  menuInput,
  noInput,
  orderInput,
  type PreviewInput,
  previewInput,
  type SearchInput,
  searchInput,
  updateCartItemInput,
} from "@twiggy/core";
import { tool } from "ai";
import {
  type ConversationState,
  dishesInMenu,
  dishesInOrder,
  dishesInSearch,
  type KnownDish,
  remember,
} from "../memory/state.ts";
import { limitAvoid, limitSearch, wishProblem } from "../policy/limits.ts";
import { Refusal, type Twiggy } from "./connection.ts";
import {
  cartSummary,
  menuSummary,
  orderSummary,
  previewSummary,
  searchSummary,
} from "./summary.ts";

const ASKS_TO_CANCEL = /\b(?:cancel|radd|call\s+off)\b/i;

/** What one message has done so far. The conversation state is changed in place. */
export interface Turn {
  /** This message and the user's one before it, so "cancel it", "which one?", "the dosa" works. */
  recentWords: string;
  state: ConversationState;
  cart: CartView;
  cartTotalAtStart: number;
  /** The cart changed after the last preview, so the user has not seen it as it is now. */
  needsPreview: boolean;
  usedTools: boolean;
}

const say = (value: string) => ({ type: "text" as const, value });

/**
 * The tools the model may use. `place_order` is not one of them: only code calls it, after the
 * user's own yes to a preview from an earlier message. Prompts cannot talk around a missing tool.
 */
export async function createToolbox(twiggy: Twiggy, turn: Turn) {
  const { state } = turn;

  function show(found: KnownDish[]) {
    state.known = remember(state.known, found);
    state.shown = found.map((dish) => dish.dish_id);
    turn.usedTools = true;
  }

  function changed(cart: CartView) {
    turn.cart = cart;
    turn.needsPreview = cart.items.length > 0;
    turn.usedTools = true;
    state.waitingFor = null;
    return cart;
  }

  /** Refuses invented dishes, and anything outside what the user asked for in the chat. */
  function assertWanted(dishId: string, added: number) {
    const dish = state.known.find(({ dish_id }) => dish_id === dishId);
    if (!dish) {
      throw new Refusal("DISH_NOT_FOUND", "Find the dish with a search or a menu first.");
    }
    const addedSoFar = Math.max(0, turn.cart.total - turn.cartTotalAtStart);
    const problem = wishProblem(dish, added, addedSoFar, state.wishes);
    if (problem) {
      throw new Refusal(
        "OVER_LIMIT",
        `${problem} Choose another dish, or ask the user for a new limit.`,
      );
    }
  }

  const quantityOf = (dishId: string) =>
    turn.cart.items.find(({ dish_id }) => dish_id === dishId)?.quantity ?? 0;

  const tools = {
    search_restaurants: tool({
      description: await twiggy.describe("search_restaurants"),
      inputSchema: searchInput,
      execute: async (input) => {
        const view = await twiggy.call("search_restaurants", input);
        show(dishesInSearch(view));
        return view;
      },
      toModelOutput: ({ output }) => say(searchSummary(output)),
    }),
    get_menu: tool({
      description: await twiggy.describe("get_menu"),
      inputSchema: menuInput,
      execute: async (input) => {
        const view = await twiggy.call("get_menu", input);
        show(dishesInMenu(view));
        return view;
      },
      toModelOutput: ({ output }) => say(menuSummary(output)),
    }),
    add_to_cart: tool({
      description: await twiggy.describe("add_to_cart"),
      inputSchema: addToCartInput,
      execute: async (input) => {
        assertWanted(input.dish_id, input.quantity);
        return changed(await twiggy.call("add_to_cart", input));
      },
      toModelOutput: ({ output }) => say(`Cart ${cartSummary(output)}`),
    }),
    update_cart_item: tool({
      description: await twiggy.describe("update_cart_item"),
      inputSchema: updateCartItemInput,
      execute: async (input) => {
        const more = input.quantity - quantityOf(input.dish_id);
        if (more > 0) assertWanted(input.dish_id, more);
        return changed(await twiggy.call("update_cart_item", input));
      },
      toModelOutput: ({ output }) => say(`Cart ${cartSummary(output)}`),
    }),
    preview_order: tool({
      description: await twiggy.describe("preview_order"),
      inputSchema: previewInput,
      execute: async (input) => {
        const preview = await twiggy.call("preview_order", input);
        turn.cart = preview;
        turn.needsPreview = false;
        turn.usedTools = true;
        state.waitingFor = preview.confirmation_id;
        state.wishes = {};
        return preview;
      },
      toModelOutput: ({ output }) => say(previewSummary(output)),
    }),
    track_order: tool({
      description: await twiggy.describe("track_order"),
      inputSchema: orderInput,
      execute: (input) => twiggy.call("track_order", input),
      toModelOutput: ({ output }) => say(orderSummary(output)),
    }),
    cancel_order: tool({
      description: await twiggy.describe("cancel_order"),
      inputSchema: orderInput,
      execute: (input) => {
        if (!ASKS_TO_CANCEL.test(turn.recentWords)) {
          throw new Refusal("NOT_ASKED", 'The user must say "cancel my order" first. Ask them.');
        }
        return twiggy.call("cancel_order", input);
      },
      toModelOutput: ({ output }) => say(orderSummary(output)),
    }),
    get_past_orders: tool({
      description: await twiggy.describe("get_past_orders"),
      inputSchema: noInput,
      execute: async () => {
        const past = await twiggy.call("get_past_orders", {});
        state.known = remember(state.known, past.orders.flatMap(dishesInOrder));
        return past;
      },
      toModelOutput: ({ output }) =>
        say(output.orders.slice(0, 5).map(orderSummary).join("\n") || "No past orders."),
    }),
  };

  /** Runs before a tool does, so the trace shows the limits that really applied. */
  const applyLimits = {
    search_restaurants: (input: SearchInput) => limitSearch(input, state),
    add_to_cart: (input: AddToCartInput) => ({
      ...input,
      ...limitAvoid(input, state.avoid),
    }),
    preview_order: (input: PreviewInput) => ({ ...input, ...limitAvoid(input, state.avoid) }),
  };

  return { tools, applyLimits };
}

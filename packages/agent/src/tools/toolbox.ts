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
import { z } from "zod";
import { showPreview } from "../actions/checkout.ts";
import {
  type ConversationState,
  dishesInMenu,
  dishesInOrder,
  dishesInSearch,
  dishesNearby,
  type KnownDish,
  remember,
} from "../memory/state.ts";
import { limitChange, limitPreview, limitSearch, type Wishes } from "../policy/limits.ts";
import { newNearest, type Offer, toReplaceCart, toTakeNearest } from "../policy/offer.ts";
import { wholeRequest } from "../policy/request.ts";
import { TOPICS, type Topic } from "../policy/topics.ts";
import {
  found,
  nextStep,
  replaceCart,
  SEE_ABOVE,
  statusOf,
  takeNearest,
  WHICH_ONE,
} from "../prompts/replies.ts";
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
  readonly text: string;
  state: ConversationState;
  /** A copy, because a preview in the middle of a message must not lift its limits. */
  readonly wishes: Wishes;
  readonly cartBefore: CartView;
  cart: CartView;
  /** The cart changed after the last preview, so the user has not seen it as it is now. */
  needsPreview: boolean;
  /** What code asks at the end, so that a plain yes can only mean this. See `state.open`. */
  question: string | null;
  /** What code says after the last tool: why it was refused, what it missed, how an order is. */
  tell: string | null;
  /** What the model wants code to explain, such as who Genie is. */
  topic: Topic | null;
  /** What the user can do about that. The model's own question takes its place. */
  next: string | null;
  /** What code says about the last tool when nothing else is said. */
  outcome: string | null;
}

/** This reply ends with a preview, made by code or by the model, and a yes must mean only that. */
export const hasPreview = ({ needsPreview, state }: Turn) =>
  needsPreview || state.open?.about === "preview";

const say = (value: string) => ({ type: "text" as const, value });

/**
 * The tools the model may use. `place_order` and `cancel_order` are not among them: nobody can undo
 * these, so only code calls them, after the user's own words. A prompt cannot talk around a missing
 * tool. The model may change the cart freely, because the user sees it before saying yes.
 */
export async function createToolbox(twiggy: Twiggy, turn: Turn) {
  const { state, wishes } = turn;
  const knownBefore = new Set(state.known.map(({ dish_id }) => dish_id));
  const added = new Set<string>();
  let calls = 0;
  let onlyAlternatives = false;

  async function call<Name extends ToolName>(
    name: Name,
    input: InputOf<Name>,
  ): Promise<OutputOf<Name>> {
    calls += 1;
    if (calls > MAX_CALLS) {
      throw new Refusal("ENOUGH", "That is enough for one message. Tell the user what you found.");
    }
    turn.tell = null;
    turn.next = null;
    try {
      return await twiggy.call(name, input);
    } catch (error) {
      if (error instanceof Refusal) turn.tell = error.message;
      throw error;
    }
  }

  function learn(dishes: KnownDish[]) {
    state.known = remember(state.known, dishes);
    turn.outcome = `${SEE_ABOVE} ${WHICH_ONE}`;
  }

  function report(order: OrderView) {
    turn.tell = statusOf(order);
    return order;
  }

  function ask(offer: Offer | null, question: string | null) {
    // A preview from earlier in this message is still on the screen, so it comes again at the end.
    if (state.open?.about === "preview") turn.needsPreview = true;
    state.open = offer && { about: "offer", offer };
    turn.question = question;
  }

  /** From the first attempt on, an earlier preview in this message no longer counts. */
  async function changeCart(change: () => Promise<CartView>): Promise<CartView> {
    if (state.open?.about === "preview") {
      state.open = null;
      turn.needsPreview = true;
    }
    const cart = await change();
    turn.cart = cart;
    turn.needsPreview = cart.items.length > 0;
    return cart;
  }

  function assertMayAdd(dishId: string): KnownDish {
    const dish = state.known.find(({ dish_id }) => dish_id === dishId);
    if (!dish) {
      throw new Refusal("DISH_NOT_FOUND", "Find the dish with a search or a menu first.");
    }
    if (onlyAlternatives && !knownBefore.has(dishId)) {
      throw new Refusal("ASK_FIRST", "This is not what the user asked for. Offer it and ask.");
    }
    if (added.has(dishId)) {
      throw new Refusal("ALREADY_ADDED", "This dish is in the cart now. Do not add it again.");
    }
    return dish;
  }

  const tools = {
    search_restaurants: tool({
      description: await twiggy.describe("search_restaurants"),
      inputSchema: searchInput,
      execute: async (input) => {
        const view = await call("search_restaurants", input);
        const dishes = dishesInSearch(view);
        learn([...dishesNearby(view), ...dishes]);
        state.shown = dishes.map(({ dish_id }) => dish_id);
        onlyAlternatives = view.match === "alternatives";
        const nearest = newNearest(view.nearest, turn.cart);
        ask(nearest ? toTakeNearest(nearest, 1) : null, nearest ? takeNearest(nearest) : null);
        if (view.match !== "exact") {
          turn.tell = found(view, turn.text);
          turn.next = nextStep(view);
        }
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
        changeCart(async () => {
          const dish = assertMayAdd(input.dish_id);
          try {
            const cart = await call("add_to_cart", input);
            added.add(input.dish_id);
            return cart;
          } catch (error) {
            if (error instanceof Refusal && error.code === "CART_RESTAURANT_CONFLICT") {
              ask(toReplaceCart(input.dish_id, input.quantity), replaceCart(turn.cart, dish));
            }
            throw error;
          }
        }),
      toModelOutput: ({ output }) => say(`Cart ${cartSummary(output)}`),
    }),
    update_cart_item: tool({
      description: await twiggy.describe("update_cart_item"),
      inputSchema: updateCartItemInput,
      execute: (input) => changeCart(() => call("update_cart_item", input)),
      toModelOutput: ({ output }) => say(`Cart ${cartSummary(output)}`),
    }),
    preview_order: tool({
      description: await twiggy.describe("preview_order"),
      inputSchema: previewInput,
      execute: async (input) => {
        const preview = await showPreview(state, () => call("preview_order", input));
        turn.cart = preview;
        turn.needsPreview = false;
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
    /** Genie's own, not one of Twiggy's MCP tools: the model picks the topic, code has the words. */
    answer_about: tool({
      description:
        "For everything that is not a dish, the cart or an order. Pick the topic, and Twiggy writes the answer.",
      inputSchema: z.object({ topic: z.enum(TOPICS) }),
      execute: async ({ topic }) => {
        turn.topic = topic;
        return "Twiggy tells the user this right now. Do not repeat it.";
      },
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
    search_restaurants: ({ query, ...input }: SearchInput) =>
      limitSearch(
        { ...input, ...(query && { query: wholeRequest(query, turn.text) }) },
        { avoid: state.avoid, wishes },
      ),
    add_to_cart: ({ dish_id, quantity, replaces_dish_id }: AddToCartInput): AddToCartInput => ({
      dish_id,
      quantity,
      replace_cart: false,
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

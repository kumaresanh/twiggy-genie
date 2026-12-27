import type {
  AddToCartInput,
  CartView,
  MenuView,
  OrderView,
  PlaceOrderView,
  PreviewInput,
  PreviewView,
  SearchInput,
  SearchView,
  ShareView,
  UpdateCartItemInput,
} from "@twiggy/core";
import type { UIMessage } from "ai";
import type { OpenQuestion } from "./memory/state.ts";

/**
 * What a chat message looks like in the browser and in the database. A tool step is a part named
 * `tool-<name>`. When a rule refuses it, the state is `output-error` and `errorText` has the reason.
 */
export type GenieMessage = UIMessage<GenieMetadata, Record<string, never>, GenieTools>;

/** What the page says for the user when a preview is too old. It must never count as a yes. */
export const CHECK_AGAIN = "Check my cart again";

type Step<Input, Output> = { input: Input; output: Output };
type OrderId = { order_id: string };

export type GenieTools = {
  search_restaurants: Step<SearchInput, SearchView>;
  get_menu: Step<{ restaurant_id: string }, MenuView>;
  add_to_cart: Step<AddToCartInput, CartView>;
  update_cart_item: Step<UpdateCartItemInput, CartView>;
  view_cart: Step<Record<string, never>, CartView>;
  share_cart: Step<Record<string, never>, ShareView>;
  preview_order: Step<PreviewInput, PreviewView>;
  place_order: Step<{ confirmation_id: string }, PlaceOrderView>;
  track_order: Step<OrderId, OrderView>;
  cancel_order: Step<OrderId, OrderView>;
  get_past_orders: Step<Record<string, never>, { orders: OrderView[] }>;
};

/** Measured by the server and sent when a reply ends. */
export interface GenieMetadata {
  /** Null when no model was needed, for example after "yes". */
  model: string | null;
  inputTokens: number;
  outputTokens: number;
  /** Sentences of the model that were not shown, because code could not vouch for them. */
  leftOut: number;
  latencyMs: number;
  /** Every call to Twiggy, also the ones that the page does not show. */
  toolCalls: number;
  /** What Genie waits for. The page never sends spoken words while an order depends on them. */
  open: OpenQuestion["about"] | null;
}

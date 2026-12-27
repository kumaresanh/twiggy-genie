import type { CartView, OrderView } from "@twiggy/core";
import type { OpenQuestion } from "../memory/state.ts";
import {
  meansEarlierOrder,
  namesDish,
  ordersChosen,
  ordersToCancel,
  readCancel,
} from "../policy/cancel.ts";
import * as replies from "../prompts/replies.ts";
import { declinePreview } from "./checkout.ts";
import { step, type Work, write, writeRefusal } from "./step.ts";

/** "Cancel it and order a dosa instead" goes on. "Cancel it, I ordered by mistake" does not. */
const GOES_ON =
  /(?:^\W*(?:please\s+)?(?:order|get\s+me|add|bring|i\s+(?:want|need))\b)|\binstead\b/i;

/**
 * Cancels, asks which order, or says why not. The model has no tool for this. Returns what is left
 * of the message to answer: all of it when it was about something else, or nothing.
 */
export async function cancelOrders(
  work: Work,
  { cart, orders }: { cart: CartView; orders: OrderView[] },
  open: OpenQuestion | null,
): Promise<string> {
  const { text, state, writer } = work;
  const asked = open?.about === "cancel" ? open.order_ids : [];
  const listed = orders.filter(({ order_id }) => asked.includes(order_id));
  const request = readCancel(text);
  const rest = request && GOES_ON.test(request.next) ? request.next : "";
  if (request) {
    const inCart = cart.items.map(({ name }) => name);
    if (namesDish(request, inCart)) return text;
    const isOrdering = open?.about === "preview" || open?.about === "offer";
    const isBusy = isOrdering || open?.about === "allergy" || inCart.length > 0;
    if (isBusy && !meansEarlierOrder(request, orders, isOrdering)) {
      await declinePreview(work);
      return rest;
    }
  }
  const found = request
    ? ordersToCancel(request.order, orders, listed)
    : listed.length > 0 && ordersChosen(text, listed);
  if (!found) return text;
  if (found === "keep") {
    write(writer, replies.NOTHING_CANCELLED);
    return "";
  }
  if (found.act === "tell") {
    write(writer, found.order ? replies.tooLate(found.order) : replies.NO_ORDER_TO_CANCEL);
    return "";
  }
  if (found.act === "ask") {
    state.open = { about: "cancel", order_ids: found.orders.map(({ order_id }) => order_id) };
    write(writer, replies.whichOrder(found.orders));
    return "";
  }
  for (const { order_id } of found.orders) {
    try {
      write(writer, replies.statusOf(await step(work, "cancel_order", { order_id })));
    } catch (error) {
      writeRefusal(writer, error);
    }
  }
  return rest;
}

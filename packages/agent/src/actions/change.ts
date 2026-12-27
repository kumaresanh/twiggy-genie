import { type CartView, languageOf } from "@twiggy/core";
import { type Change, linesMeant, meansEverything, readCartChange } from "../policy/cart-change.ts";
import { limitChange } from "../policy/limits.ts";
import * as replies from "../prompts/replies.ts";
import { preview } from "./checkout.ts";
import { step, type Work, write, writeRefusal } from "./step.ts";
import { swap } from "./swap.ts";

/** Changes to the cart that need no judgement. Each one ends in a preview or a reason. */

type Line = CartView["items"][number];

/**
 * "Make it two", "remove the first one", "swap the paneer for something milder". `asked` is the
 * change that Genie's last question was about, and `rest` has no safety limits any more: "make it
 * two, no peanuts". Returns whether that was the message.
 */
export async function changeCart(
  work: Work,
  { cart, rest, asked }: { cart: CartView; rest: string; asked: Change | undefined },
): Promise<boolean> {
  const { text, state, writer } = work;
  if (cart.items.length === 0) return false;
  const change = readCartChange(rest) ?? (asked && { ...asked, which: text });
  if (!change) return false;
  const lines = linesMeant(change.which, cart.items);
  const [line, another] = lines;
  if (!line) return false;
  if (another && !meansEverything(change.which)) {
    const { which: _, ...rest } = change;
    // An answer that still fits several dishes is a new message.
    if (asked) return false;
    state.open = { about: "line", change: rest };
    write(writer, replies.whichLine(lines, languageOf(text)));
    return true;
  }
  if ("wanted" in change) {
    await swap(work, cart, line, change.wanted);
    return true;
  }
  for (const each of lines) {
    const quantity = "to" in change ? change.to : Math.max(0, each.quantity + change.by);
    if (!(await setQuantity(work, cart, each, quantity))) return true;
  }
  await previewOrEmpty(work);
  return true;
}

/** Without a preview after a refusal, because its "yes" would order the old number. */
async function setQuantity(
  work: Work,
  { items }: CartView,
  { dish_id, name }: Line,
  quantity: number,
): Promise<boolean> {
  const limits = limitChange(work.state, {
    quantity,
    rewrites: dish_id,
    now: items,
    before: items,
  });
  try {
    await step(work, "update_cart_item", { dish_id, quantity, ...limits });
  } catch (error) {
    writeRefusal(work.writer, error);
    return false;
  }
  const language = languageOf(work.text);
  const done = quantity ? replies.quantityChanged(name, quantity, language) : null;
  write(work.writer, done ?? replies.removed([{ name }], language));
  return true;
}

async function previewOrEmpty(work: Work): Promise<void> {
  const now = await work.twiggy.call("view_cart", {});
  if (now.items.length > 0) return preview(work);
  write(work.writer, replies.cart(now));
}

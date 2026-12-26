import { type CartView, languageOf } from "@twiggy/core";
import { asksForGroup } from "../policy/together.ts";
import * as replies from "../prompts/replies.ts";
import { step, type Work, write, writeRefusal } from "./step.ts";

/** "Order with my friends": a link that friends use to add their own dishes to this cart. */
export async function shareCart(work: Work, cart: CartView): Promise<boolean> {
  const { text, writer } = work;
  if (!asksForGroup(text)) return false;
  const language = languageOf(text);
  try {
    const { link } = await step(work, "share_cart", {});
    write(writer, replies.groupLink(link, language));
  } catch (error) {
    writeRefusal(writer, error);
    if (cart.items.length === 0) write(writer, replies.QUESTION.vague[language]);
  }
  return true;
}

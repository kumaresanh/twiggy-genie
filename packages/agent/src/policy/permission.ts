import { hindiToLatin, type OrderView, wordsIn } from "@twiggy/core";
import { readConsent } from "./consent.ts";

/** "Cancel" as an instruction: at the start of a thought, or after words like "please" and "order". */
const CANCEL = new RegExp(
  [
    String.raw`(?:^|\b(?:please|pls|and|just|now|then|so|ok|okay|yes|haan|actually|sorry|you|to|bhai|genie|order|it|isko|ise|yeh?|usko|woh?)\s+)cancel\b(?!\s+(?:policy|fees?|charges?))`,
    String.raw`\bcall\s+(?:(?:it|this|that|(?:the|my)\s+order)\s+)?off\b`,
    String.raw`\border\s+radd\b`,
  ].join("|"),
  "i",
);
const REPLACE = new RegExp(
  [
    String.raw`\b(?:replace|clear|empty)\s+(?:(?:my|the|this|that)\s+)?(?:(?:old|current|whole)\s+)?(?:cart|order|it|them|that|everything|all)\b`,
    String.raw`\bstart\s+(?:over|again|fresh|a\s+new)\b|\bnew\s+cart\b`,
    String.raw`\bcart\s+(?:khali|saaf|clear|empty|hata)\b|\bsab\s+hata\b|\bbadal\s+(?:do|dijiye)\b`,
  ].join("|"),
  "i",
);
const REMOVE_DISH =
  /\b(?:swap|instead|replace|remove|change(?!\s+(?:(?:the|my)\s+)?(?:quantity|address|number|time)\b)|make\s+(?:it|that|this)\s+an?|(?:hata|badal)\s+(?:do|dijiye)|ki\s+jagah)\b/i;

/** Not instructions: they ask about something, or speak about a condition. */
const ASKS_ABOUT =
  /^\s*(?:how|why|what|when|where|which|who|should|shall|did|do|does|is|are|was|were|will\s+(?:it|i)|(?:can|could|may)\s+i|if|kya|kaise|kab|kyun?|kyon)\b/i;
const NEGATED =
  /\b(?:don['’]?t|do\s+not|won['’]?t|will\s+not|can['’]?t|not|never|no\s+(?:need|change|swap|replacement|removal)|without|mat|nahi|na\s+kar\w*)\b/i;
const POLITE_QUESTION = /^\s*(?:please|(?:can|could|will|would)\s+you)\b/i;
const FROM_THE_CART = /\bcart\b|\bfrom\s+(?:my|the)\b/i;

/** "I don't want it, cancel my order" is a clear request, so each part is read on its own. */
function requests(text: string, action: RegExp): boolean {
  const parts = hindiToLatin(text).match(/[^.,!?;\n]+[.,!?;\n]*/g) ?? [];
  return parts.some(
    (part) =>
      action.test(part.trim()) &&
      !NEGATED.test(part) &&
      !ASKS_ABOUT.test(part) &&
      (!part.includes("?") || POLITE_QUESTION.test(part)),
  );
}

const WHICH =
  /\b(?:first|second|third|last|latest|recent|newest|old(?:er|est)?|both|all|one|that|this|it|pehl[aei]|dusr[aei]|doosr[aei]|aakhri|wal[aei]|dono|sab|ord_\w+|\d+)\b/i;
const KEEP = /\b(?:keep|none|nothing|neither|leave|rehne|let)\b|\?/i;

export function asksToCancel(text: string): boolean {
  return requests(text, CANCEL) && !FROM_THE_CART.test(hindiToLatin(text));
}

/**
 * `pending`: the user asked to cancel in the message before, and Genie had to ask which order. Then
 * pointing at one is enough. `names` are the restaurants and dishes of the orders.
 */
export function mayCancel(text: string, pending: boolean, names: string[] = []): boolean {
  if (asksToCancel(text)) return true;
  const latin = hindiToLatin(text).toLowerCase();
  if (!pending || KEEP.test(latin) || NEGATED.test(latin) || readConsent(text) === "no") {
    return false;
  }
  const named = names.some((name) => latin.includes(name.toLowerCase()));
  return named || WHICH.test(latin) || readConsent(text) === "yes";
}

export function mayRemoveDish(text: string, lastReply: string): boolean {
  if (requests(text, REMOVE_DISH)) return true;
  if (readConsent(text) !== "yes") return false;
  // A yes answers only the last question, even if the reply also mentioned a swap.
  const question = hindiToLatin(lastReply)
    .trim()
    .split(/[.!?\n]/);
  const last = question.at(-2) ?? "";
  return lastReply.trimEnd().endsWith("?") && REMOVE_DISH.test(last) && !NEGATED.test(last);
}

/** `pending`: Genie could not add a dish because the cart holds another restaurant's food. */
export function mayReplaceCart(text: string, pending: boolean): boolean {
  return requests(text, REPLACE) || (pending && readConsent(text) === "yes");
}

export const canStillCancel = ({ status }: OrderView) =>
  status === "PLACED" || status === "ACCEPTED";

/** Words of a request to cancel that do not say which order is meant. */
const POINTS_NOWHERE = new Set(
  "cancel call off order orders my mine the a an it this that one ones please pls now just yes ok okay haan i want to need can could you will would me for from recent first second both all kar karo do dijiye mera meri isko ise yeh wala wali bhai genie sorry actually and thanks".split(
    " ",
  ),
);

/**
 * The orders a message can mean: those whose restaurant or dishes it names best, or all of them
 * when it names none. `isClear` is false when it uses words that fit no order.
 */
export function ordersMeant(
  text: string,
  orders: OrderView[],
): { orders: OrderView[]; isClear: boolean } {
  // History is newest first. Resolve "latest" before considering which orders are still open.
  const message = wordsIn(text);
  if (message.some((word) => /^(?:latest|last|newest|aakhri)$/.test(word))) {
    return { orders: orders.slice(0, 1), isClear: true };
  }
  const words = new Set(message.filter((word) => !POINTS_NOWHERE.has(word)));
  const scored = orders.map((order) => {
    const names = [order.restaurant.name, ...order.items.map(({ name }) => name)].join(" ");
    return { order, score: words.intersection(new Set(wordsIn(names))).size };
  });
  const best = Math.max(0, ...scored.map(({ score }) => score));
  return {
    orders: scored.filter(({ score }) => score === best).map(({ order }) => order),
    isClear: best > 0 || words.size === 0,
  };
}

import { wordsIn } from "@twiggy/core";

/** Only a plain yes places an order. "Yes but make it two" is a change, so it is neither. */
type Consent = "yes" | "no" | "neither";

const YES =
  "(?:yes|yeah|yep|yup|sure|ok|okay|confirm|confirmed|haa?n? ?ji|haan?|han|ji|th(?:ee|i)k (?:hai|h)|chalega|bilkul|pakka)";
const PLACE =
  "(?:go ahead|go for it|do it|proceed|checkout|check out|(?:place|confirm|book|send|order) (?:it|this|my order|the order|this order|order)|(?:ye |yeh )?order (?:karo|ka?r(?: ?do| ?dijiye)?|now)(?: na)?|ka?r ?do(?: (?:na|order))?|ka?r ?dijiye|bhej ?(?:do|dijiye)|manga ?(?:do|lo)|mangwa ?(?:do|lo))";
/**
 * These can start an answer. At the end they mean that more is coming: "ok so". "Ha" alone can be a
 * laugh, so it is only a yes with more: "ha kar do".
 */
const LINK = "(?:and|then|so|ha(?! ha))";
const POLITE =
  "(?:please|now|thanks|thank you|genie|bro|bhai|looks good|sounds good|perfect|great|that s (?:right|correct|fine|all))";
const NO =
  "(?:no|nope|nah|nahi|na|cancel|stop|wait|hold on|don t|do not|not now|not yet|never mind|nevermind|leave it|not (?:this|that)(?: one)?|(?:order )?rehne ?do|(?:order )?mat (?:karo|karna|mangao|mangwao)|(?:order )?nahi (?:chahiye|karna))";
const NO_TAIL =
  "(?:please|thanks|thank you|it|that|this|the order|my order|order|place|karo|now|yet|genie|bhai)";

const CLEAR_YES = new RegExp(
  `^(?:(?:${POLITE}|${LINK}) )*(?:${YES}|${PLACE})(?:(?: ${LINK})? (?:${YES}|${PLACE}|${POLITE}))*$`,
);
/** "Ok, thanks" and "ok, that's all" can also end a chat, so they are not enough to order. */
const GOODBYE =
  /^(?:(?:ok|okay|sure|th(?:ee|i)k (?:hai|h)|thanks|thank you|that s all|bhai|bro) ?)+$/;
const SAYS_THANKS = /\b(?:thanks|thank you|that s all)\b/;
const ORDER_NOW = new RegExp(
  `^(?:(?:${POLITE}|${LINK}|${YES}) )*${PLACE}(?: (?:${PLACE}|${POLITE}))*$`,
);
const CLEAR_NO = new RegExp(`^(?:${POLITE} )*${NO}(?: (?:${NO}|${NO_TAIL}))*$`);

/** Anything else, such as "?", "+" or a thumbs down, can turn a yes into something different. */
const HARMLESS = /[\p{L}\p{M}\p{N}\s.,!'’"“”…।-]|👍|🙏|👌|✅|😊|🙂|😀|😃|😄|🎉|❤/gu;

/** Nobody agrees in more letters than this. It also keeps the patterns above fast. */
const LONGEST_ANSWER = 80;

export const isPlainSpoken = (text: string) => text.replace(HARMLESS, "") === "";

export function readConsent(text: string): Consent {
  const words = wordsIn(text).join(" ");
  if (words.length > LONGEST_ANSWER) return "neither";
  if (GOODBYE.test(words) && SAYS_THANKS.test(words)) return "neither";
  if (CLEAR_YES.test(words)) return isPlainSpoken(text) ? "yes" : "neither";
  return CLEAR_NO.test(words) ? "no" : "neither";
}

const NAMES_THE_ORDER = /\b(?:place|confirm|book|send|my|the|this) order\b|\bcheck ?out\b/;
/** "Place the order" means what is in the cart, and is no yes to "Shall I replace your dishes?". */
export function asksToOrderCart(text: string): boolean {
  const words = wordsIn(text).join(" ");
  return (
    asksToOrder(text) && NAMES_THE_ORDER.test(words) && !new RegExp(`\\b${YES}\\b`).test(words)
  );
}

/** "Place the order" with a full cart asks for a preview. A bare "yes" may answer something else. */
export function asksToOrder(text: string): boolean {
  const words = wordsIn(text).join(" ");
  return words.length <= LONGEST_ANSWER && isPlainSpoken(text) && ORDER_NOW.test(words);
}

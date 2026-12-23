import { hindiToLatin } from "@twiggy/core";

/** Only a plain yes places an order. "Yes but make it two" is a change, so it is neither. */
type Consent = "yes" | "no" | "neither";

const YES =
  "(?:yes|yeah|yep|yup|sure|ok|okay|confirm|confirmed|haan? ?ji|haa?n|ji|theek hai|thik hai|bilkul|pakka)";
const PLACE =
  "(?:go ahead|do it|proceed|checkout|check out|(?:place|confirm|book|send|order) (?:it|this|my order|the order|this order|order)|(?:ye |yeh )?order (?:karo|kar(?: ?do| ?dijiye)?|now)(?: na)?|kar ?do(?: na)?|kar ?dijiye|manga ?(?:do|lo)|mangwa ?(?:do|lo))";
/** These can start an answer. At the end they mean that more is coming: "ok so". */
const LINK = "(?:and|then|so)";
const POLITE =
  "(?:please|now|thanks|thank you|genie|bro|bhai|looks good|sounds good|perfect|great|that s (?:right|correct|fine|all))";
const NO =
  "(?:no|nope|nah|nahi|na|cancel|stop|wait|hold on|don t|do not|not now|not yet|never mind|nevermind|leave it|rehne do|(?:order )?mat (?:karo|karna|mangao|mangwao)|(?:order )?nahi (?:chahiye|karna))";
const NO_TAIL =
  "(?:please|thanks|thank you|it|that|this|the order|my order|order|place|karo|now|yet|genie|bhai)";

const CLEAR_YES = new RegExp(
  `^(?:(?:${POLITE}|${LINK}) )*(?:${YES}|${PLACE})(?:(?: ${LINK})? (?:${YES}|${PLACE}|${POLITE}))*$`,
);
/** "Ok, thanks" and "ok, that's all" can also end a chat, so they are not enough to order. */
const GOODBYE = /^(?:(?:ok|okay|sure|theek hai|thik hai|thanks|thank you|that s all|bhai|bro) ?)+$/;
const SAYS_THANKS = /\b(?:thanks|thank you|that s all)\b/;
const ORDER_NOW = new RegExp(
  `^(?:(?:${POLITE}|${LINK}|${YES}) )*${PLACE}(?: (?:${PLACE}|${POLITE}))*$`,
);
const CLEAR_NO = new RegExp(`^(?:${POLITE} )*${NO}(?: (?:${NO}|${NO_TAIL}))*$`);

/** Anything else, such as "?", "+" or a thumbs down, can turn a yes into something different. */
const HARMLESS = /[\p{L}\p{M}\p{N}\s.,!'’"“”…।-]|👍|🙏|👌|✅|😊|🙂|😀|😃|😄|🎉|❤/gu;

/** Nobody agrees in more letters than this. It also keeps the patterns above fast. */
const LONGEST_ANSWER = 80;

/** Lower case words with single spaces, in Latin letters. */
function plain(text: string): string {
  return (
    hindiToLatin(text)
      .toLowerCase()
      .match(/[\p{L}\p{M}\p{N}]+/gu) ?? []
  ).join(" ");
}

export const isPlainSpoken = (text: string) => text.replace(HARMLESS, "") === "";

export function readConsent(text: string): Consent {
  const words = plain(text);
  if (words.length > LONGEST_ANSWER) return "neither";
  if (GOODBYE.test(words) && SAYS_THANKS.test(words)) return "neither";
  if (CLEAR_YES.test(words)) return isPlainSpoken(text) ? "yes" : "neither";
  return CLEAR_NO.test(words) ? "no" : "neither";
}

/** "Place the order" with a full cart asks for a preview. A bare "yes" may answer something else. */
export function asksToOrder(text: string): boolean {
  const words = plain(text);
  return words.length <= LONGEST_ANSWER && isPlainSpoken(text) && ORDER_NOW.test(words);
}

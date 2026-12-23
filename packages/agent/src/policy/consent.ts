/** Only a plain yes places an order. "Yes but make it two" is a change, so it is neither. */
type Consent = "yes" | "no" | "neither";

const YES =
  "(?:yes|yeah|yep|yup|sure|ok|okay|confirm|confirmed|haan? ?ji|haa?n|ji|theek hai|thik hai|bilkul|pakka|हाँ|हां|जी|ठीक है)";
const PLACE =
  "(?:go ahead|do it|proceed|checkout|check out|(?:place|confirm|book|send|order) (?:it|this|my order|the order|this order|order)|order (?:kar ?do|kar ?dijiye|now)|(?:ye |yeh )?order kar(?: ?do| ?dijiye)?|kar ?do|kar ?dijiye|mangwa ?do|मंगा दो|कर दो)";
const POLITE =
  "(?:please|now|and|then|so|thanks|thank you|genie|bro|bhai|looks good|sounds good|perfect|great|that s (?:right|correct|fine|all))";
const NO =
  "(?:no|nope|nah|nahi|na|cancel|stop|don t|do not|not now|never mind|nevermind|leave it|rehne do|mat karo|नहीं|मत करो)";
const NO_TAIL =
  "(?:please|thanks|thank you|it|that|this|the order|my order|order|place|karo|now|yet|genie)";

const CLEAR_YES = new RegExp(
  `^(?:${POLITE} )*(?:${YES}|${PLACE})(?: (?:${YES}|${PLACE}|${POLITE}))*$`,
);
const ORDER_NOW = new RegExp(`^(?:(?:${POLITE}|${YES}) )*${PLACE}(?: (?:${PLACE}|${POLITE}))*$`);
const CLEAR_NO = new RegExp(`^(?:${POLITE} )*${NO}(?: (?:${NO}|${NO_TAIL}))*$`);

/** Lower case words with single spaces: no punctuation, no emoji. */
function plain(text: string): string {
  return (text.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? []).join(" ");
}

export function readConsent(text: string): Consent {
  const words = plain(text);
  if (CLEAR_YES.test(words)) return "yes";
  return CLEAR_NO.test(words) ? "no" : "neither";
}

/** "Place the order" with a full cart asks for a preview. A bare "yes" may answer something else. */
export function asksToOrder(text: string): boolean {
  return ORDER_NOW.test(plain(text));
}

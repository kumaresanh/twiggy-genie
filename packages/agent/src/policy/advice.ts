import { hindiToLatin, isSmallTalk, wordsIn } from "@twiggy/core";
import type { KnownDish } from "../memory/state.ts";

/** "What should I eat?" wants an idea. What it may be about is read by `readMoment`. */
export const ASKS_FOR_IDEA =
  /\bwhat\s+(?:should|can|shall|do)\s+(?:i|we)\s+(?:eat|have|order|get)\b|\bwhat(?:['’]?s|\s+is)\s+good\b|\b(?:suggest|recommend)\b|\bsurprise\s+me\b|\b(?:you|u)\s+(?:choose|decide|pick)\b|\byour\s+choice\b|\bkya\s+kha(?:u|un|oon|ye|na\s+chahiye)\b|\baap\s+(?:batao|hi\s+choose)\b/i;
/** After an idea: "no, something else". */
export const WANTS_OTHER_IDEA =
  /^\W*(?:(?:no|nah|nope|nahi|naa?|ok|chalo)\W+)?(?:not\s+(?:that|this)(?:\s+one)?\W+)?(?:(?:show|give|suggest|tell)\s+(?:me\s+)?)?(?:(?:something|anything|what)\s+else|another\s+(?:idea|suggestion)|kuch\s+(?:aur|or|dusra))(?:\s+(?:please|batao|dikhao|do))?\W*$/i;
/** These leave the choice to Genie. The others want to hear the idea first. */
export const WANTS_IT_NOW =
  /\b(?:surprise\s+me|(?:you|u)\s+(?:choose|decide|pick)|your\s+choice|order|get|bring|mangwa\w*|manga\w*|khila\w*)\b/i;

const ASKS =
  /\bwh(?:ich|at)\b.*\b(?:pick|choose|recommend|suggest|prefer|better|best|should\s+i)\b|\b(?:kaun|kon)\s?s[aei]\b|\bcompare\b/i;
const WORDS = new Set(
  "pick choose prefer better compare both dono kaun kaunsa kaunse kaunsi kon konsa konse konsi sa first second lu loon lun do".split(
    " ",
  ),
);
const TWO = /\b(?:two|2|both|dono)\b|\bfirst\b.*\bsecond\b/i;

/**
 * "Which one would you pick?" or "compare the first two" about the list on the screen: how many of
 * its dishes are meant. Null when the message names anything else, like a dish or "cheapest".
 */
export function asksForAdvice(text: string, listed: number): number | null {
  const latin = hindiToLatin(text).toLowerCase();
  const isAdvice =
    ASKS.test(latin) && wordsIn(latin).every((word) => WORDS.has(word) || isSmallTalk(word));
  if (!isAdvice || listed === 0) return null;
  return TWO.test(latin) ? Math.min(2, listed) : listed;
}

/** The best rated one, and the cheaper of two equals. Code picks, so the reason is always true. */
export const bestOf = (dishes: KnownDish[]): KnownDish | undefined =>
  dishes
    .filter(({ rating }) => rating !== undefined)
    .toSorted((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || a.price - b.price)[0];

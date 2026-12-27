import { hindiToLatin, isSmallTalk, wordsIn } from "@twiggy/core";

/** Why Genie must ask first. */
export type Unclear = "vague" | "nothing_to_change";

const GREETING = new Set(
  "hi hello hey hii namaste genie there good morning afternoon evening bro bhai yaar how are you doing kaise ho aap".split(
    " ",
  ),
);

/** Words that change something, without naming it. */
const CHANGE = new Set(
  "make it that this them those these can could you add two three four five six seven eight nine ten double same again one more another ones first second third last quantity number change instead please and to the of for me now do teen char kar karo ek aur ise use isko usko wahi".split(
    " ",
  ),
);

/** Ends the question about an allergy without a food. Without it a chat could get stuck. */
const NOTHING_TO_AVOID =
  /\b(?:none|nothing|nope|nahi|never\s*mind|forget\s+it|skip|no\s+allerg\w*)\b|^\W*no\W*$/i;
export const hasNothingToAvoid = (text: string) => NOTHING_TO_AVOID.test(hindiToLatin(text));

/** "Where is my order?" says what it wants, although it names no food. */
const ASKS_FOR_FACTS = /\b(?:where|when|how|status|track|kahan?|kab)\b/i;

export function isGreeting(text: string): boolean {
  const words = wordsIn(text);
  return words.length > 0 && words.every((word) => GREETING.has(word));
}

/**
 * Code settles what needs no judgement, so it never depends on the model: an allergy it could not
 * read, nothing to search for, or a change when there is nothing to change. The last two are asked
 * only once, at the start of a chat. After that Genie acts on what it has.
 */
export function whatIsUnclear(
  message: string,
  context: { earlier: string[]; hasLimits: boolean; hasDishes: boolean },
): Unclear | null {
  if (!context.earlier.every(isGreeting)) return null;
  const words = wordsIn(message);
  const isChange = words.every((word) => CHANGE.has(word) || /^\d+$/.test(word));
  if (isChange && words.length > 0) return context.hasDishes ? null : "nothing_to_change";
  const isVague = !context.hasLimits && !ASKS_FOR_FACTS.test(message) && words.every(isSmallTalk);
  return isVague ? "vague" : null;
}

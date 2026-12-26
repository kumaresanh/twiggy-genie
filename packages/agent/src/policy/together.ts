import { hindiToLatin, isSmallTalk, wordsIn } from "@twiggy/core";

const FRIENDS = "(?:my\\s+|our\\s+)?(?:friends?|colleagues|flatmates|roommates)\\b";
const TOGETHER = new RegExp(
  [
    "\\bgroup\\s+(?:order|cart)\\w*\\b",
    "\\bshare\\s+(?:my\\s+|the\\s+|this\\s+)?(?:cart|order|link)\\b",
    `\\b(?:order|eat)\\w*\\s+(?:together(?:\\s+with\\s+${FRIENDS})?|with\\s+${FRIENDS})`,
    `\\b(?:invite|add|let)\\s+${FRIENDS}(?:\\s+(?:add|join|order|choose|pick)\\b)?`,
    "\\bdost(?:on)?\\s+ke\\s+sa+th\\b",
  ].join("|"),
  "i",
);

/** "Can I order together with my friends?" and nothing else. "Pizza for my friends" is a dish. */
export function asksForGroup(text: string): boolean {
  const latin = hindiToLatin(text);
  return TOGETHER.test(latin) && wordsIn(latin.replace(TOGETHER, " ")).every(isSmallTalk);
}

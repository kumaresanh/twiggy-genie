/** Why Genie must ask first. */
export type Unclear = "vague" | "nothing_to_change";

/** Words that say "I want food" without saying which. */
const VAGUE = new Set(
  "a an and any anything food something some eat eating order get give me my i im i'm am us we want need like would could can you please pls hungry starving nice good great best tasty yummy delicious special new different surprise recommend suggest suggestion suggestions to for of the now today tonight hi hello hey genie bro bhai kuch accha acha achha khana khane khila khilao do chahiye mujhe humein bhook bhookh lagi hai mangwa mangwao mangao batao kya ho karo ko ka ke ki dish meal".split(
    " ",
  ),
);

/** Words that change something, without naming it. */
const CHANGE = new Set(
  "make it that this them those these two three four five double same again one more another ones quantity change instead please and to the of for me now do kar karo ek aur isko usko".split(
    " ",
  ),
);

function wordsIn(text: string): string[] {
  return text.toLowerCase().match(/[\p{L}\p{M}']+|\d+/gu) ?? [];
}

/**
 * Code settles the two openings that need no judgement, so they never depend on the model: nothing
 * to search for, or a change when there is nothing to change. Later messages lean on the chat.
 */
export function whatIsUnclear(
  firstMessage: string,
  context: { hasLimits: boolean; hasDishes: boolean },
): Unclear | null {
  const words = wordsIn(firstMessage);
  if (words.length === 0) return "vague";
  if (!context.hasDishes && words.every((word) => CHANGE.has(word) || /^\d+$/.test(word))) {
    return "nothing_to_change";
  }
  return !context.hasLimits && words.every((word) => VAGUE.has(word)) ? "vague" : null;
}

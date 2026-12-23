import { hindiToLatin, mentionsUnknownAllergy } from "@twiggy/core";

/** Why Genie must ask first. */
export type Unclear = "vague" | "nothing_to_change" | "which_allergy";

const GREETING = new Set(
  "hi hello hey hii namaste genie there good morning afternoon evening bro bhai yaar".split(" "),
);

/** Words that say "I want food" without saying which. */
const VAGUE = new Set(
  "a an and any anything food something some eat eating order get give me my i im i'm am us we want need like would could can you please pls hungry starving nice good great best tasty yummy delicious special new different surprise recommend suggest suggestion suggestions to for of the now today tonight hi hello hey genie bro bhai kuch accha acha achha khana khane khila khilao do chahiye mujhe humein bhook bhookh lagi hai mangwa mangwao mangao batao kya ho karo ko ka ke ki dish meal yaar yar dude man namaste there morning afternoon evening".split(
    " ",
  ),
);

/** Words that change something, without naming it. */
const CHANGE = new Set(
  "make it that this them those these can could you add two three four five six seven eight nine ten double same again one more another ones first second third last quantity number change instead please and to the of for me now do teen char kar karo ek aur ise use isko usko wahi".split(
    " ",
  ),
);

function wordsIn(text: string): string[] {
  return (
    hindiToLatin(text)
      .toLowerCase()
      .match(/[\p{L}\p{M}']+|\d+/gu) ?? []
  );
}

const isGreeting = (text: string) => wordsIn(text).every((word) => GREETING.has(word));

/**
 * Code settles what needs no judgement, so it never depends on the model: an allergy it could not
 * read, nothing to search for, or a change when there is nothing to change. The last two are asked
 * only once, at the start of a chat. After that Genie acts on what it has.
 */
export function whatIsUnclear(
  message: string,
  context: { earlier: string[]; hasLimits: boolean; hasDishes: boolean },
): Unclear | null {
  if (mentionsUnknownAllergy(message)) return "which_allergy";
  if (!context.earlier.every(isGreeting)) return null;
  const words = wordsIn(message);
  if (words.length === 0) return "vague";
  if (!context.hasDishes && words.every((word) => CHANGE.has(word) || /^\d+$/.test(word))) {
    return "nothing_to_change";
  }
  return !context.hasLimits && words.every((word) => VAGUE.has(word)) ? "vague" : null;
}

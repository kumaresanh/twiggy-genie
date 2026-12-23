import { hindiToLatin } from "@twiggy/core";

const PLACES = [
  /\b(?:first|1st|pehl[aei])\b/i,
  /\b(?:second|2nd|d(?:oo|u)sr[aei])\b/i,
  /\b(?:third|3rd|teesr[aei])\b/i,
];
/** "Is the first one vegan?" chooses nothing. */
const NOT_A_CHOICE =
  /\?|^\s*(?:is|are|does|do|what|how|why|which|can|tell)\b|\b(?:not|no|nahi|don['’]?t)\b/i;
/** More words than this say something besides the choice. */
const LONGEST_CHOICE_WORDS = 8;

/** "I'll take the first one" as a place in the list on the screen, from 0. Null when unclear. */
export function readChoice(text: string): number | null {
  const latin = hindiToLatin(text);
  if (latin.trim().split(/\s+/).length > LONGEST_CHOICE_WORDS || NOT_A_CHOICE.test(latin))
    return null;
  const [only, ...more] = PLACES.flatMap((place, index) => (place.test(latin) ? [index] : []));
  return only !== undefined && more.length === 0 ? only : null;
}

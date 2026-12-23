import { hindiToLatin } from "@twiggy/core";

const PLACES = [
  /\b(?:first|1st|pehl[aei])\b/i,
  /\b(?:second|2nd|d(?:oo|u)sr[aei])\b/i,
  /\b(?:third|3rd|teesr[aei])\b/i,
];
/** More words than this say something besides the choice. */
const LONGEST_CHOICE_WORDS = 8;

/** "I'll take the first one" as a place in the list on the screen, from 0. Null when unclear. */
export function readChoice(text: string): number | null {
  const latin = hindiToLatin(text);
  if (latin.trim().split(/\s+/).length > LONGEST_CHOICE_WORDS) return null;
  const named = PLACES.flatMap((place, index) => (place.test(latin) ? [index] : []));
  const [only] = named;
  return only !== undefined && named.length === 1 && !/\b(?:not|no|nahi|don['’]?t)\b/i.test(latin)
    ? only
    : null;
}

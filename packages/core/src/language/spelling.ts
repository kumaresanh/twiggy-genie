import { isSmallTalk } from "./small-talk.ts";

/** Everyday words that are one letter away from a food. "No beer" is not about beef. */
const EVERYDAY = new Set(
  "batter been beer beet better bitter button came carb card chaat custard dish finger fork game heat madam mild money mutter pani panic pasta pita same silk soda wish work".split(
    " ",
  ),
);

/** One letter too many, missing, wrong, or two letters swapped. */
function isOneSlip(a: string, b: string): boolean {
  let same = 0;
  while (same < a.length && a[same] === b[same]) same++;
  const [restA, restB] = [a.slice(same), b.slice(same)];
  const isSwap = restA[0] === restB[1] && restA[1] === restB[0];
  return (
    restA.slice(1) === restB ||
    restA === restB.slice(1) ||
    restA.slice(1) === restB.slice(1) ||
    (isSwap && restA.slice(2) === restB.slice(2))
  );
}

/** The words that were probably meant. None for a short or an everyday word. */
export function closestWords(word: string, words: Iterable<string>): string[] {
  if (word.length < 4 || EVERYDAY.has(word) || isSmallTalk(word)) return [];
  return [...words].filter((other) => other.length >= 4 && isOneSlip(word, other));
}

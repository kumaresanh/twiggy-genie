import { hindiToLatin } from "@twiggy/core";
import { isPlainSpoken } from "./consent.ts";

const NUMBERS = new Map(
  "one two three four five six seven eight nine ten"
    .split(" ")
    .map((word, index) => [word, index + 1]),
);
/** In Hindi "do" is two, but only in front of "kar do". */
const HINDI_NUMBERS = new Map([
  ["ek", 1],
  ["do", 2],
  ["teen", 3],
  ["char", 4],
  ["paanch", 5],
]);

const POLITE = "(?:please|ok|okay|yes|yeah|haan|no|and|but|par|lekin|actually|sorry|can you)";
const MAKE_IT = new RegExp(
  `^(?:${POLITE} )*(?:make|change) (?:it|that|this)(?: to)? (\\w+)(?: please)?$`,
);
const KAR_DO = new RegExp(`^(?:${POLITE} )*(?:(?:ise|isko|ye|yeh) )?(\\w+) kar (?:do|dijiye)$`);

/** "Make it two" needs no judgement when the cart has one dish. Null for anything less clear. */
export function readNewQuantity(text: string): number | null {
  if (!isPlainSpoken(text)) return null;
  const words = (
    hindiToLatin(text)
      .toLowerCase()
      .match(/[\p{L}\p{M}\p{N}]+/gu) ?? []
  ).join(" ");
  const english = MAKE_IT.exec(words)?.[1];
  const hindi = KAR_DO.exec(words)?.[1];
  const word = english ?? hindi ?? "";
  if (/^\d{1,2}$/.test(word)) return Number(word);
  return (english ? NUMBERS : HINDI_NUMBERS).get(word) ?? null;
}

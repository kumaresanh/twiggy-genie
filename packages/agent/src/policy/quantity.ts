import { numberWord, wordsIn } from "@twiggy/core";
import { isPlainSpoken } from "./consent.ts";

const POLITE = "(?:please|ok|okay|yes|yeah|haan|no|and|but|par|lekin|actually|sorry|can you)";
const MAKE_IT = new RegExp(
  `^(?:${POLITE} )*(?:make|change) (?:it|that|this)(?: to)? (\\w+)(?: please)?$`,
);
const KAR_DO = new RegExp(`^(?:${POLITE} )*(?:(?:ise|isko|ye|yeh) )?(\\w+) kar (?:do|dijiye)$`);

/** "Make it two" needs no judgement when the cart has one dish. Null for anything less clear. */
export function readNewQuantity(text: string): number | null {
  if (!isPlainSpoken(text)) return null;
  const words = wordsIn(text).join(" ");
  const english = MAKE_IT.exec(words)?.[1];
  const hindi = KAR_DO.exec(words)?.[1];
  const word = english ?? hindi ?? "";
  if (/^\d{1,2}$/.test(word)) return Number(word) || null;
  return numberWord(word, !!hindi) ?? null;
}

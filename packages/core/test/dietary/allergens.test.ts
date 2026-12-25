import { expect, test } from "vitest";
import { allergensIn, parseAllergens } from "../../src/index.ts";
import { dishes } from "../dataset.ts";

test("labels and everyday words map to the same allergens", () => {
  expect(parseAllergens(["Peanuts", "milk", "treenuts", "tree nuts", "tree_nut", "eggs"])).toEqual({
    known: ["peanut", "dairy", "tree_nut", "egg"],
    unverified: [],
  });
});

test.each([
  ["cashew nuts", "tree_nut"],
  ["dairy products", "dairy"],
  ["peanut allergy", "peanut"],
  ["Soy sauce", "soy"],
])("a phrase such as %s is understood", (phrase, allergen) => {
  const { known, unverified } = parseAllergens([phrase]);
  expect(known).toContain(allergen);
  expect(unverified).toEqual([]);
});

test("mixed lists keep unverified allergens and skip filler words", () => {
  expect(
    parseAllergens([
      "dairy and lemon, allergic to tree nuts",
      "no soy / sesame & egg + kiwi",
      "peanut allergy or free aur cashew nuts",
    ]),
  ).toEqual({
    known: ["dairy", "tree_nut", "soy", "egg", "peanut"],
    unverified: ["lemon", "sesame", "kiwi"],
  });
});

test("an ambiguous word takes the safe reading", () => {
  expect(parseAllergens(["nuts"]).known).toEqual(["peanut", "tree_nut"]);
  expect(parseAllergens(["seafood"]).known).toEqual(["shellfish", "fish"]);
});

test("unknown words are reported, and blanks ignored", () => {
  expect(parseAllergens(["Sesame", "tomatoes", "constructor", " "])).toEqual({
    known: [],
    unverified: ["sesame", "tomato", "constructor"],
  });
});

test("dish names only add the allergen the dataset never labels: fish", () => {
  const added = dishes.flatMap((dish) => {
    const labels = new Set<string>(dish.allergens);
    return [...allergensIn(dish)].filter((allergen) => !labels.has(allergen));
  });
  expect(new Set(added)).toEqual(new Set(["fish"]));
  expect(added).toHaveLength(93);
});

test("compound ingredients keep their meaning inside longer phrases", () => {
  expect(parseAllergens(["smooth peanut butter and roasted tree nuts"])).toEqual({
    known: ["peanut", "tree_nut"],
    unverified: [],
  });
});

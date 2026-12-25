import { expect, test } from "vitest";
import {
  allowedAgain,
  mentionsUnknownAllergy,
  parseAllergens,
  parseSearchQuery,
  takeAvoided,
} from "../../src/index.ts";

const avoidedIn = (text: string) => {
  const { known, unverified } = parseAllergens(takeAvoided(text).avoided);
  return [...known, ...unverified].sort();
};

test.each([
  ["I am allergic to roasted peanuts", ["peanut"]],
  ["allergic to peanut butter and roasted cashews", ["peanut", "tree_nut"]],
  ["my allergies are soy, dairy and egg", ["dairy", "egg", "soy"]],
  ["not allergic to peanuts but allergic to soy", ["soy"]],
  ["I am not allergic to peanuts but to cashews", ["tree_nut"]],
  ["allergic to coconut milk", ["coconut"]],
  ["allergic to soy and lupin", ["lupin", "soy"]],
  ["my peanut allergy is bad", ["peanut"]],
  ["no nuts milk eggs", ["dairy", "egg", "peanut", "tree_nut"]],
  ["no dairy allergic to nuts", ["dairy", "peanut", "tree_nut"]],
  ["no peanuts, no soy sauce", ["peanut", "soy"]],
  ["nothing with nuts please", ["peanut", "tree_nut"]],
  ["nut-free please", ["peanut", "tree_nut"]],
  ["free of nuts please", ["peanut", "tree_nut"]],
  ["anything but prawns", ["shellfish"]],
  ["avoid foods containing peanuts", ["peanut"]],
  ["don't give me anything with nuts", ["peanut", "tree_nut"]],
  ["can I get it without nuts?", ["peanut", "tree_nut"]],
  ["dosa, no nuts?", ["peanut", "tree_nut"]],
  ["without fried egg", ["egg"]],
  ["no added nuts", ["peanut", "tree_nut"]],
  ["please leave out the peanuts", ["peanut"]],
  ["leave the nuts out", ["peanut", "tree_nut"]],
  ["remove the egg from it", ["egg"]],
  ["hold the mayo", ["mayonnaise"]],
  ["biryani without onion and garlic", ["garlic", "onion"]],
  ["no potato", ["aloo"]],
  ["peanuts are a no-go", ["peanut"]],
  ["peanuts will kill me", ["peanut"]],
  ["prawns make me sick", ["shellfish"]],
  ["I react badly to prawns", ["shellfish"]],
  ["dairy is a problem for me", ["dairy"]],
  ["I'm coeliac", ["gluten"]],
  ["I have celiac disease", ["gluten"]],
  ["I cannot tolerate lactose", ["dairy"]],
  ["egg nahi, bina paneer ke", ["dairy", "egg"]],
  ["peanuts se allergy hai", ["peanut"]],
  ["mujhe kaju suit nahi karta", ["tree_nut"]],
  ["mujhe doodh hazam nahi hota", ["dairy"]],
  ["bina pyaz lahsun ke sabzi", ["garlic", "onion"]],
  ["no paneer, chicken is ok", ["dairy"]],
  ["last time I got hives from prawns", ["shellfish"]],
  ["peanuts give me hives", ["peanut"]],
  ["cashews gave me a rash", ["tree_nut"]],
  ["it should not contain egg", ["egg"]],
  ["must not have nuts", ["peanut", "tree_nut"]],
  ["I can eat egg but not nuts", ["peanut", "tree_nut"]],
  ["I eat everything but nuts", ["peanut", "tree_nut"]],
  ["biryani without chicken", ["chicken"]],
  ["I don't eat chicken or mutton", ["chicken", "mutton"]],
  ["no egg, chicken or mutton", ["chicken", "egg", "mutton"]],
  ["no egg chicken", ["chicken", "egg"]],
  ["allergic to rice", ["rice"]],
  ["allergic to noodles", ["noodle"]],
  ["allergic to macadamia nuts", ["tree_nut"]],
  ["allergic to egg and star fruit", ["egg", "star fruit"]],
])("%j rules out %j", (text, foods) => {
  expect(avoidedIn(text)).toEqual(foods);
});

// One wrong, missing, added or swapped letter
test.each([
  ["no penuts", ["peanut"]],
  ["allergic to pnuts", ["peanut"]],
  ["allergic to peanutts", ["peanut"]],
  ["no peanus", ["peanut"]],
  ["no panir", ["dairy"]],
  ["no chese", ["dairy"]],
  ["no cashwes", ["tree_nut"]],
  ["diary allergy", ["dairy"]],
  ["allergic to shelfish", ["shellfish"]],
])("%j is a misspelled food", (text, foods) => {
  expect(avoidedIn(text)).toEqual(foods);
});

test.each([
  "I'm not allergic to peanuts",
  "I don't have a peanut allergy",
  "I'm not coeliac",
  "no problem, no hurry",
  "egg problem solved, thanks",
  "paneer tikka with nut free delivery",
  "is it nut free?",
  "is there peanut in it?",
  "why no paneer dishes?",
  "don't have paneer? then dal",
  "paneer nahi mila kya",
  "no butter chicken instead",
  "no egg biryani, veg one",
  "remove the paneer tikka",
  "skip the egg roll",
  "no extra cheese",
  "a peanut chikki please",
  "nuts are fine",
  "no better idea, just carbs",
  "no beer",
  "no pasta",
  "no fork please",
  "no button",
  "dosa but not greasy",
  "do you have no paneer?",
  "chicken biryani please",
  "peanuts don't give me hives",
  "I am sick, get me something light",
])("%j rules out nothing", (text) => {
  expect(avoidedIn(text)).toEqual([]);
});

test.each([
  ["nuts are fine", ["peanut", "tree_nut"]],
  ["peanuts are ok now", ["peanut"]],
  ["I can eat egg", ["egg"]],
  ["no nuts, egg is fine", ["egg"]],
  ["onion is fine", ["onion"]],
  ["nuts are fine for me, order a dosa", ["peanut", "tree_nut"]],
  // Paneer is not all dairy
  ["paneer is fine", []],
  // When it is not clear, the food stays out.
  ["I don't think nuts are ok", []],
  ["who says peanuts are fine?", []],
  ["i can eat nuts?", []],
  ["nuts are ok for my wife", []],
  ["nuts are fine, but not for me", []],
  ["nuts are okay only if roasted", []],
  ["I wish I can eat nuts", []],
  ["I can eat egg biryani", []],
])("%j allows %j again", (text, foods) => {
  expect(allowedAgain(takeAvoided(text).allowed)).toEqual(foods);
});

test.each([
  ["no onion no garlic paneer tikka", ["garlic", "onion"], "paneer tikka"],
  ["no peanuts, paneer tikka", ["peanut"], ", paneer tikka"],
  ["no nuts, egg fried rice", ["peanut", "tree_nut"], ", egg fried rice"],
  ["no nuts, milk shake", ["peanut", "tree_nut"], ", milk shake"],
  ["shahi paneer, nut free", ["peanut", "tree_nut"], "shahi paneer,"],
  ["chicken, onion nahi", ["onion"], "chicken,"],
  ["no nuts, chicken please", ["peanut", "tree_nut"], ", chicken please"],
  ["no onion chicken biryani", ["onion"], "chicken biryani"],
  ["allergic to soy, order me paneer tikka", ["soy"], ", order me paneer tikka"],
  ["allergic to soy, dosa please", ["soy"], ", dosa please"],
])("%j keeps the dish that is wanted", (text, foods, wanted) => {
  expect(avoidedIn(text)).toEqual(foods);
  expect(takeAvoided(text).rest.trim()).toBe(wanted);
});

test("dictated text without commas keeps the request and its diet", () => {
  const { query, limits } = parseSearchQuery(
    "I am allergic to peanuts find me a veg biryani under three hundred",
  );
  expect(query).toContain("biryani");
  expect(limits).toMatchObject({ diet: "veg", exclude_allergens: ["peanuts"], max_price: 300 });
});

test.each([
  "I have a bad allergy",
  "this makes me sick",
  "no garlic, I also have a food allergy",
  "mujhe allergy hai",
  "I have an allergy, can you help?",
  "I am allergic to lupin show me dosas",
  "not allergic to peanuts but I have another allergy",
  "last time I got hives",
])("%j must be asked about", (text) => {
  expect(mentionsUnknownAllergy(text)).toBe(true);
});

test.each([
  "I have an allergy, no peanuts please",
  "I am allergic to mustard",
  "I am allergic to chicken, order a biryani",
  "I am allergic to treenuts",
  "no allergies",
  "allergy nahi hai",
  "do you know about allergies?",
])("%j needs no question", (text) => {
  expect(mentionsUnknownAllergy(text)).toBe(false);
});

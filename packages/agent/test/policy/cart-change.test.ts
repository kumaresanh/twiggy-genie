import { expect, test } from "vitest";
import { type CartChange, linesMeant, readCartChange } from "../../src/policy/cart-change.ts";

test.each<[string, CartChange]>([
  ["make it two", { which: "it", to: 2 }],
  ["ok make it 3", { which: "it", to: 3 }],
  ["can you make it two please", { which: "it", to: 2 }],
  ["change that to 3", { which: "that", to: 3 }],
  ["make the dosa two", { which: "the dosa", to: 2 }],
  ["make it २", { which: "it", to: 2 }],
  ["do kar do", { which: "", to: 2 }],
  ["haan do kar do", { which: "", to: 2 }],
  ["इसे तीन कर दो", { which: "ise", to: 3 }],
  ["add one more", { which: "", by: 1 }],
  ["one more idli please", { which: "idli", by: 1 }],
  ["add another dosa", { which: "dosa", by: 1 }],
  ["ek aur de do", { which: "", by: 1 }],
  ["one less", { which: "", by: -1 }],
  ["remove the first one", { which: "the first one", to: 0 }],
  ["take out the idli", { which: "the idli", to: 0 }],
  ["remove 2 dosas", { which: "dosas", by: -2 }],
  ["paneer hata do", { which: "paneer", to: 0 }],
  ["empty my cart", { which: "cart", to: 0 }],
  [
    "swap the paneer for something less spicy",
    { which: "the paneer", wanted: "something less spicy" },
  ],
  ["paneer ki jagah dosa", { which: "paneer", wanted: "dosa" }],
  ["idli instead of the dosa", { which: "the dosa", wanted: "idli" }],
  ["masala dosa instead", { which: "it", wanted: "masala dosa" }],
  ["something cheaper, under 200", { which: "it", wanted: "something cheaper under 200" }],
  ["swap the dosa", { which: "the dosa", wanted: "something else" }],
])("%j is a change that needs no judgement", (text, change) => {
  expect(readCartChange(text)).toEqual(change);
});

// Punctuation and emoji are thrown away, so a question or a thumbs down would still change the cart.
test.each([
  "don't make it two",
  "mat do kar do",
  "nahi do kar do",
  "do not remove it",
  "make it two of them",
  "make it one and add coke",
  "make it half",
  "make it spicy",
  "make it 100",
  "order kar do",
  "cancel kar do",
  "kar do",
  "make it two?",
  "make it two 👎",
  "a masala dosa",
  "less spicy chinese food for my family please",
])("%j is left to the model", (text) => {
  expect(readCartChange(text)).toBeNull();
});

const line = (dish_id: string, name: string) => ({
  dish_id,
  name,
  price: 100,
  quantity: 1,
  line_total: 100,
});
const items = [
  line("D1", "Kadai Paneer (Regular)"),
  line("D2", "Idli Sambar"),
  line("D3", "Paneer Biryani"),
];

test.each([
  ["the idli", ["D2"]],
  ["the first one", ["D1"]],
  ["the last one", ["D3"]],
  ["the fourth pizza", []],
  ["the paneer", ["D1", "D3"]],
  ["kadai panner", ["D1"]],
  ["it", ["D1", "D2", "D3"]],
  ["everything", ["D1", "D2", "D3"]],
])("%j means the lines %j", (which, ids) => {
  expect(linesMeant(which, items).map(({ dish_id }) => dish_id)).toEqual(ids);
});

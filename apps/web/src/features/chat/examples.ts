import { dishesFor, type Moment } from "@twiggy/core";

/** Things to say to Genie. The first one fits the time of day and the weather. */
export const examples = (moment: Moment): string[] => [
  "What should I eat now?",
  ...dishesFor(moment).slice(0, 1),
  "Something spicy under ₹300",
  "Kuch halka khila do",
  "My usual",
];

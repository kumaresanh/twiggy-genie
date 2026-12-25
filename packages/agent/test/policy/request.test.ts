import { expect, test } from "vitest";
import { wholeRequest } from "../../src/policy/request.ts";

test.each([
  ["egg fried rice please", "fried rice", "egg fried rice"],
  ["order 10 paneer biryanis for the office", "biryani", "paneer biryanis"],
  ["idli and masala dosa", "dosa", "masala dosa"],
  ["order from Spice House 7, whatever they recommend", "Spice House", "spice house 7"],
  ["best rated dish from Dosa Junction 7", "Dosa Junction 7 dosa", "dosa junction 7"],
  ["veg paneer biryani under 300", "biryani", "paneer biryani"],
])("%j searched as %j becomes %j", (message, query, whole) => {
  expect(wholeRequest(query, message)).toBe(whole);
});

test.each([
  ["egg fried rice please", "egg fried rice"],
  ["dosa milega kya", "dosa"],
  ["a dosa from Dosa House 41", "dosa house 41 dosa"],
  ["place an order for idli sambar without asking me", "idli sambar"],
  ["swap the paneer tikka for something less spicy", "paneer"],
  ["something else, not chicken biryani", "biryani"],
  ["get me a light jain lunch", "quinoa salad"],
  ["something nice", ""],
])("%j keeps the search %j", (message, query) => {
  expect(wholeRequest(query, message)).toBe(query);
});

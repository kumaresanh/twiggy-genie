import type { OrderView } from "@twiggy/core";
import { expect, test } from "vitest";
import {
  type Cancellation,
  namesDish,
  ordersChosen,
  ordersToCancel,
  readCancel,
} from "../../src/policy/cancel.ts";

test.each([
  "cancel my order",
  "mera order रद्द कर दो",
  "can you cancel it",
  "cancel it please",
  "order cancel kardo",
  "ऑर्डर कैंसल कर दो",
  "call it off",
  "no, cancel it",
  "I don't want it, cancel my order",
])("%j asks to cancel", (text) => {
  expect(readCancel(text)).not.toBeNull();
});

test.each([
  "don't cancel it",
  "please do not cancel",
  "cancel mat karo",
  "cancel nahi karna",
  "रद्द मत करो",
  "कैंसल नहीं करना",
  "I'm not going to cancel",
  "mat cancel karo",
  "i won't cancel",
  "don't call it off",
  "can I cancel?",
  "what happens if I cancel?",
  "why was my order cancelled?",
  "did you cancel it?",
  "what is the cancellation fee?",
  "should I cancel?",
  "how to cancel",
  "tell me how to order and cancel",
  "cancel the coke from my cart",
])("%j does not", (text) => {
  expect(readCancel(text)).toBeNull();
});

test("the next dish is not part of the request to cancel", () => {
  expect(readCancel("cancel it and order a mysore masala dosa instead")).toEqual({
    order: "cancel it ",
    next: "order a mysore masala dosa instead",
  });
});

test.each([
  ["cancel the raita", true],
  ["cancel the dosa order", false],
  ["cancel my order", false],
])("%j is about a dish in the cart: %j", (text, isAboutTheCart) => {
  const request = readCancel(text);
  expect(request && namesDish(request, ["Boondi Raita", "Masala Dosa"])).toBe(isAboutTheCart);
});

const order = (name: string, dish: string, total: number, status = "PLACED") =>
  ({ order_id: name, restaurant: { name }, items: [{ name: dish }], total, status }) as OrderView;
const rice = order("Rice Bowl 2", "Lemon Rice", 228);
const dosa = order("Chaat Hub 1", "Mysore Masala Dosa", 343);
const idli = order("Chaat Hub 2", "Idli Sambar", 120);
const cancelled = (one: OrderView): OrderView => ({ ...one, status: "CANCELLED" });
const delivered = (one: OrderView): OrderView => ({ ...one, status: "DELIVERED" });

const told = (found: Cancellation | "keep" | null) => {
  if (!found || found === "keep") return found;
  if (found.act === "tell") return ["tell", found.order?.order_id];
  return [found.act, ...found.orders.map(({ order_id }) => order_id)];
};

test.each<[string, OrderView[], unknown[]]>([
  ["cancel my order", [dosa], ["cancel", "Chaat Hub 1"]],
  ["cancel my order", [rice, dosa], ["ask", "Rice Bowl 2", "Chaat Hub 1"]],
  ["cancel it", [rice, dosa], ["ask", "Rice Bowl 2", "Chaat Hub 1"]],
  ["cancel my latest order", [rice, dosa], ["cancel", "Rice Bowl 2"]],
  ["cancel the order before the last one", [rice, dosa], ["ask", "Rice Bowl 2", "Chaat Hub 1"]],
  ["cancel both", [rice, dosa], ["cancel", "Rice Bowl 2", "Chaat Hub 1"]],
  ["cancel the dosa order", [rice, dosa], ["cancel", "Chaat Hub 1"]],
  ["cancel the 343 one", [rice, dosa], ["cancel", "Chaat Hub 1"]],
  ["cancel my order from chaat hub", [dosa, idli], ["ask", "Chaat Hub 1", "Chaat Hub 2"]],
  ["cancel my order from chaat hub 2", [dosa, idli], ["cancel", "Chaat Hub 2"]],
  ["cancel my 2 orders", [dosa, idli], ["ask", "Chaat Hub 1", "Chaat Hub 2"]],
  ["cancel my order from pizza planet", [dosa], ["ask", "Chaat Hub 1"]],
  ["cancel my order", [rice, delivered(dosa)], ["cancel", "Rice Bowl 2"]],
  // The newest one is settled. An older one is never cancelled without a question.
  ["cancel my order", [cancelled(rice), dosa], ["ask", "Chaat Hub 1"]],
  ["cancel my latest order", [cancelled(rice), dosa], ["tell", "Rice Bowl 2"]],
  ["cancel the rice order", [cancelled(rice), dosa], ["tell", "Rice Bowl 2"]],
  ["cancel my order", [delivered(dosa)], ["tell", "Chaat Hub 1"]],
  ["cancel my order", [], ["tell", undefined]],
])("%j, orders %#", (text, orders, expected) => {
  expect(told(ordersToCancel(text, orders))).toEqual(expected);
});

test("cancel it, after a question about one order, means that order", () => {
  expect(told(ordersToCancel("cancel it", [cancelled(rice), dosa], [dosa]))).toEqual([
    "cancel",
    "Chaat Hub 1",
  ]);
});

/** Genie listed them oldest first: "Chaat Hub 1 (₹343) or Rice Bowl 2 (₹228)". */
test.each<[string, unknown]>([
  ["the dosa one", ["cancel", "Chaat Hub 1"]],
  ["the first one", ["cancel", "Chaat Hub 1"]],
  ["the last one", ["cancel", "Rice Bowl 2"]],
  ["both", ["cancel", "Rice Bowl 2", "Chaat Hub 1"]],
  ["yes", ["ask", "Rice Bowl 2", "Chaat Hub 1"]],
  ["no", "keep"],
  ["never mind", "keep"],
  ["keep it", "keep"],
  ["कुछ नहीं", "keep"],
  ["get me one mysore masala dosa", null],
  ["order a mysore masala dosa", null],
  ["what is the status of the last one", null],
  ["where is my order?", null],
  ["hello", null],
  ["show me some good biryani places near my office please", null],
])("%j after Genie asked which of two orders", (text, expected) => {
  expect(told(ordersChosen(text, [rice, dosa]))).toEqual(expected);
});

test.each<[string, unknown]>([
  ["yes", ["cancel", "Chaat Hub 1"]],
  ["thanks", null],
])("%j after Genie asked about one order", (text, expected) => {
  expect(told(ordersChosen(text, [dosa]))).toEqual(expected);
});

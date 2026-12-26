import { expect, test } from "vitest";
import { asksForGroup } from "../../src/policy/together.ts";

test.each([
  "group order",
  "Can I order together with my friends?",
  "share my cart",
  "I want to order with my friends",
  "let my friends add their dishes",
  "invite friends",
  "doston ke saath order karna hai",
  "दोस्तों के साथ ऑर्डर करना है",
])("%j starts a group order", (text) => expect(asksForGroup(text)).toBe(true));

test.each([
  "12 chicken curry for my friends",
  "biryani for a party with friends",
  "order one masala dosa",
  "order something for friends",
  "yes",
])("%j does not", (text) => expect(asksForGroup(text)).toBe(false));

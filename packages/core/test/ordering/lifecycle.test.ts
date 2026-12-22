import { expect, test } from "vitest";
import { assertCancellable, orderStatus, orderTimeline } from "../../src/index.ts";

const placedAt = new Date("2026-12-23T10:00:00Z");
const after = (seconds: number) => new Date(placedAt.getTime() + seconds * 1_000);
const active = { placedAt, cancelledAt: null };

test.each([
  [0, "PLACED"],
  [19, "PLACED"],
  [20, "ACCEPTED"],
  [75, "PREPARING"],
  [135, "OUT_FOR_DELIVERY"],
  [210, "DELIVERED"],
  [86_400, "DELIVERED"],
])("after %i seconds the order is %s", (seconds, status) => {
  expect(orderStatus(active, after(seconds))).toBe(status);
});

test("a server clock slightly behind still reports PLACED", () => {
  expect(orderStatus(active, after(-2))).toBe("PLACED");
});

test("an order can be cancelled until cooking starts", () => {
  expect(() => assertCancellable(active, after(74))).not.toThrow();
  expect(() => assertCancellable(active, after(75))).toThrow("Its status is PREPARING");
});

test("a cancelled order stays where it stopped", () => {
  const cancelled = { placedAt, cancelledAt: after(30) };
  expect(orderStatus(cancelled, after(500))).toBe("CANCELLED");
  expect(() => assertCancellable(cancelled, after(500))).toThrow("Its status is CANCELLED");
  const reached = orderTimeline(cancelled, after(500)).filter((entry) => entry.reached);
  expect(reached.map((entry) => entry.stage)).toEqual(["PLACED", "ACCEPTED"]);
});

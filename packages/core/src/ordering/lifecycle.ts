import { DomainError } from "../errors.ts";

export const ORDER_STAGES = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
] as const;

export type OrderStage = (typeof ORDER_STAGES)[number];
export type OrderStatus = OrderStage | "CANCELLED";

/**
 * Simulator clock: seconds after placing when each stage starts. It is compressed so a whole
 * delivery can be watched in under four minutes. The ETA shown to users stays realistic.
 */
const STAGE_STARTS_AFTER_SECONDS: Record<OrderStage, number> = {
  PLACED: 0,
  ACCEPTED: 20,
  PREPARING: 75,
  OUT_FOR_DELIVERY: 135,
  DELIVERED: 210,
};

export interface OrderTimes {
  placedAt: Date;
  cancelledAt: Date | null;
}

export interface TimelineEntry {
  stage: OrderStage;
  at: Date;
  reached: boolean;
}

/** Status is worked out from the clock, so no background job has to stay alive. */
export function orderTimeline({ placedAt, cancelledAt }: OrderTimes, now: Date): TimelineEntry[] {
  const until = cancelledAt ?? now;
  return ORDER_STAGES.map((stage) => {
    const at = new Date(placedAt.getTime() + STAGE_STARTS_AFTER_SECONDS[stage] * 1_000);
    return { stage, at, reached: stage === "PLACED" || at <= until };
  });
}

export function orderStatus(times: OrderTimes, now: Date): OrderStatus {
  if (times.cancelledAt) return "CANCELLED";
  return orderTimeline(times, now).findLast((entry) => entry.reached)?.stage ?? "PLACED";
}

export function assertCancellable(times: OrderTimes, now: Date): void {
  const status = orderStatus(times, now);
  if (status !== "PLACED" && status !== "ACCEPTED") {
    throw new DomainError(
      "CANCEL_TOO_LATE",
      `This order can no longer be cancelled. Its status is ${status}.`,
    );
  }
}

/** Counts the promised minutes down on the demo clock, so it reaches 0 when the food arrives. */
export function minutesLeft(times: OrderTimes, etaMinutes: number, now: Date): number {
  if (times.cancelledAt) return 0;
  const seconds = Math.max(0, now.getTime() - times.placedAt.getTime()) / 1_000;
  const share = 1 - seconds / STAGE_STARTS_AFTER_SECONDS.DELIVERED;
  return Math.max(0, Math.ceil(etaMinutes * share));
}

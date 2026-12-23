"use client";
import type { PlaceOrderView } from "@twiggy/core";
import { HIGH_VALUE_RUPEES } from "@twiggy/core";
import { useEffect, useState } from "react";
import { price } from "@/components/ui/food";
import { clock, secondsLeft } from "./time";

type Confirmation = NonNullable<PlaceOrderView["second_confirmation"]>;
export function warning(check: Confirmation) {
  return check.asks_again_because
    .map((r) => (r === "HIGH_VALUE" ? price(HIGH_VALUE_RUPEES) : "your budget"))
    .join(" and ");
}
export function Confirm({
  check,
  second,
  disabled,
  yes,
}: {
  check: Confirmation;
  second: boolean;
  disabled: boolean;
  yes: () => void;
}) {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function tick() {
      const n = secondsLeft(check.expires_at, Date.now());
      setLeft(n);
      if (n > 0) timer = setTimeout(tick, 1000);
    }
    tick();
    return () => clearTimeout(timer);
  }, [check.expires_at]);
  return (
    <>
      {second && (
        <p className="notice" role="status">
          <b>One more check.</b> {price(check.total)} is above {warning(check)}. Place it anyway?
        </p>
      )}
      <button
        type="button"
        className="btn yes w-full"
        disabled={!left || disabled}
        onClick={() => {
          if (secondsLeft(check.expires_at, Date.now()) > 0) yes();
        }}
      >
        {second ? `Yes, ${price(check.total)} is fine` : "Yes, place order"}
      </button>
      <p className="fine mt-2">
        Demo order, no real payment.{" "}
        {left === 0 ? (
          <span role="status">This check has expired.</span>
        ) : (
          left !== null && `This check is valid for ${clock(left)}.`
        )}
      </p>
    </>
  );
}

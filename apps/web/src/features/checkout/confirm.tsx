"use client";
import type { PlaceOrderView } from "@twiggy/core";
import { explainReconfirmation } from "@twiggy/core";
import { useEffect, useState } from "react";
import { price } from "@/components/ui/food";
import { Friends, Lines } from "@/features/cart/cart";
import { clock, secondsLeft } from "./time";

type Confirmation = NonNullable<PlaceOrderView["second_confirmation"]>;

export function Snapshot({ check }: { check: Confirmation }) {
  return (
    <>
      <h3>{check.restaurant?.name}</h3>
      <Lines items={check.items} />
      <Friends friends={check.friends} />
      <p className="total">
        {check.address}, about {check.eta_minutes} min <b>{price(check.total)}</b>
      </p>
    </>
  );
}

export const warning = explainReconfirmation;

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
      const remaining = secondsLeft(check.expires_at, Date.now());
      setLeft(remaining);
      if (remaining > 0) timer = setTimeout(tick, 1000);
    }
    tick();
    return () => clearTimeout(timer);
  }, [check.expires_at]);
  return (
    <>
      {second && (
        <p className="notice" role="status">
          <b>One more check.</b> {warning(check)} Place it anyway?
        </p>
      )}
      <button
        type="button"
        className={second ? "btn w-full" : "btn yes w-full"}
        disabled={disabled}
        onClick={yes}
      >
        {second ? `Yes, ${price(check.total)} is fine` : "Yes, place order"}
      </button>
      <p className="fine mt-2">
        Demo order, no real payment.{" "}
        {left === 0 ? (
          <span role="status">This check may have expired.</span>
        ) : (
          left !== null && `About ${clock(left)} left.`
        )}
      </p>
    </>
  );
}

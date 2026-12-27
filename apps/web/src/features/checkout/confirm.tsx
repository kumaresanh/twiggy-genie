"use client";
import type { PlaceOrderView } from "@twiggy/core";
import { explainReconfirmation } from "@twiggy/core";
import { useEffect, useState } from "react";
import { price } from "@/components/ui/food";
import { clock, secondsLeft } from "@/components/ui/time";
import { Friends, Lines } from "@/features/cart/cart";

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

interface Question {
  check: Confirmation;
  second: boolean;
  disabled: boolean;
  yes: () => void;
  /** Shows the order as it is now, with a new question. It is never a yes. */
  again: () => void;
}

export function Confirm(question: Question) {
  const { check } = question;
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function tick() {
      const remaining = secondsLeft(check.expires_at);
      setLeft(remaining);
      if (remaining > 0) timer = setTimeout(tick, 1000);
    }
    tick();
    return () => clearTimeout(timer);
  }, [check.expires_at]);
  return <Ask {...question} left={left} />;
}

/** The server refuses a yes that comes too late, so then the button offers a new check. */
export function Ask({
  check,
  second,
  disabled,
  yes,
  again,
  left,
}: Question & { left: number | null }) {
  // While a yes is on its way, the button waits for the answer.
  if (left === 0 && !disabled)
    return (
      <>
        <p className="notice" role="status">
          <b>Time is up.</b> Prices and kitchens can change, so please look once more.
        </p>
        <button type="button" className="btn w-full" onClick={again}>
          Check again
        </button>
      </>
    );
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
        Demo order, no real payment. {left !== null && `About ${clock(left)} left.`}
      </p>
    </>
  );
}

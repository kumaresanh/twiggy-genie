import { HIGH_VALUE_RUPEES, type OrderView } from "@twiggy/core";
import { Check, MessageCircle } from "lucide-react";
import Link from "next/link";
import { price } from "@/components/ui/food";

type Approval = NonNullable<OrderView["approval"]>;

const reasons: Record<Approval["asked_twice_because"][number], string> = {
  HIGH_VALUE: `the total is above ${price(HIGH_VALUE_RUPEES)}`,
  OVER_BUDGET: "it is over your budget",
  SAME_ORDER_AGAIN: "you had just ordered the same",
};

/** Says only what the server knows. It never saw the yes that an assistant reports. */
export function ApprovedBy({ via, assistant, asked_twice_because }: Approval) {
  const twice = asked_twice_because.map((reason) => reasons[reason]).join(", and ");
  return (
    <section className="panel space-y-2.5">
      <h2>How this was approved</h2>
      {via === "assistant" ? (
        <>
          <p className="flex items-center gap-1.5">
            <MessageCircle />“{assistant}” told us that you said yes.
          </p>
          <p className="fine">
            We cannot see that chat. If you did not say yes, cancel the order and{" "}
            <Link href="/connect">switch off the token</Link>.
          </p>
        </>
      ) : (
        <p className="fit">
          <Check />
          {via === "genie" ? "You said yes to Genie" : "You pressed yes on this website"}
        </p>
      )}
      <p className="fit">
        <Check />
        The yes was good for these dishes, this total and this address only
      </p>
      {twice && (
        <p className="fit">
          <Check />
          We asked twice, because {twice}
        </p>
      )}
    </section>
  );
}

import { CHECK_AGAIN, type GenieMessage } from "@twiggy/agent/messages";
import { useCart } from "@/features/cart/cart";
import { Results } from "@/features/catalogue/cards";
import { Confirm, Snapshot } from "@/features/checkout/confirm";
import { sameCart } from "@/features/checkout/snapshot";
import { Invite } from "@/features/group/invite";
import { OrderCard } from "@/features/orders/tracking";
import { inputLines, newest, type Step, summary, textOf, trace, writtenBy } from "./trace";

function Trace({ calls, writer }: { calls: Step[]; writer: string }) {
  const first = calls[0];
  if (!first) return null;
  return (
    <details className="trace">
      <summary>
        {trace(first)} {calls.length > 1 && ` and ${calls.length - 1} more`}
      </summary>
      <ol>
        {calls.map((step) => (
          <li key={step.toolCallId}>
            <b>{trace(step)}</b>
            <p className="fine">{step.type.slice(5).replaceAll("_", " ")}</p>
            {inputLines(step.input).map((line) => (
              <p className="fine" key={line}>
                {line}
              </p>
            ))}
          </li>
        ))}
      </ol>
      <p className="fine">{writer}</p>
    </details>
  );
}

export function Reply({
  message,
  messages,
  announce,
  enabled,
  send,
}: {
  message: GenieMessage;
  messages: GenieMessage[];
  announce: (line: string) => void;
  enabled: boolean;
  send: (text: string) => void;
}) {
  const { calls, group, search, preview, placed, valid } = summary(message);
  const { cart } = useCart();
  const check = preview ?? placed?.second_confirmation;
  const order = placed?.order && newest(messages, placed.order);
  return (
    <article className="reply space-y-2.5">
      <Trace calls={calls} writer={writtenBy(message)} />
      <p className="said">{textOf(message)}</p>
      {group && <Invite id={group.group_id} />}
      {check?.items && (
        <section className="preview">
          <Snapshot check={check} />
          {enabled && valid && cart?.group && !sameCart(check, cart) && (
            <button type="button" className="btn w-full" onClick={() => send("Place the order")}>
              Your friends changed the order. See it again
            </button>
          )}
          {enabled && valid && sameCart(check, cart) && (
            <Confirm
              key={check.confirmation_id}
              check={check}
              second={!preview || !!check.is_second_ask}
              disabled={false}
              yes={() => send("Yes, place the order")}
              again={() => send(CHECK_AGAIN)}
            />
          )}
        </section>
      )}
      {order && <OrderCard key={order.status} initial={order} announce={announce} />}
      {search && <Results result={search} limit={3} />}
    </article>
  );
}

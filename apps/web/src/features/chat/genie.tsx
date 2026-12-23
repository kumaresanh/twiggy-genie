"use client";
import { useChat } from "@ai-sdk/react";
import type { GenieMessage } from "@twiggy/agent/messages";
import type { CartView } from "@twiggy/core";
import { DefaultChatTransport } from "ai";
import { useCallback, useEffect, useRef, useState } from "react";
import { price } from "@/components/ui/food";
import { checked, failure, request, useAction } from "@/components/ui/request";
import { Lines, useCart } from "@/features/cart/cart";
import { CartPanel } from "@/features/cart/panel";
import { Results } from "@/features/catalogue/cards";
import { Confirm } from "@/features/checkout/confirm";
import { OrderCard } from "@/features/orders/tracking";
import { summary, textOf, trace } from "./trace";

type History = { id: string | null; messages: GenieMessage[] };
const transport = new DefaultChatTransport<GenieMessage>({
  api: "/api/chat",
  fetch: async (url, options) => checked(await fetch(url, options)),
  prepareSendMessagesRequest: ({ id, messages }) => ({
    body: { id, text: textOf(messages.at(-1)) },
  }),
});
function sameCart(a: CartView, b: CartView | null) {
  return (
    a.total === b?.total &&
    a.address === b.address &&
    a.items.length === b.items.length &&
    a.items.every(
      (item, i) => item.dish_id === b.items[i]?.dish_id && item.quantity === b.items[i]?.quantity,
    )
  );
}
function Reply({
  message,
  announce,
  enabled,
  send,
}: {
  message: GenieMessage;
  announce: (line: string) => void;
  enabled: boolean;
  send: (text: string) => void;
}) {
  const { calls, search, preview, placed, valid } = summary(message);
  const { cart } = useCart();
  const check = preview ?? placed?.second_confirmation;
  const details = preview ?? (enabled ? cart : null);
  const refused = calls.filter((p) => p.state === "output-error");
  const first = calls[0];
  return (
    <article className="reply space-y-2.5">
      {first && (
        <details className="trace">
          <summary>
            {trace(first)} {calls.length > 1 && ` and ${calls.length - 1} more`}
          </summary>
          <ol>
            {calls.map((p) => (
              <li key={p.toolCallId}>
                <b>{trace(p)}</b>
                <p className="fine">{p.type.slice(5).replaceAll("_", " ")}</p>
                {Object.entries(p.input ?? {})
                  .filter(([key]) => key !== "confirmation_id")
                  .map(([key, value]) => (
                    <p className="fine" key={key}>
                      {key.replaceAll("_", " ")} · {String(value)}
                    </p>
                  ))}
              </li>
            ))}
          </ol>
        </details>
      )}
      {refused.map((p) => (
        <p key={p.toolCallId} className="text-chilli">
          {p.errorText}
        </p>
      ))}
      <p className="whitespace-pre-wrap">{textOf(message)}</p>
      {check && (
        <section className="preview">
          {details && details.total === check.total && (
            <>
              <h3>{details.restaurant?.name}</h3>
              <Lines items={details.items} />
              <p className="total">
                {details.address}, about {details.eta_minutes} min <b>{price(check.total)}</b>
              </p>
            </>
          )}
          {enabled &&
          valid &&
          details &&
          details.total === check.total &&
          sameCart(details, cart) ? (
            <Confirm
              check={check}
              second={!preview}
              disabled={false}
              yes={() => send("Yes, place the order")}
            />
          ) : (
            <p className="fine">Preview for {price(check.total)}</p>
          )}
        </section>
      )}
      {placed?.order && <OrderCard initial={placed.order} announce={announce} />}
      {search && <Results result={search} limit={3} />}
    </article>
  );
}
function Conversation({ history, draft }: { history: History; draft: string }) {
  const [id] = useState(() => history.id ?? crypto.randomUUID());
  const [input, setInput] = useState(draft);
  // Stage changes belong to the display, never to the model's history.
  const [updates, setUpdates] = useState<{ id: string; line: string }[]>([]);
  const announce = useCallback((line: string) => {
    const id = crypto.randomUUID();
    setUpdates((previous) => [...previous, { id, line }]);
  }, []);
  const { update, refresh, busy, setStreaming } = useCart();
  const sync = useAction();
  const { messages, status, sendMessage, error } = useChat<GenieMessage>({
    id,
    messages: history.messages,
    transport,
    onFinish: () => sync.run(refresh),
  });
  const streaming = status === "submitted" || status === "streaming";
  const last = messages.at(-1);
  const box = useRef<HTMLDivElement>(null);
  const seen = useRef("");
  useEffect(() => {
    setStreaming(streaming);
    return () => setStreaming(false);
  }, [streaming, setStreaming]);
  useEffect(() => {
    if (last?.role === "assistant" && messages.length > history.messages.length) {
      const result = summary(last).cart;
      if (result && seen.current !== result.id) {
        seen.current = result.id;
        update(result.value);
      }
    }
  }, [last, messages, history.messages.length, update]);
  useEffect(() => {
    if (box.current && (last || updates.length)) box.current.scrollTop = box.current.scrollHeight;
  }, [last, updates]);
  const sending = useRef(false);
  async function send(text: string) {
    const value = text.trim();
    if (!value || value.length > 500 || streaming || busy || sending.current) return;
    sending.current = true;
    setInput("");
    try {
      await sendMessage({ text: value });
    } finally {
      sending.current = false;
    }
  }
  return (
    <>
      <div className="messages" ref={box} aria-live="polite">
        {!messages.length && (
          <div className="reply">
            <p>
              Hi. Tell me what you’d like, how much you want to spend, and how soon. I’ll never
              order without your yes.
            </p>
            <div className="chips mt-3">
              {["Something spicy under ₹300", "My usual", "Something nice"].map((t) => (
                <button className="pill" type="button" key={t} onClick={() => send(t)}>
                  {t}
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m) =>
          m.role === "user" ? (
            <p className="mine" key={m.id}>
              {textOf(m)}
            </p>
          ) : (
            <Reply
              message={m}
              announce={announce}
              key={m.id}
              enabled={m === last && status === "ready" && !busy}
              send={send}
            />
          ),
        )}
        {updates.map((u) => (
          <p className="fit" key={u.id}>
            {u.line}
          </p>
        ))}
        {streaming && <p role="status">Genie is checking…</p>}
        {(error || sync.error) && <p role="alert">{error ? failure(error) : sync.error}</p>}
      </div>
      <form
        className="composer"
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
      >
        <input
          aria-label="Message Genie"
          placeholder="Try “make it two” or “something less spicy”"
          value={input}
          maxLength={500}
          onChange={(e) => setInput(e.target.value)}
        />
        <button className="btn" type="submit" disabled={busy || streaming || !input.trim()}>
          Send
        </button>
      </form>
      <p className="fine mt-2">Check your order before you say yes.</p>
    </>
  );
}
export function Genie({ draft }: { draft: string }) {
  const [history, setHistory] = useState<History | null>(null);
  const [error, setError] = useState("");
  const { refresh } = useCart();
  useEffect(() => {
    let active = true;
    Promise.all([request<History>("chat"), refresh()])
      .then(([data]) => {
        if (active) setHistory(data);
      })
      .catch((e) => {
        if (active) setError(failure(e));
      });
    return () => {
      active = false;
    };
  }, [refresh]);
  return (
    <div className="wrap two chat">
      <section className="talk">
        <h1 className="sr-only">Genie</h1>
        {history ? (
          <Conversation history={history} draft={draft} />
        ) : error ? (
          <div className="panel">
            <p role="alert">{error}</p>
            <button className="btn mt-3" type="button" onClick={() => location.reload()}>
              Try again
            </button>
          </div>
        ) : (
          <div
            className="h-32 rounded-xl bg-gray-100 motion-safe:animate-pulse"
            role="status"
            aria-label="Loading chat"
          />
        )}
      </section>
      <CartPanel />
    </div>
  );
}

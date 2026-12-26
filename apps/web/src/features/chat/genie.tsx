"use client";
import { useChat } from "@ai-sdk/react";
import { type City, dishesFor, type Moment, momentIn } from "@twiggy/core";
import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import { DishArt } from "@/components/ui/dish-art";
import { failure, useAction } from "@/components/ui/request";
import { ChatCart, useCart } from "@/features/cart/cart";
import { Bag, CartPanel } from "@/features/cart/panel";
import { takeQuestion } from "./ask";
import { Composer } from "./composer";
import { examples } from "./examples";
import { Reply } from "./reply";
import { lastReply, latestChat, openChat, sendTurn } from "./session";
import { summary, textOf } from "./trace";

type Session = { chat: ReturnType<typeof openChat>; question: string };
type Around = { city: City; moment: Moment };

function Welcome({
  city,
  moment,
  send,
  busy,
}: Around & { send: (text: string) => void; busy: boolean }) {
  return (
    <div className="welcome">
      <DishArt name={dishesFor(moment)[0] ?? ""} />
      <h2>
        What sounds good this {momentIn(moment, "english")} in {city}?
      </h2>
      <p className="text-muted">
        Say a dish, a taste, a price or a time, in English, हिन्दी or Hinglish. Nothing is ordered
        without your yes.
      </p>
      <div className="chips">
        {examples(moment).map((question) => (
          <button
            className="pill whitespace-normal"
            type="button"
            disabled={busy}
            key={question}
            onClick={() => send(question)}
          >
            {question}
          </button>
        ))}
      </div>
      {moment.mood && (
        <p className="fine">
          Weather by <a href="https://open-meteo.com/">Open-Meteo</a>
        </p>
      )}
    </div>
  );
}

function useConversation(session: Session) {
  const [chat, setChat] = useState(session.chat);
  const [input, setInput] = useState(session.question);
  const [problem, setProblem] = useState("");
  const { messages, status } = useChat({ chat });
  const { update, refresh, busy: editing } = useCart();
  const { busy: sending, error, run } = useAction();
  const busy = editing || sending;
  const last = messages.at(-1);
  const seen = useRef("");
  const started = useRef(false);

  useEffect(
    () => () => {
      void chat.stop();
    },
    [chat],
  );

  useEffect(() => {
    if (status !== "streaming" || last?.role !== "assistant") return;
    const result = summary(last).cart;
    if (result && seen.current !== result.id) {
      seen.current = result.id;
      update(result.value);
    }
  }, [last, status, update]);

  function send(text: string) {
    if (busy || !text.trim() || text.length > 500) return;
    run(async () => {
      started.current = true;
      setInput("");
      setProblem("");
      const refused = await sendTurn(chat, text);
      if (refused) {
        setChat(refused.chat);
        setInput(refused.draft);
        setProblem(refused.problem);
      }
      await refresh();
    });
  }

  const start = useEffectEvent(() => {
    if (!started.current) send(session.question);
  });
  useEffect(() => {
    if (!session.question || busy || started.current) return;
    // Wait for the mount to stick before starting a request in Strict Mode.
    const timer = setTimeout(start, 0);
    return () => clearTimeout(timer);
  }, [session.question, busy]);

  return {
    messages,
    last,
    input,
    setInput,
    send,
    busy,
    sending,
    status,
    problem: problem || error,
    chatId: lastReply(messages) ? chat.id : undefined,
  };
}

function Conversation({
  session,
  reset,
  ...around
}: Around & { session: Session; reset: () => void }) {
  const conversation = useConversation(session);
  const { messages, last, send, sending, status, problem, chatId } = conversation;
  const [listening, setListening] = useState(false);
  const busy = conversation.busy || listening;
  // Stage changes belong to the display, never to the model's history.
  const [updates, setUpdates] = useState<{ id: string; line: string }[]>([]);
  const announce = useCallback((line: string) => {
    const id = crypto.randomUUID();
    setUpdates((previous) => [...previous, { id, line }]);
  }, []);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // The yes button only appears when Genie is done, so scroll once more then.
    if (box.current && (last || updates.length || problem || !busy)) {
      box.current.scrollTop = box.current.scrollHeight;
    }
  }, [last, updates, problem, busy]);

  return (
    <ChatCart.Provider value={{ id: chatId, busy: sending || listening }}>
      <section className="talk">
        <div className="row mb-2">
          <h1>Genie</h1>
          <button type="button" className="btn secondary" disabled={busy} onClick={reset}>
            New chat
          </button>
        </div>
        <div className="messages" ref={box} aria-live="polite">
          {!messages.length && <Welcome {...around} send={send} busy={busy} />}
          {messages.map((message) =>
            message.role === "user" ? (
              <p className="mine" key={message.id}>
                {textOf(message)}
              </p>
            ) : (
              <Reply
                message={message}
                messages={messages}
                announce={announce}
                key={message.id}
                enabled={message === last && status === "ready" && !busy}
                send={send}
              />
            ),
          )}
          {updates.map((update) => (
            <p className="fit" key={update.id}>
              {update.line}
            </p>
          ))}
          {sending && !problem && <p role="status">Genie is checking…</p>}
          {problem && <p role="alert">{problem}</p>}
        </div>
        <Composer
          {...conversation}
          ready={status === "ready"}
          listening={listening}
          setListening={setListening}
        />
      </section>
      <CartPanel />
      <Bag mobile />
    </ChatCart.Provider>
  );
}

export function Genie(around: Around) {
  const [session, setSession] = useState<Session | null>(null);
  const [error, setError] = useState("");
  const { refresh } = useCart();

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      const question = takeQuestion();
      if (question !== null) {
        setSession({ chat: openChat(), question });
        return;
      }
      Promise.all([latestChat(), refresh()])
        .then(([chat]) => {
          if (active) setSession({ chat, question: "" });
        })
        .catch((error) => {
          if (active) setError(failure(error));
        });
    }, 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [refresh]);

  return (
    <div className="wrap two chat">
      {session ? (
        <Conversation
          key={session.chat.id}
          session={session}
          {...around}
          reset={() => setSession({ chat: openChat(), question: "" })}
        />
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
    </div>
  );
}

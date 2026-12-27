"use client";
import type { Commerce } from "@twiggy/commerce";
import { useEffect, useState } from "react";
import { useQuestion } from "@/components/ui/dialog";
import { price } from "@/components/ui/food";
import { request, useAction } from "@/components/ui/request";
import { CLIENTS, type Client, setup } from "./setup";

type Token = Awaited<ReturnType<Commerce["issueAccessToken"]>>;
type Entry = Awaited<ReturnType<Commerce["listAccessTokens"]>>[number];

function rights({ can_order, spending_limit, spent }: Entry) {
  if (!can_order) return "Cart only";
  if (spending_limit === null) return "Can order";
  return `Can order, ${price(spent)} of ${price(spending_limit)} used`;
}

function Copy({ value }: { value: string }) {
  const [message, set] = useState("");
  return (
    <div className="space-y-2">
      <pre className="rounded-xl bg-ink p-4 text-sm whitespace-pre-wrap text-mist">{value}</pre>
      <button
        type="button"
        className="btn secondary"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            set("Copied");
          } catch {
            set("Select the text to copy it.");
          }
        }}
      >
        Copy
      </button>{" "}
      <span role="status">{message}</span>
    </div>
  );
}

export function Connect({ initial }: { initial: Entry[] }) {
  const [tokens, setTokens] = useState(initial);
  const [issued, setIssued] = useState<Token | null>(null);
  const [client, choose] = useState<Client>("Claude");
  const [url, setUrl] = useState("");
  const { busy, error, run } = useAction();
  const ask = useQuestion();
  useEffect(() => setUrl(`${location.origin}/mcp`), []);
  const { steps, values } = setup(client, url, issued?.token ?? "YOUR_TOKEN");
  return (
    <div className="wrap narrow space-y-[18px]">
      <h1>Order from your own assistant</h1>
      <p>
        Claude, Cursor and others can use Twiggy through MCP. They follow your diet, allergies and
        budget. Only connect an assistant you trust to ask before ordering.
      </p>
      <section className="panel space-y-3">
        <h2>1. Get your token</h2>
        <p className="text-muted">
          It works like a password for one assistant. You can switch it off at any time.
        </p>
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            const wanted = {
              name: form.get("name"),
              can_order: form.has("can_order"),
              spending_limit: Number(form.get("spending_limit")) || null,
            };
            void run(async () => {
              const created = await request<Token>("tokens", "POST", wanted);
              setIssued(created);
              setTokens([created, ...tokens]);
            });
          }}
        >
          <label>
            Token name
            <input name="name" required maxLength={60} defaultValue="My assistant" />
          </label>
          <label className="flex items-center gap-2">
            <input className="size-5 shrink-0" type="checkbox" name="can_order" defaultChecked />
            It may place and cancel orders. Without this it can only prepare your cart.
          </label>
          <label>
            Spending limit in ₹, for all its orders together
            <input
              name="spending_limit"
              type="number"
              min={1}
              max={1_000_000}
              placeholder="No limit"
            />
          </label>
          <button type="submit" disabled={busy} className="btn">
            Create a token
          </button>
        </form>
        {error && <p role="alert">{error}</p>}
        {issued && (
          <>
            <p role="status">Save this token now. It’s shown only once.</p>
            <Copy key={issued.id} value={issued.token} />
          </>
        )}
        {tokens.map((entry) => (
          <div className="row" key={entry.id}>
            <span>
              {entry.name} · {rights(entry)} · Expires {entry.expires_at.slice(0, 10)}
            </span>
            <button
              className="text-chilli"
              type="button"
              disabled={busy}
              onClick={async () => {
                const isSure = await ask({
                  title: `Revoke ${entry.name}?`,
                  text: "An assistant that uses this token loses its access.",
                  yes: "Revoke",
                  no: "Keep it",
                });
                if (isSure)
                  void run(async () => {
                    await request(`tokens/${entry.id}`, "DELETE");
                    if (entry.id === issued?.id) setIssued(null);
                    setTokens(tokens.filter((other) => other.id !== entry.id));
                  });
              }}
            >
              Revoke
            </button>
          </div>
        ))}
      </section>
      <section className="panel space-y-3">
        <h2>2. Add Twiggy</h2>
        <div className="chips">
          {CLIENTS.map((name) => (
            <button
              key={name}
              className="pill"
              type="button"
              aria-pressed={client === name}
              onClick={() => choose(name)}
            >
              {name}
            </button>
          ))}
        </div>
        {!issued && <p>Replace YOUR_TOKEN with your token.</p>}
        <p>{steps}</p>
        {url &&
          values.map(([label, value]) => (
            <div key={client + value}>
              <p className="text-muted">{label}</p>
              <Copy value={value} />
            </div>
          ))}
      </section>
      <section className="panel">
        <h2>3. Try it</h2>“Order something spicy under ₹300 from Twiggy, no peanuts.”
      </section>
    </div>
  );
}

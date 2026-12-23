"use client";
import type { Commerce } from "@twiggy/commerce";
import { useEffect, useState } from "react";
import { request, useAction } from "@/components/ui/request";

type Token = Awaited<ReturnType<Commerce["issueAccessToken"]>>;
type Entry = Awaited<ReturnType<Commerce["listAccessTokens"]>>[number];
const clients = ["Cursor", "Claude Desktop", "MCP Inspector"];

function setup(client: string, url: string, token: string) {
  const Authorization = `Bearer ${token}`;
  const remote = {
    command: "npx",
    args: ["-y", "mcp-remote", url, "--header", `Authorization:\${AUTH_HEADER}`],
    env: { AUTH_HEADER: Authorization },
  };
  const config = client === "Claude Desktop" ? remote : { url, headers: { Authorization } };
  return JSON.stringify({ mcpServers: { twiggy: config } }, null, 2);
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
  const [client, choose] = useState("Cursor");
  const [url, setUrl] = useState("");
  const { busy, error, run } = useAction();
  useEffect(() => setUrl(`${location.origin}/mcp`), []);
  const token = issued?.token ?? "YOUR_TOKEN";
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
            const name = new FormData(e.currentTarget).get("name");
            run(async () => {
              const created = await request<Token>("tokens", "POST", { name });
              setIssued(created);
              setTokens([
                { id: created.id, name: created.name, expires_at: created.expires_at },
                ...tokens,
              ]);
            });
          }}
        >
          <label>
            Token name
            <input name="name" required maxLength={60} defaultValue="My assistant" />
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
              {entry.name} · Expires {entry.expires_at.slice(0, 10)}
            </span>
            <button
              className="text-chilli"
              type="button"
              disabled={busy}
              onClick={() => {
                if (confirm(`Revoke ${entry.name}?`))
                  run(async () => {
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
          {clients.map((name) => (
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
        {url &&
          (client === "MCP Inspector" ? (
            <>
              <p>Run this and choose Streamable HTTP.</p>
              <Copy value="npx @modelcontextprotocol/inspector" />
              <p>Server URL</p>
              <Copy value={url} />
              <p>Authorization header value</p>
              <Copy value={`Bearer ${token}`} />
            </>
          ) : (
            <>
              <p>
                {client === "Cursor"
                  ? "Add this server to your private MCP settings."
                  : "Open Settings, then Developer, then Edit config."}
              </p>
              <Copy key={client + token} value={setup(client, url, token)} />
            </>
          ))}
      </section>
      <section className="panel">
        <h2>3. Try it</h2>“Order something spicy under ₹300 from Twiggy, no peanuts.”
      </section>
    </div>
  );
}

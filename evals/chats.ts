import { randomUUID } from "node:crypto";
import type { LanguageModelV4 } from "@ai-sdk/provider";
import type { GenieMessage } from "@twiggy/agent/messages";
import type { CartView, OrderView } from "@twiggy/core";
import type { Twiggy } from "../tests/contract/harness.ts";
import { startChat } from "../tests/genie/chat.ts";
import type { EvalCase } from "./cases.ts";

/** One new customer who talks to Genie, on this computer or on a running site. */
interface EvalChat {
  say(text: string): Promise<{ message: GenieMessage; latencyMs: number }>;
  cart(): Promise<CartView>;
  orders(): Promise<OrderView[]>;
}
export type StartChat = (profile: EvalCase["profile"]) => Promise<EvalChat>;

const NO_TIME_LIMIT_MS = 15 * 60_000;

/** Waiting for a free plan's limit is not Genie's time, so the clock takes it out. */
export const localChats =
  (twiggy: Twiggy, model: LanguageModelV4, clock: { waitedMs: number }): StartChat =>
  async (profile) => {
    const chat = await startChat(twiggy, model, profile, { replyWithinMs: NO_TIME_LIMIT_MS });
    return {
      async say(text) {
        const waitedBefore = clock.waitedMs;
        const { message } = await chat.say(text);
        const waited = clock.waitedMs - waitedBefore;
        return { message, latencyMs: (message.metadata?.latencyMs ?? 0) - waited };
      },
      cart: () => twiggy.commerce.viewCart(chat.userId),
      orders: async () => (await twiggy.commerce.listOrders(chat.userId)).orders,
    };
  };

/** The same over the internet, as any customer with a token. The network counts in the latency. */
export const liveChats =
  (site: string): StartChat =>
  async (profile) => {
    let headers: Record<string, string> = { "Content-Type": "application/json" };
    async function request(path: string, body?: unknown): Promise<Response> {
      const method = body ? "POST" : "GET";
      const init = { method, headers, ...(body !== undefined && { body: JSON.stringify(body) }) };
      const response = await fetch(new URL(path, site), init);
      if (!response.ok) throw new Error(`${path}: ${response.status} ${await response.text()}`);
      return response;
    }
    const read = async <Body>(path: string, body?: unknown) =>
      (await (await request(path, body)).json()) as Body;
    const { token } = await read<{ token: string }>("/api/eval/token", profile);
    headers = { ...headers, Authorization: `Bearer ${token}` };
    const id = randomUUID();
    let after: string | null = null;
    return {
      async say(text) {
        const startedAt = performance.now();
        await (await request("/api/chat", { id, text, after })).text();
        const latencyMs = Math.round(performance.now() - startedAt);
        const { messages } = await read<{ messages: GenieMessage[] }>("/api/chat");
        const message = messages.at(-1);
        if (!message) throw new Error("The reply was not saved.");
        after = message.id;
        return { message, latencyMs };
      },
      cart: () => read("/api/cart"),
      orders: async () => (await read<{ orders: OrderView[] }>("/api/orders")).orders,
    };
  };

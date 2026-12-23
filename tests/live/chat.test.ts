import { randomUUID } from "node:crypto";
import { describe, expect, test } from "vitest";

/** Checks Genie's API on a running site. It passes with or without AI keys. */
const site = process.env.TWIGGY_URL;

// Assertions read many different responses, so the shape is left open here.
// biome-ignore lint/suspicious/noExplicitAny: see above
const json = (response: Response): Promise<any> => response.json();

async function newUser() {
  const response = await fetch(`${site}/api/eval/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ diet: "veg", allergens: ["peanut"], city: "Bengaluru", budget: 500 }),
  });
  const { token } = await json(response);
  const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  const request = (path: string, init: RequestInit = {}) =>
    fetch(`${site}${path}`, { headers, ...init });
  return {
    request,
    say: (id: string, text: string, init: RequestInit = {}, after: string | null = null) =>
      request("/api/chat", { method: "POST", body: JSON.stringify({ id, text, after }), ...init }),
    history: async () => json(await request("/api/chat")),
  };
}

describe.skipIf(!site)("chat on a running site", { timeout: 60_000 }, () => {
  test("needs a login and a sensible message", async () => {
    expect((await fetch(`${site}/api/chat`)).status).toBe(401);
    const { say, history } = await newUser();
    expect((await say("not-a-uuid", "dosa")).status).toBe(400);
    expect((await say(randomUUID(), " ")).status).toBe(400);
    expect((await say(randomUUID(), "x".repeat(501))).status).toBe(400);
    expect(await history()).toEqual({ id: null, messages: [] });
  });

  test("streams a reply, saves it before the stream ends, and keeps the chat private", async () => {
    const id = randomUUID();
    const { say, history } = await newUser();
    const reply = await say(id, "idli under 400");
    expect(reply.headers.get("content-type")).toContain("text/event-stream");
    expect(await reply.text()).toContain("search_restaurants");
    const saved = await history();
    expect(saved.id).toBe(id);
    expect(saved.messages.map(({ role }: { role: string }) => role)).toEqual(["user", "assistant"]);

    // Answering without having seen that reply is refused. Answering it is fine.
    expect((await say(id, "yes")).status).toBe(409);
    const next = await say(id, "dosa under 400", {}, saved.messages.at(-1).id);
    expect(next.status).toBe(200);
    await next.text();

    const stranger = await newUser();
    expect((await stranger.say(id, "what did they order?")).status).toBe(409);
    expect((await stranger.history()).messages).toEqual([]);
  });

  test("two messages at once never mix: each is answered in full or refused", async () => {
    const id = randomUUID();
    const { say, history } = await newUser();
    const both = await Promise.all([say(id, "idli"), say(id, "dosa")]);
    await Promise.all(both.map((response) => response.text()));
    const answered = both.filter(({ status }) => status === 200).length;
    expect(both.every(({ status }) => status === 200 || status === 409)).toBe(true);
    const { messages } = await history();
    const roles = messages.map(({ role }: { role: string }) => role);
    expect(roles).toEqual(Array.from({ length: answered }, () => ["user", "assistant"]).flat());
  });

  test("finishes and saves the reply when the browser goes away", async () => {
    const id = randomUUID();
    const { say, history } = await newUser();
    const leaving = new AbortController();
    await say(id, "idli", { signal: leaving.signal });
    leaving.abort();
    await expect.poll(async () => (await history()).messages.length, { timeout: 30_000 }).toBe(2);
  });

  test("pushes an order's changes", async () => {
    const { request } = await newUser();
    const post = async (path: string, body: unknown) =>
      json(await request(path, { method: "POST", body: JSON.stringify(body) }));
    await post("/api/cart/items", { dish_id: "D0001", quantity: 1 });
    const { confirmation_id } = await post("/api/orders/preview", {});
    const { order } = await post("/api/orders", { confirmation_id });
    const leaving = new AbortController();
    const events = await request(`/api/orders/${order.order_id}/events`, {
      signal: leaving.signal,
    });
    const reader = events.body?.pipeThrough(new TextDecoderStream()).getReader();
    expect((await reader?.read())?.value).toContain('"status":"PLACED"');
    expect((await reader?.read())?.value).toContain('"status":"ACCEPTED"');
    leaving.abort();
    const stranger = await newUser();
    expect((await stranger.request(`/api/orders/${order.order_id}/events`)).status).toBe(404);
  });
});

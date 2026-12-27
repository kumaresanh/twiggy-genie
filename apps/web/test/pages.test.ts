import type { GenieMessage } from "@twiggy/agent/messages";
import {
  type CartView,
  type MenuView,
  NO_LABEL,
  noSuchWord,
  type OrderView,
  profileInput,
  type SearchView,
} from "@twiggy/core";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, test, vi } from "vitest";
import { versionOf } from "../src/components/ui/food.ts";
import { checked, failure } from "../src/components/ui/request.ts";
import { clock, learnTime, secondsLeft } from "../src/components/ui/time.ts";
import { AuthForm } from "../src/features/account/auth.tsx";
import { addDish, setQuantity } from "../src/features/cart/items.ts";
import { Browse } from "../src/features/catalogue/browse.tsx";
import { Notes } from "../src/features/catalogue/cards.tsx";
import {
  distinctMeals,
  groupMenu,
  ideaFor,
  placeProblem,
  sameFoodFirst,
  whyEmpty,
} from "../src/features/catalogue/groups.ts";
import { takeQuestion } from "../src/features/chat/ask.tsx";
import { examples } from "../src/features/chat/examples.tsx";
import { lastReply, openChat, sendTurn } from "../src/features/chat/session.ts";
import {
  inputLines,
  newest,
  type Step,
  summary,
  textOf,
  trace,
  writtenBy,
} from "../src/features/chat/trace.ts";
import {
  microphoneOf,
  microphoneProblem,
  spokenAnswer,
  voiceTurn,
} from "../src/features/chat/voice.ts";
import { Arrival } from "../src/features/checkout/arrival.tsx";
import { Ask } from "../src/features/checkout/confirm.tsx";
import { sameCart } from "../src/features/checkout/snapshot.ts";
import { CLIENTS, setup } from "../src/features/connect/setup.ts";
import { ApprovedBy } from "../src/features/orders/approval.tsx";
import { finished, followOrder } from "../src/features/orders/timing.ts";
import { isDomainError } from "../src/server/domain-error.ts";
import { readBody, respond } from "../src/server/http.ts";
import { replyLine } from "../src/server/reply-log.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const NO_DISHES: SearchView = {
  restaurants: [],
  match: "none",
  applied: { words: [], city: "Mumbai", diet: "nonveg", avoided: [] },
  nearest: [],
  hidden_by_restrictions: 0,
  closed_matches: [],
  notes: [],
};

test("a rule refusal from another bundle keeps its code, unrelated errors stay private", () => {
  const refusal = Object.assign(new Error("Save your profile."), {
    name: "DomainError",
    code: "PROFILE_REQUIRED",
  });
  expect(isDomainError(refusal)).toBe(true);
  expect(
    isDomainError(Object.assign(new Error("Database unavailable"), { code: refusal.code })),
  ).toBe(false);
  expect(isDomainError(Object.assign(refusal, { code: "UNKNOWN" }))).toBe(false);
});

test("a wrong field gets a sentence for people, and the details stay for scripts", async () => {
  const refusal = async (change: object) => {
    const body = JSON.stringify({ diet: "veg", city: "Pune", ...change });
    const request = new Request("https://twiggy.test", { method: "PUT", body });
    const response = await respond(() => readBody(request, profileInput));
    expect(response.status).toBe(400);
    return (await response.json()).error;
  };
  expect(await refusal({ address: "       " })).toMatchObject({
    code: "INVALID_INPUT",
    message: "Enter your full delivery address.",
    details: expect.stringContaining("address"),
  });
  const { message } = await refusal({ allergens: ["a".repeat(41), "b".repeat(41)] });
  expect(message).toBe("Write each allergy in 40 letters or fewer.");
});

test.each([true, false])("a form with a password never puts it in the address (%j)", (signup) => {
  expect(renderToStaticMarkup(createElement(AuthForm, { signup, next: "/" }))).toContain(
    'method="post"',
  );
});

test("the page says which food no menu labels, and leaves other notes out", () => {
  const note = `${NO_LABEL} mustard. Only dish names were checked.`;
  expect(renderToStaticMarkup(Notes({ notes: [note, "Nothing available."] }))).toBe(
    `<p class="notice">${note}</p>`,
  );
});

test("groups matching versions by price and keeps blocked dishes separate", () => {
  const large: MenuView["dishes"][number] = {
    dish_id: "D0001",
    name: "Dosa (Large)",
    price: 150,
    orderable: true,
    blocked_reason: null,
    allergens: [],
    veg_type: "veg",
    spice_level: 1,
    rating: 4,
    eta_minutes: 20,
    jain_friendly: false,
    prep_minutes: 20,
  };
  const small = { ...large, name: "Dosa", price: 100, dish_id: "D0002" };
  const blocked = {
    ...large,
    dish_id: "D0003",
    orderable: false,
    blocked_reason: "Contains peanut.",
  };
  const { groups, blocked: excluded } = groupMenu(
    [large, small, blocked, { ...small, name: "Idli" }],
    "DOS",
  );
  expect([...groups]).toEqual([["Dosa", [small, large]]]);
  expect(excluded).toEqual([blocked]);
});

test("a closed restaurant is one problem of the place, not of every dish", () => {
  const closed = { blocked_reason: "Sweet Junction 91 is closed right now." };
  const peanut = { blocked_reason: "Kung Pao Chicken contains peanut." };
  expect(placeProblem([closed, closed])).toBe(closed.blocked_reason);
  expect(placeProblem([peanut, { blocked_reason: null }])).toBeNull();
  expect(placeProblem([{ blocked_reason: null }])).toBeNull();
  expect(placeProblem([])).toBeNull();
});

test("instead of a closed restaurant, open ones with the same food come first", () => {
  const place = (name: string, cuisine: string, rating: number, is_open = true) => ({
    name,
    cuisine,
    rating,
    is_open,
  });
  const places = [
    place("shut", "Chinese", 5, false),
    place("other", "Desserts", 4.9),
    place("same", "Chinese", 3.5),
    place("same, better", "Chinese", 4),
  ];
  expect(sameFoodFirst(places, "Chinese").map(({ name }) => name)).toEqual([
    "same, better",
    "same",
    "other",
  ]);
});

test("an empty search says the true reason", () => {
  const words = (...all: string[]) => ({
    ...NO_DISHES,
    applied: { ...NO_DISHES.applied, words: all },
  });
  const missing = { ...words("biryani"), notes: [noSuchWord(["biryani"], false)] };
  expect(whyEmpty(missing)).toBe("We can’t find “biryani” here yet.");
  expect(whyEmpty(words("idli", "dosa"))).toBe("No single dish matches “idli dosa”.");
  expect(whyEmpty(NO_DISHES)).toBe("Nothing here fits this search yet.");
  expect(whyEmpty({ ...missing, hidden_by_restrictions: 24 })).toBe(
    "24 dishes match, but they don’t fit your diet or allergies.",
  );
  expect(whyEmpty({ ...missing, hidden_by_restrictions: 1 })).toMatch(/^1 dish matches, but it/);
  expect(whyEmpty({ ...missing, closed_matches: ["Sweet Junction 91"] })).toBe(
    "Closed right now: Sweet Junction 91.",
  );
});

test("a version keeps every label of the name", () => {
  expect(versionOf("Dosa")).toBe("Standard");
  expect(versionOf("Dosa (Large)")).toBe("Large");
  expect(versionOf("Veg Thali (Coastal) (Special)")).toBe("Coastal, Special");
});

test("trace reports only known counts and keeps a refused step's reason", () => {
  expect(
    trace({
      type: "tool-search_restaurants",
      state: "output-available",
      toolCallId: "a",
      input: { limit: 5, max_price: 300 },
      output: {
        ...NO_DISHES,
        hidden_by_restrictions: 6,
      },
    }),
  ).toBe("Found 0 dishes up to ₹300, hid 6 for diet or allergies");
  expect(
    trace({
      type: "tool-preview_order",
      state: "output-error",
      toolCallId: "b",
      input: {},
      errorText: "Contains egg.",
    }),
  ).toBe("Stopped. Contains egg.");
});

const answerAt = (time: number) =>
  new Response(null, { headers: { date: new Date(time).toUTCString() } });

test.each([
  ["right", 0],
  ["ten minutes fast", 600_000],
  ["an hour slow", -3_600_000],
])("counts down from five minutes on a clock that is %s", (_, wrong) => {
  const start = Date.UTC(2026, 11, 27);
  const expires = new Date(start + 300_000).toISOString();
  vi.useFakeTimers({ now: start + wrong });
  learnTime(answerAt(start));
  // An answer without a time changes nothing.
  learnTime(new Response());
  const shown = [0, 299_999, 300_000, 400_000].map((passed) => {
    vi.setSystemTime(start + wrong + passed);
    return clock(secondsLeft(expires));
  });
  expect(shown).toEqual(["5:00", "0:01", "0:00", "0:00"]);
});

test("when the time is up, the button asks for a new check and is no yes", () => {
  const check = {
    ...cart,
    confirmation_id: "cnf_1",
    expires_at: "",
    asks_again_because: [],
  };
  const page = (left: number | null, second = false, disabled = false) => {
    const none = () => {};
    return renderToStaticMarkup(
      createElement(Ask, { check, second, left, disabled, yes: none, again: none }),
    );
  };
  expect(page(null)).toContain("Yes, place order");
  expect(page(1)).toContain("About 0:01 left.");
  for (const second of [false, true]) {
    expect(page(0, second)).toContain("Check again");
    expect(page(0, second)).not.toMatch(/Yes/);
  }
  // A yes that is on its way may still count.
  expect(page(0, false, true)).toContain("Yes, place order");
});

test("an order never claims to know the yes that an assistant reports", () => {
  const page = (via: "website" | "genie" | "assistant") =>
    renderToStaticMarkup(
      createElement(ApprovedBy, {
        via,
        assistant: via === "assistant" ? "Claude" : null,
        asked_twice_because: ["OVER_BUDGET", "SAME_ORDER_AGAIN"],
      }),
    );
  expect(page("assistant")).toContain("“Claude” told us that you said yes");
  expect(page("assistant")).toContain("We cannot see that chat");
  expect(page("genie")).toContain("You said yes to Genie");
  expect(page("website")).toContain("You pressed yes on this website");
  expect(page("website")).toContain(
    "We asked twice, because it is over your budget, and you had just ordered the same",
  );
});

test("the time of arrival is shown in its two parts", () => {
  const page = renderToStaticMarkup(createElement(Arrival, { eta: 20, travel: 8 }));
  expect(page).toContain("20 minutes");
  expect(page).toContain("12 min cooking");
  expect(page).toContain("8 min on the way");
});

const restaurant = { restaurant_id: "R001", name: "Dosa House" };
const dosa = { dish_id: "D0001", name: "Dosa", price: 100, quantity: 1, line_total: 100 };
const cart: CartView = {
  restaurant,
  items: [dosa],
  total: 100,
  eta_minutes: 20,
  travel_minutes: 8,
  address: "1 Hill Road",
  budget: null,
  friends: [],
  group: null,
  notes: [],
};

function eventStream() {
  const source = {
    close: vi.fn(),
    onmessage: null as ((event: { data: string }) => void) | null,
    onerror: null as (() => void) | null,
    readyState: 0,
  };
  const connect = vi.fn(function connectStream() {
    return source;
  });
  vi.stubGlobal("EventSource", connect);
  function push(status: OrderView["status"]) {
    const order: OrderView = {
      ...cart,
      restaurant,
      eta_minutes: 20,
      minutes_left: 20,
      order_id: "ord_1",
      status,
      timeline: [],
      split: [],
      approval: null,
      placed_at: new Date(0).toISOString(),
    };
    source.onmessage?.({ data: JSON.stringify(order) });
  }
  return { source, connect, push };
}

test("tracking catches up silently and announces each real stage change once across reconnects", () => {
  const { source, connect, push } = eventStream();
  const announced: string[] = [];
  const received: OrderView[] = [];
  const disconnected = vi.fn();
  followOrder(
    "ord_1",
    (order, changed) => {
      received.push(order);
      if (changed) announced.push(order.status);
    },
    disconnected,
  );
  expect(connect).toHaveBeenCalledWith("/api/orders/ord_1/events");
  push("ACCEPTED");
  expect(received[0]).toMatchObject({ status: "ACCEPTED", items: [dosa] });
  expect(announced).toEqual([]);
  push("PREPARING");
  source.onerror?.();
  expect(disconnected).toHaveBeenCalledWith(false);
  expect(source.close).not.toHaveBeenCalled();
  push("PREPARING");
  push("OUT_FOR_DELIVERY");
  push("DELIVERED");
  push("DELIVERED");
  expect(announced).toEqual(["PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"]);
  expect(source.close).toHaveBeenCalledOnce();
});

test.each(["DELIVERED", "CANCELLED"] as const)(
  "a first %s event closes the stream quietly",
  (status) => {
    const { source, push } = eventStream();
    const receive = vi.fn();
    followOrder("ord_1", receive, vi.fn());
    push(status);
    expect(receive).toHaveBeenCalledWith(expect.objectContaining({ status }), false);
    expect(source.close).toHaveBeenCalledOnce();
    expect(finished(status)).toBe(true);
  },
);

test("leaving the page closes tracking and ignores later events", () => {
  const { source, push } = eventStream();
  const receive = vi.fn();
  const stop = followOrder("ord_1", receive, vi.fn());
  expect(finished("PLACED")).toBe(false);
  stop();
  push("ACCEPTED");
  expect(source.close).toHaveBeenCalledOnce();
  expect(receive).not.toHaveBeenCalled();
});

const reply: GenieMessage = {
  id: "old",
  role: "assistant",
  parts: [
    { type: "text", text: "One." },
    { type: "text", text: "Two." },
  ],
};

function refusal(code: string, status = 409) {
  return Response.json({ error: { code, message: "Read the latest reply." } }, { status });
}

test("chat buttons send the chat id on adds, replacements and quantity changes only in chat", async () => {
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockImplementation(async () => Response.json(cart));
  vi.stubGlobal("fetch", fetch);
  const id = crypto.randomUUID();
  await addDish("D0001", 1, false, id);
  await addDish("D0001", 1, true, id);
  await setQuantity("D0001", 2, id);
  await setQuantity("D0001", 0, id);
  await addDish("D0001", 1, false);
  await setQuantity("D0001", 1);
  const requests = fetch.mock.calls.map(([url, options]) => [
    url,
    options?.method,
    JSON.parse(String(options?.body)),
  ]);
  const dish = { dish_id: "D0001", quantity: 1, replace_cart: false };
  expect(requests).toEqual([
    ["/api/cart/items", "POST", { ...dish, chat_id: id }],
    ["/api/cart/items", "POST", { ...dish, replace_cart: true, chat_id: id }],
    ["/api/cart/items/D0001", "PATCH", { quantity: 2, chat_id: id }],
    ["/api/cart/items/D0001", "PATCH", { quantity: 0, chat_id: id }],
    ["/api/cart/items", "POST", dish],
    ["/api/cart/items/D0001", "PATCH", { quantity: 1 }],
  ]);
});

test("the next turn follows the streamed assistant id, even after a refusal", async () => {
  const chat = openChat();
  const data = [
    { type: "start", messageId: "saved" },
    { type: "text-start", id: "text" },
    { type: "text-delta", id: "text", delta: "One dosa?" },
    { type: "text-end", id: "text" },
    { type: "finish" },
  ]
    .map((part) => `data: ${JSON.stringify(part)}\n\n`)
    .join("");
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(refusal("CHAT_BUSY"))
    .mockResolvedValueOnce(new Response(data))
    .mockResolvedValueOnce(refusal("RATE_LIMITED", 429));
  vi.stubGlobal("fetch", fetch);
  await sendTurn(chat, "Dosa");
  expect(await sendTurn(chat, "Dosa")).toBeNull();
  expect(lastReply(chat.messages)).toBe("saved");
  await sendTurn(chat, "Yes");
  expect(fetch.mock.calls.map(([, options]) => JSON.parse(String(options?.body)).after)).toEqual([
    null,
    null,
    "saved",
  ]);
  expect(chat.messages.map(textOf)).toEqual(["Dosa", "One dosa?"]);
});

test("a moved chat replaces history and restores the draft without resending it", async () => {
  const chat = openChat({ id: "chat", messages: [reply] });
  const latest = { id: chat.id, messages: [reply, { ...reply, id: "new" }] };
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(refusal("CHAT_MOVED"))
    .mockResolvedValueOnce(Response.json(latest));
  vi.stubGlobal("fetch", fetch);
  const result = await sendTurn(chat, " yes ");
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(JSON.parse(String(fetch.mock.calls[0]?.[1]?.body))).toEqual({
    id: chat.id,
    text: "yes",
    after: "old",
  });
  expect(fetch).toHaveBeenLastCalledWith("/api/chat", { method: "GET" });
  expect(chat.messages).toEqual([reply]);
  expect(result?.draft).toBe(" yes ");
  expect(result?.problem).toBe("Read the latest reply.");
  expect(result?.chat.messages).toEqual(latest.messages);
  expect(lastReply(result?.chat.messages ?? [])).toBe("new");
});

test("a failed history reload still removes the optimistic turn and keeps the draft", async () => {
  const chat = openChat();
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(refusal("CHAT_MOVED"))
      .mockRejectedValueOnce(new TypeError("Failed to fetch")),
  );
  const result = await sendTurn(chat, "Try dosa");
  expect(result?.draft).toBe("Try dosa");
  expect(result?.problem).toContain("Read the latest reply.");
  expect(chat.messages).toEqual([]);
});

test.each([
  ["CHAT_BUSY", 409],
  ["RATE_LIMITED", 429],
] as const)("%s rolls back the unsent message", async (code, status) => {
  const chat = openChat();
  const fetch = vi.fn().mockResolvedValue(refusal(code, status));
  vi.stubGlobal("fetch", fetch);
  const result = await sendTurn(chat, "Dosa");
  expect(fetch).toHaveBeenCalledOnce();
  expect(JSON.parse(fetch.mock.calls[0]?.[1].body)).toEqual({
    id: chat.id,
    text: "Dosa",
    after: null,
  });
  expect(chat.messages).toEqual([]);
  expect(result?.draft).toBe("Dosa");
  expect(openChat().id).not.toBe(chat.id);
});

test("a streamed error keeps its text, a fetch failure suggests checking the connection", async () => {
  const data = JSON.stringify({ type: "error", errorText: "Genie stopped. Try again." });
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(`data: ${data}\n\n`)));
  const result = await sendTurn(openChat(), "Dinner");
  expect(result?.problem).toBe("Genie stopped. Try again.");
  expect(failure(new TypeError("Failed to fetch"))).toContain("Check your connection");
});

test("home questions are consumed once and never taken from the URL", () => {
  const removeItem = vi.fn();
  vi.stubGlobal("sessionStorage", {
    getItem: vi.fn().mockReturnValueOnce("Dosa").mockReturnValue(null),
    removeItem,
  });
  vi.stubGlobal("location", { search: "?ask=yes" });
  expect(takeQuestion()).toBe("Dosa");
  expect(removeItem).toHaveBeenCalledWith("twiggy.ask");
  expect(takeQuestion()).toBeNull();
});

test("a missing profile keeps the destination and query", async () => {
  const assign = vi.fn();
  vi.stubGlobal("location", { pathname: "/restaurant/R001", search: "?dish=D0001", assign });
  await expect(checked(refusal("PROFILE_REQUIRED"))).rejects.toMatchObject({
    code: "PROFILE_REQUIRED",
  });
  expect(assign).toHaveBeenCalledWith("/profile?next=%2Frestaurant%2FR001%3Fdish%3DD0001");
});

test("order again keeps the latest copy of each meal regardless of line order", () => {
  const idli = { ...dosa, dish_id: "D0002", name: "Idli" };
  const latest = { restaurant, items: [dosa, idli] };
  const larger = { restaurant, items: [{ ...dosa, quantity: 2 }, idli] };
  const other = { ...latest, restaurant: { ...restaurant, restaurant_id: "R002" } };
  const meals = distinctMeals([latest, { restaurant, items: [idli, dosa] }, larger, other]);
  expect(meals).toEqual([latest, larger, other]);
});

test("trace omits empty and complex values and separates text parts", () => {
  expect(textOf(reply)).toBe("One.\n\nTwo.");
  expect(
    inputLines({ query: "  ", exclude_allergens: [], limit: 5, veg: true, max_price: 300 }),
  ).toEqual(["Restaurant limit · 5", "Vegetarian only · Yes", "Price up to · ₹300"]);
  expect(inputLines({ confirmation_id: "private" })).toEqual([]);
  expect(inputLines({ quantity: 0, dish_id: "D001" })).toEqual(["Quantity · 0"]);
});

test("Genie's own cancel shows on the earlier order card at once", () => {
  const placed = { order_id: "O1", status: "PLACED" } as OrderView;
  const cancelled = { ...placed, status: "CANCELLED" } as OrderView;
  const part = {
    type: "tool-cancel_order",
    toolCallId: "x",
    state: "output-available",
    input: { order_id: "O1" },
    output: cancelled,
  } satisfies Step;
  const messages = [reply, { ...reply, parts: [part] }];
  expect(newest(messages, placed)).toBe(cancelled);
  expect(newest(messages, { ...placed, order_id: "O2" }).status).toBe("PLACED");
});

test("a reply says which model wrote it, or that none did", () => {
  const metadata = {
    model: null,
    inputTokens: 0,
    outputTokens: 0,
    leftOut: 0,
    latencyMs: 1240,
    toolCalls: 0,
    open: null,
  };
  expect(writtenBy({ ...reply, metadata })).toContain("without an AI model");
  const written = writtenBy({ ...reply, metadata: { ...metadata, model: "some-model" } });
  expect(written).toBe("AI model some-model, 1.2 seconds");
  const checked = { ...metadata, model: "some-model", leftOut: 2 };
  expect(writtenBy({ ...reply, metadata: checked })).toContain("2 of its sentences were left out");
  expect(writtenBy(reply)).toBe("");
});

test("the second check has its own snapshot and replaces search results", () => {
  const search = {
    type: "tool-search_restaurants",
    toolCallId: "s",
    state: "output-available",
    input: { limit: 5 },
    output: NO_DISHES,
  } satisfies Step;
  expect(trace(search)).toBe("Found 0 dishes");
  expect(summary({ ...reply, parts: [search] }).search).toEqual(search.output);
  const check = { ...cart, confirmation_id: "second", expires_at: "later", asks_again_because: [] };
  const result = summary({
    ...reply,
    parts: [
      search,
      {
        type: "tool-place_order",
        toolCallId: "p",
        state: "output-available",
        input: { confirmation_id: "first" },
        output: {
          outcome: "needs_second_yes",
          order_id: null,
          status: null,
          total: check.total,
          confirmation_id: check.confirmation_id,
          order: null,
          second_confirmation: check,
          next_step: "",
        },
      },
    ],
  });
  expect(result.search).toBeUndefined();
  expect(result.placed?.second_confirmation).toEqual(check);
  expect(sameCart(check, cart)).toBe(true);
  expect(sameCart(check, { ...cart, address: "2 Hill Road" })).toBe(false);
  expect(sameCart(check, { ...cart, items: [{ ...dosa, dish_id: "D0002" }] })).toBe(false);
  expect(sameCart(check, { ...cart, eta_minutes: 30 })).toBe(false);
  expect(sameCart(check, { ...cart, restaurant: null })).toBe(false);
});

const waitingFor = (open: "preview" | "cancel" | "offer" | null): GenieMessage => ({
  ...reply,
  metadata: {
    model: null,
    inputTokens: 0,
    outputTokens: 0,
    leftOut: 0,
    latencyMs: 0,
    toolCalls: 0,
    open,
  },
});

test("the log line of a reply counts what happened and holds no word of the chat", () => {
  const refused: Step = {
    type: "tool-preview_order",
    state: "output-error",
    toolCallId: "b",
    input: {},
    errorText: "Contains egg.",
  };
  const message = { ...waitingFor("preview"), parts: [...reply.parts, refused, refused] };
  expect(JSON.parse(replyLine(message))).toEqual({
    event: "genie_reply",
    ...message.metadata,
    refused: 2,
  });
});

test("spoken words are sent, except while an order depends on them", () => {
  for (const open of ["preview", "cancel"] as const) {
    for (const words of ["yes", "place the order", "make it two", "हाँ"]) {
      expect(voiceTurn("", words, waitingFor(open))).toEqual({ text: words, send: false });
    }
  }
  expect(voiceTurn("One", " dosa ", waitingFor(null))).toEqual({ text: "One dosa", send: true });
  expect(voiceTurn("", "yes", waitingFor("offer")).send).toBe(true);
  expect(voiceTurn("", "dosa", undefined).send).toBe(true);
  expect(voiceTurn("typed only", " ", undefined).send).toBe(false);
  expect(voiceTurn("", "a".repeat(501), undefined).send).toBe(false);
});

test("only Genie's own sentences are read aloud, with amounts as people say them", () => {
  const cartStep: Step = {
    type: "tool-view_cart",
    state: "output-available",
    toolCallId: "c",
    input: {},
    output: cart,
  };
  const parts = [
    { type: "text" as const, text: "Spend ₹300 on 2 × Idli?" },
    cartStep,
    { type: "text" as const, text: "That leaves ₹1,200." },
  ];
  expect(spokenAnswer({ ...reply, parts })).toBe(
    "Spend 300 rupees on 2 Idli?\n\nThat leaves 1,200 rupees.",
  );
});

test("voice works under both browser names and explains a refused microphone", () => {
  class Mic {}
  for (const name of ["SpeechRecognition", "webkitSpeechRecognition"]) {
    expect(microphoneOf({ [name]: Mic } as unknown as Window)).toBe(Mic);
  }
  expect(microphoneOf({} as Window)).toBeUndefined();
  expect(microphoneProblem("not-allowed")).toContain("does not let Twiggy use the microphone");
  expect(microphoneProblem("no-speech")).toContain("Try again");
});

test("the examples follow the time of day and the weather", () => {
  const places = [{ is_open: true, names: ["Idli Sambar (Large)", "Pav Bhaji", "Vada Pav"] }];
  expect(examples(ideaFor({ meal: "breakfast", mood: null }, places))).toContain("Idli Sambar");
  expect(examples(ideaFor({ meal: "dinner", mood: "rainy" }, places))).toContain("Pav Bhaji");
});

test("no idea is a dish that nobody here cooks now", () => {
  const snack = { meal: "snack", mood: null } as const;
  const closed = { is_open: false, names: ["Vada Pav"] };
  expect(ideaFor(snack, [closed, { is_open: true, names: ["Medu Vada (Combo)"] }])).toBe(
    "Medu Vada",
  );
  expect(ideaFor(snack, [closed])).toBeUndefined();
  expect(examples(undefined)).not.toContain(undefined);
});

test("the home page offers only the foods that a restaurant in the city has", () => {
  const place = {
    restaurant_id: "R091",
    name: "Sweet Junction 91",
    description: "",
    descriptionFiltered: false,
    city: "Bengaluru" as const,
    cuisine: "Chinese",
    rating: 4,
    is_open: true,
    open_hours: "10:00-23:00",
    total: 1,
    fit: 1,
    from: 100,
    fast: 20,
    slow: 30,
    names: ["Kung Pao Chicken"],
    veg: null,
  };
  const page = renderToStaticMarkup(createElement(Browse, { places: [place], city: "Bengaluru" }));
  expect(page).toContain("</span>Chinese</button>");
  expect(page).not.toContain("Biryani");
});

test.each(CLIENTS)("%s gets the address and the token, and the token is in no URL", (client) => {
  const { values } = setup(client, "https://twiggy.test/mcp", "twg_secret");
  const text = values.map(([, value]) => value).join("\n");
  expect(text).toContain("https://twiggy.test/mcp");
  expect(text).toContain("Bearer twg_secret");
  expect(text).not.toMatch(/https?:\S*twg_secret/);
});

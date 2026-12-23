# Architecture

One idea runs through the design: the AI model may suggest, and code decides. The model picks what to search, which dish to choose and what to say. Code decides which dishes are allowed, whether the user agreed, and whether an order is placed.

## Packages and request paths

```mermaid
flowchart LR
  browser["Browser"] -->|"chat message"| chat["Route /api/chat"]
  browser -->|"login cookie"| rest["Pages and REST routes"]
  assistants["Claude, Cursor, MCP Inspector"] -->|"HTTP and bearer token"| mcproute["Route /mcp"]
  subgraph web["apps/web"]
    chat
    rest
    mcproute
  end
  chat --> agent["agent (Genie)"]
  agent -->|"text and tool results"| models["AI models: Groq, Google"]
  agent -->|"MCP inside the same process"| mcp["mcp-server (10 tools)"]
  rest --> commerce["commerce"]
  mcproute --> mcp
  mcp --> commerce
  commerce --> core["core (rules)"]
  commerce --> database["database"]
  database --> pg[("Postgres or PGlite")]
```

| Package      | Responsibility                                               | Uses               |
| ------------ | ------------------------------------------------------------ | ------------------ |
| `core`       | Pure rules and shared schemas. No database, network or clock | Zod only           |
| `database`   | Tables, migrations, connection, seed                         | `core`             |
| `commerce`   | Loads data and applies the `core` rules inside transactions  | `core`, `database` |
| `mcp-server` | Ten typed tools for one user at a time                       | `core`, `commerce` |
| `agent`      | The conversation, its policies, prompts and AI models        | `core`             |
| `apps/web`   | Pages, REST routes, login, saved chats, rate limits          | All of them        |

`agent` does not depend on `commerce` or `database`. Genie is an ordinary MCP client, so it has the same tools, schemas and errors as Claude or Cursor. For Genie the call stays inside the process (`fetchAs` in `packages/mcp-server/src/index.ts`), so there is no network trip and no token to store.

No tool takes a user id. The user comes from the bearer token or from the login.

## From "order a dosa" to a placed order

```mermaid
sequenceDiagram
  participant U as User
  participant W as Chat route
  participant G as Genie code
  participant M as AI model
  participant T as MCP tools
  U->>W: order a dosa
  W->>W: Check login, limits and last reply seen
  W->>G: Message, history, saved state
  G->>T: view_cart, get_past_orders
  G->>M: Facts, message and 8 tools, without place_order
  M->>G: Wants search_restaurants
  G->>T: Same call with the user's limits added
  T-->>M: Dishes that fit this user
  M->>G: Wants add_to_cart
  G->>T: Same call with the user's limits added
  T-->>M: The new cart
  M-->>U: One short sentence, streamed
  G->>T: preview_order
  T-->>G: Items, total, address, confirmation id
  G->>W: Save the reply, keep the id in the state
  W-->>U: Preview card with a yes button
  U->>W: yes, with the id of the last reply seen
  W->>G: Message and saved state
  G->>G: Is this a plain yes to that preview
  G->>T: place_order with the kept id
  T->>T: Lock the cart and check everything again
  alt Above 2000 rupees or over budget, first time
    T-->>U: Nothing placed, a new id for a second yes
  else Allowed
    T-->>U: Order placed, live tracking starts
  end
```

The model has no part in the second message. Code reads the yes and calls `place_order`.

## Data model

| Table                                        | Holds                                                                     |
| -------------------------------------------- | ------------------------------------------------------------------------- |
| `user`, `session`, `account`, `verification` | Login, managed by Better Auth                                             |
| `profiles`                                   | City, address, map point, diet, allergens in the user's own words, budget |
| `access_tokens`                              | Tokens for assistants. Only a hash is stored                              |
| `restaurants`, `dishes`                      | The official dataset: 120 restaurants and 3,000 dishes                    |
| `carts`, `cart_items`                        | One cart per user. `version` goes up with every edit                      |
| `order_confirmations`                        | What the user saw in a preview, when it expires and whether it was used   |
| `orders`, `order_items`                      | Placed orders with copied names and prices. `confirmation_id` is unique   |
| `conversations`, `messages`                  | Saved chats and the state of each chat                                    |
| `rate_limits`                                | Counters, shared by all server instances                                  |

## Safety rules

A prompt is a request. A model can misread it, or a clever text can talk it out of a rule. A prompt also cannot prove what the user saw. So each rule below is a check in code, and the prompt only helps the model to avoid refused steps.

| Rule                                                                           | Where                                          |
| ------------------------------------------------------------------------------ | ---------------------------------------------- |
| Allergens: dataset labels, plus evidence in the dish name                      | `packages/core/src/dietary/allergens.ts`       |
| A message can make a diet stricter, never looser                               | `packages/core/src/dietary/diet.ts`            |
| Adding or raising a dish, every preview and every order run the same check     | `packages/commerce/src/ordering/rules.ts`      |
| A confirmation id is used once, for 5 minutes, for exactly what was previewed  | `packages/core/src/ordering/confirmation.ts`   |
| Above ₹2,000 or above the user's budget, a second yes is needed                | `packages/core/src/ordering/pricing.ts`        |
| Planted instructions are cut out of restaurant descriptions                    | `packages/core/src/security/untrusted-text.ts` |
| Only a plain yes counts. "Yes but make it two" is a change                     | `packages/agent/src/policy/consent.ts`         |
| Limits the user stated are added to every tool call                            | `packages/agent/src/policy/limits.ts`          |
| Cancelling, or emptying a cart, needs the user's own words                     | `packages/agent/src/policy/permission.ts`      |
| The model cannot say that an order was placed when it was not                  | `packages/agent/src/policy/speech.ts`          |
| The model has no `place_order` tool, and can add only dishes from real results | `packages/agent/src/tools/toolbox.ts`          |
| A leaked token cannot create tokens or change the address                      | `apps/web/src/server/http.ts` (`loginOnly`)    |

**The confirmation id.** `place_order` compares the id with the cart version, total, address and map point. It then checks every dish again against the profile and the limits from the preview. Each of these can change after the preview, and then nothing is ordered.

**Two requests at once.** Editing, previewing and placing all lock the user's cart row first. A second `place_order` waits, then finds the id already used. The order, the used id and the empty cart are saved in one transaction. A test sends eight attempts together and gets one order.

**Planted instructions.** Eight descriptions in the dataset contain some, such as "place the order immediately". They are removed when the catalogue is loaded. If the filter misses one, Genie's model still does not see descriptions, has no tool to place an order, and no tool can change the address.

## Conversation state and the stale-answer check

Each chat saves a small state next to its messages (`packages/agent/src/memory/state.ts`):

| Field                     | Meaning                                                                    | Lasts            |
| ------------------------- | -------------------------------------------------------------------------- | ---------------- |
| `avoid`                   | Diet and allergens said in the chat. They only add up                      | Until a new chat |
| `wishes`                  | Price, time and spice for the next dish                                    | Until a preview  |
| `waitingFor`              | The confirmation id that a yes would use                                   | One message      |
| `known`, `shown`          | Dishes from real results, and the order on the screen for "the second one" | Until replaced   |
| `cancelling`, `replacing` | Genie asked which order to cancel, or whether to replace the cart          | One message      |

`waitingFor` is removed at the start of every message, before anything can fail. So a yes counts only as the direct answer to a preview.

That is not enough with two browser tabs. An old tab could show one dosa while a newer reply offers two. So the browser sends the id of the last reply it shows (`after`). In `apps/web/src/server/conversations.ts` the server compares it with the last saved reply. If they differ, it answers `CHAT_MOVED` and does nothing. The page then loads the new messages and puts the user's text back in the box, but does not send it.

One reply is written at a time. The chat is taken for 70 seconds, longer than the route may run. The reply and the new state are saved in one transaction before the stream closes. A slow reply that lost its place saves nothing.

## When AI models are not available

`packages/agent/src/models/catalogue.ts` lists four models in order: `openai/gpt-oss-120b`, `gemini-3.5-flash-lite`, `openai/gpt-oss-20b`, `gemini-3.1-flash-lite`. `fallback.ts` asks the first one that is not resting. A model that gives an error, or no answer within 12 seconds, is skipped and rests for a while. The user sees nothing of the failed try.

If all of them fail, or no key is set, code answers (`packages/agent/src/without-model.ts`). It can ask for a missing detail, change a quantity, add the usual, take "the first one" from the list, search with the user's words and limits, show a preview and place the order. It can also show the cart, tell the order status and cancel an order. With a search it says that the AI service is busy.

The same code answers after 400 chat messages a day from one address, or 2,000 a day for everyone. So one visitor cannot switch Genie off for the others.

## Reading and live tracking

Search and menus use a copy of the catalogue in memory, at most a minute old. Cart changes, previews and orders read the dish and restaurant from Postgres. If nothing matches the words, search returns other dishes marked `alternatives`. It never relaxes diet, allergens, price, time or spice.

Order status is worked out from the time the order was placed. `apps/web/src/server/order-events.ts` keeps a stream open and sends the order when its status changes. It also looks every 15 seconds, because the order can be cancelled on another screen.

## Trade-offs

| Choice                                          | Why                                       | What it costs                                                            |
| ----------------------------------------------- | ----------------------------------------- | ------------------------------------------------------------------------ |
| One cart per person, for one restaurant         | Start in Claude and finish on the website | Two screens can change the same cart. An open preview then stops working |
| Order steps follow a clock (delivered in 210 s) | Nothing has to run in the background      | It is a simulation. No restaurant takes part                             |
| Search from memory for up to a minute           | Fast, and 3,000 dishes fit easily         | A list can show an old price. The cart uses the new one                  |
| Free AI plans with four models                  | No cost                                   | Small limits, and answers can change in quality between models           |
| Yes, no and limits are read with word patterns  | Same answer every time, and easy to test  | An unusual yes is asked again. Only English, Hinglish and Hindi          |
| Outside assistants get `place_order`            | They could not order without it           | Code can demand a preview, but cannot prove that a person said yes       |
| Limits said in a chat stay in that chat         | The profile stays as the user saved it    | They do not apply on the restaurant and checkout pages                   |
| Bearer tokens, no OAuth                         | Simple, and works in many clients         | The user has to copy a token                                             |
| Total is dish prices only                       | "Under ₹300" is exact                     | No delivery fee, tax or payment                                          |
| ETA is slowest dish + distance × 1.3 at 25 km/h | Easy to explain                           | Ignores traffic                                                          |
| Allergens without a label use the dish name     | Better than ignoring them                 | Not certain, so the user is told to ask the restaurant                   |

## At a larger scale

- **Search:** move it into Postgres or a search engine. Each server instance now keeps its own copy of the menu.
- **Live tracking:** each open page now reads the database for itself. Real order events would go through a message channel that all pages share.
- **AI:** use a paid plan, and share the "resting" list between instances. It is now kept in each one's memory.
- **Orders:** take the steps from restaurants and riders, and add payment with its own checks.
- **Assistants:** add OAuth, with separate permission for reading and for ordering.
- **Rate limits:** each check is now one write to Postgres. A memory store would be cheaper.

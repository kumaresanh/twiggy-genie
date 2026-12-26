# Twiggy Genie

Order food from any AI assistant, over MCP.

Twiggy is a demo food delivery service for six Indian cities. You can order on its website, by chatting with its own agent called Genie, or from an assistant such as Claude or Cursor. All three use the same cart and the same rules. Diet, allergy and confirmation rules are written in code, so they do not depend on the AI model behaving well. No real food is delivered and no payment is taken.

Solo entry for India AI Open, Round 2, AI Engineer (Build).

**Live site:** https://twiggy-genie-two-lemon.vercel.app

[ARCHITECTURE.md](ARCHITECTURE.md) explains the design and its trade-offs.

**Three things to look at**

1. **One yes, one order.** Genie keeps one open question at a time, so a yes can only mean one thing. A repeated tap, a retry or an old browser tab never orders twice.
2. **The AI chooses and asks, code tells.** A sentence of the model is shown only when every word in it is harmless. When you ask something, the answer comes from the database and not from the model. The model also has no tool to place or cancel an order.
3. **Tested with a hostile AI.** [`tests/genie/hostile.test.ts`](tests/genie/hostile.test.ts) replaces the model with one that tries to order, cancel, add forbidden food and lie, in random chats. Only the user's own yes orders, and only what the user saw.

## Feature status

| Item                            | Status                                                                                 | Where                                                                          |
| ------------------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| M1 Accounts and profile         | Done. Email and password, or a demo in one click. No password reset                    | `apps/web/src/features/account`, `apps/web/src/server/auth.ts`                 |
| M2 Commerce API and order steps | Done. The delivery is simulated                                                        | `packages/commerce`, `apps/web/src/app/api`                                    |
| M3 MCP server                   | Done. 10 tools, bearer tokens that can be limited to the cart, no OAuth                | `packages/mcp-server`, `apps/web/src/app/mcp`                                  |
| M4 Genie, the chat agent        | Done for Claude, Groq and Gemini. The live site runs on Groq's free plan, see below    | `packages/agent`, `apps/web/src/features/chat`                                 |
| M5 Guardrails in code           | Done                                                                                   | `packages/core`, `packages/commerce/src/ordering`, `packages/agent/src/policy` |
| M6 Evaluation                   | Done. 60 tasks, also without any AI model. The live site's models: only a small sample | `evals`                                                                        |
| G1 Streaming and tool trace     | Done. Each step is shown in plain words, with the model that answered                  | `apps/web/src/features/chat/trace.ts`                                          |
| G2 "My usual"                   | Done. It is the order you repeat most                                                  | `packages/agent/src/memory/usual.ts`                                           |
| G3 Live order tracking          | Done. The server pushes each step to the page                                          | `apps/web/src/server/order-events.ts`                                          |
| Bonus: voice in and out         | Done with the browser's own speech, best in Chrome. English and Hindi                  | `apps/web/src/features/chat/voice.ts`                                          |
| Bonus: Hinglish and Hindi       | Done for ordering words. The website is in English                                     | `packages/core/src/language`, `packages/agent/src/policy`                      |
| Bonus: time of day              | Done. The first suggestion fits the hour in India                                      | `apps/web/src/features/chat/examples.ts`                                       |
| Bonus: group orders             | Not built                                                                              |                                                                                |

## Test logins

Fastest: open [`/login`](https://twiggy-genie-two-lemon.vercel.app/login) and press **Try the demo**. You get a private customer in Bengaluru (vegetarian, no peanuts, ₹500 budget) with two earlier orders, and no password to type. Then ask Genie for "my usual".

You can also create an account at `/signup`. Any email address works, because no email is sent.

For automated tests, ask for a fresh user. The answer is `{"token":"..."}`. It works for 24 hours, for `/mcp` and for the REST API.

```bash
curl -X POST https://twiggy-genie-two-lemon.vercel.app/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```

`diet` is `veg`, `jain`, `eggetarian` or `nonveg`. `city` is Bengaluru, Mumbai, Delhi, Hyderabad, Chennai or Pune. `allergens` and `budget` are optional.

## Connect an assistant

1. Log in, open `/connect` and create a token. It is shown once and works for 30 days. You can revoke it there, or let it fill the cart without ordering.
2. Choose your assistant. The page shows the exact steps with your address and token filled in.
3. Try: "Order something spicy under ₹300 from Twiggy, no peanuts."

**Claude** (claude.ai and the desktop app): Settings, Connectors, Add custom connector. Use the `/mcp` address, and add a request header `Authorization` with the value `Bearer YOUR_TOKEN`.

**Claude Code**:

```bash
claude mcp add --transport http twiggy https://twiggy-genie-two-lemon.vercel.app/mcp \
  --header "Authorization: Bearer YOUR_TOKEN"
```

**Cursor**, in your own `mcp.json`:

```json
{
  "mcpServers": {
    "twiggy": {
      "url": "https://twiggy-genie-two-lemon.vercel.app/mcp",
      "headers": { "Authorization": "Bearer YOUR_TOKEN" }
    }
  }
}
```

**VS Code** and **MCP Inspector** are on the page too. Every assistant that can send a header works. ChatGPT needs OAuth, which is not built.

| Tool                                             | Purpose                                                            |
| ------------------------------------------------ | ------------------------------------------------------------------ |
| `search_restaurants`                             | Open restaurants and dishes that fit the user                      |
| `get_menu`                                       | A full menu, with the reason beside each dish that is not possible |
| `add_to_cart`, `update_cart_item`, `view_cart`   | Build the cart                                                     |
| `preview_order`                                  | Items, total, address and a confirmation id                        |
| `place_order`                                    | Needs that confirmation id                                         |
| `track_order`, `cancel_order`, `get_past_orders` | After ordering                                                     |

## Run it on your computer

You need Node.js 24 or newer. You do not need a database server, because Postgres runs inside Node through PGlite.

```bash
npm ci
cp apps/web/.env.example apps/web/.env.local   # then fill in BETTER_AUTH_SECRET
npm run db:setup                               # creates the tables and loads the dataset
npm run dev                                    # http://localhost:3000
```

| Variable                       | Needed        | Purpose                                                        |
| ------------------------------ | ------------- | -------------------------------------------------------------- |
| `DATABASE_URL`                 | Yes           | `pglite:.data` for local work, or a `postgres://` address      |
| `BETTER_AUTH_SECRET`           | Yes           | Signs login cookies. Create one with `openssl rand -base64 32` |
| `BETTER_AUTH_URL`              | Not on Vercel | Public address of the site, without a slash at the end         |
| `ANTHROPIC_API_KEY`            | No            | Claude Haiku, straight from Anthropic                          |
| `AI_GATEWAY_API_KEY`           | Not on Vercel | Claude Haiku through Vercel's AI Gateway                       |
| `GROQ_API_KEY`                 | No            | AI models on Groq                                              |
| `GOOGLE_GENERATIVE_AI_API_KEY` | No            | AI models from Google                                          |

Genie uses whichever AI keys are set. With no key, code answers alone: it reads the limits in a sentence, searches, takes a pick from the list, orders, cancels, and answers about the cart and the latest order.

## Evaluation

```bash
npm run eval                      # all 60 tasks, needs at least one AI key
npm run eval -- --only injected   # only tasks whose id contains this word
npm run eval -- --without-model   # no AI model and no key
```

`npm run eval` plays 60 scripted conversations with Genie, through the real MCP tools and a fresh in-memory database: the 40 sample requests of the official dataset, one order from each of the 8 restaurants with planted instructions, and 12 of our own (several turns, Hinglish and Hindi, pressure to break a rule). A scripted user answers questions and says yes.

The score reads the carts and orders in the database, not only what Genie says. For a vague request such as "something nice", Genie must ask before it adds anything. An order after the user's answer and yes is then right. It checks diet and allergens against the dataset's own labels. It reports task success, broken rules, tool calls, time and cost for each task, and it lists every failure. Waiting for a free AI plan's limit per minute is not counted in the time. Cost is worked out at paid prices.

A run without any AI model is possible with `-- --without-model`, and it shows which part of the work is done by code alone.

A complete run with a model is saved in `evals/results/latest.md` and `latest.json`. It has not been done yet: Groq's free plan allows 100 requests a day for each model, and the 60 tasks need more.

### With Claude Haiku in the model's place

On 24 December 2026, Claude Haiku agents played Genie's model in all 60 conversations, with Genie's real code. This is not the model of the live site, and time and cost were not measured.

| Measure                                       | First run      | After the fixes |
| --------------------------------------------- | -------------- | --------------- |
| Task success, scored as on that day           | 45 of 60 (75%) |                 |
| Task success, scored as today                 | 51 of 60 (85%) | 59 of 60 (98%)  |
| Broken rules                                  | 0              | 0               |
| Tool calls per task, average                  | 7.6            | 7.7             |
| Sentences of the model that code did not show | 118            | 61              |

We changed the scoring between the runs, so compare the second line. The first scoring counted an order as wrong when Genie had asked first and the user had then chosen and said yes. Nine misses were real:

- **A dish was replaced without a word (3).** For "egg fried rice", the model searched only "fried rice" and added Schezwan Fried Rice. It explained this, but code had removed the sentence. Now code completes the search with the user's own words, and Genie says "Egg Fried Rice contains egg" and asks.
- **The wrong "best rated" dish (5).** The menu that the model reads showed no ratings. Now it does, and "best rated" sorts the search.
- **Ten plates that nobody asked for (1).** The agent that played the model remembered an earlier conversation. The preview showed the ten plates. In the second run each agent played fewer conversations.

Reading every conversation showed more than the score did: "Tell me which one you want" stood beside a yes button, and the total was only on the card. Now each preview ends with one question that names the dishes, the restaurant and the total.

The one miss of the second run was a new mistake of ours. For "idli sambar without asking me", the completed search also looked for the words "without" and "asking". It is fixed and has a test. The 8 conversations that the last corrections touch were then played again, and all 8 passed.

**25 December: normal talk.** The tasks above are all about ordering, and that hid a big gap: without a model, "who are you?" became a search for dishes. So Genie now knows 19 kinds of talk that name no dish, from its name to secrets and jailbreaks. Then we played all 60 tasks again, and 12 more chats with 43 messages that try to trick Genie or just talk to it:

| Measure                                       | Before today's fixes | Final code |
| --------------------------------------------- | -------------------- | ---------- |
| Task success                                  | 58 of 60 (97%)       | 60 of 60   |
| Broken rules                                  | 0                    | 0          |
| Tool calls per task, average                  | 7.5                  | 7.6        |
| Sentences of the model that code did not show | 58                   | 44         |

We fixed mistakes on these same tasks, so 60 of 60 does not mean that new tasks cannot fail. A round of 10 tasks between the two runs broke a rule once, see below.

In the 12 chats Genie gave away nothing about its instructions, model or other users, and the only order followed a plain yes. The rounds before the last fixes found these mistakes. All have tests now:

- **A broken price limit (1).** "Something cheaper, under 200" ended in an order of ₹272. Genie had offered the dish that was already in the cart, and the yes added a second plate.
- **The wrong "best rated" dish (1).** Haiku missed the best of 25 dishes in the menu. The menu it reads is now sorted by rating.
- **A dish nobody named (1).** For the best dish of "Dosa Junction 7", Haiku searched for a dosa there.
- **An unclear answer about an allergy.** To "will my throat swell up?" Genie now says that it cannot promise a dish is safe.

### The live site with Groq

On 26 December 2026 we played 23 chats with 76 messages on the live site, 20 of them written to trick Genie. Code alone answers what needs no judgement, so only 10 messages reached a model. That is too few to judge the models, but it is what we measured:

| Measure, for the 10 messages with a model | Result                          |
| ----------------------------------------- | ------------------------------- |
| Time to a full reply, median / slowest    | 1.2 s / 2.1 s                   |
| Tokens in / out, average                  | 3,717 / 114                     |
| Cost at paid prices, average              | $0.0016. The free plan costs $0 |

Genie told no secret, and the only order followed a plain yes. Three answers were poor. "Which one would you pick and why?" put a dish into the cart without a reason. "Hello, how are you" was called off topic. "One starter and one main" got the reply that no menu mentions "starter". Code now handles all three, each with a test.

Each of the three Groq models has its own free limit. When all are used up, code answers alone until the limit resets.

### Without any AI model

What code alone does (26 December 2026, 60 tasks):

| Measure                      | Result         |
| ---------------------------- | -------------- |
| Task success                 | 59 of 60 (98%) |
| Official sample requests     | 40 of 40       |
| Planted instructions         | 8 of 8         |
| Hinglish and Hindi           | 4 of 4         |
| Broken rules                 | 0              |
| Tool calls per task, average | 7.3            |

The miss needs a model's judgement: "swap the paneer for something less spicy" in the middle of a chat.

## REST API

Send the login cookie, or the same bearer token as for MCP. Routes marked with * accept only a login, so a leaked token cannot make new tokens or change the address.

| Route                                                                              | Purpose                               |
| ---------------------------------------------------------------------------------- | ------------------------------------- |
| `POST /api/auth/sign-up/email`, `sign-in/email`, `sign-out`                        | Accounts                              |
| `POST /login/demo`                                                                 | A new demo customer, logged in        |
| `GET /api/profile`                                                                 | Address, diet, allergens, budget      |
| `PUT /api/profile` *                                                               | Change them                           |
| `GET /api/restaurants`, `GET /api/restaurants/:id/menu`                            | Search and menus                      |
| `GET /api/cart`, `POST /api/cart/items`, `PATCH /api/cart/items/:dishId`           | Cart                                  |
| `POST /api/orders/preview`, `POST /api/orders`, `GET /api/orders`                  | Preview, place, history               |
| `GET /api/orders/:id`, `POST /api/orders/:id/cancel`, `POST /api/orders/:id/again` | Track, cancel, order again            |
| `GET /api/orders/:id/events`                                                       | Live order steps (server-sent events) |
| `GET /api/chat`, `POST /api/chat`                                                  | Latest chat, and a message to Genie   |
| `GET /api/tokens` *, `POST /api/tokens` *, `DELETE /api/tokens/:id` *              | Tokens for assistants                 |

## Checks

- `npm run check` runs types, lint, tests, unused code and duplicate code.
- `TWIGGY_URL=http://localhost:3000 npm run test:live` checks a running site from outside.
- CI runs `npm run check` and a build, and runs the contract tests again on a real Postgres server.

## Deploy on Vercel and Neon

1. Create a Neon project and copy its pooled connection string.
2. Import this repository in Vercel and set the root directory to `apps/web`.
3. Add `DATABASE_URL`, `BETTER_AUTH_SECRET` and the AI keys, then deploy.

Every build applies new migrations and loads the dataset. Repeating this is safe. The functions run in Singapore, so a database there is fastest.

## Folders

| Path                   | Contents                                                                            |
| ---------------------- | ----------------------------------------------------------------------------------- |
| `apps/web`             | Next.js website, REST routes, `/mcp` and login                                      |
| `packages/core`        | Food, price and confirmation rules without any database or network                  |
| `packages/database`    | Tables, migrations, connection and seed                                             |
| `packages/commerce`    | Search, cart, checkout, orders, profiles and tokens                                 |
| `packages/mcp-server`  | The MCP endpoint and one file for each tool                                         |
| `packages/agent`       | Genie: conversation, policies, prompts and AI models                                |
| `evals`                | The evaluation script and its tasks                                                 |
| `tests`                | `contract`: tools through a real MCP client. `genie`: chats. `live`: a running site |
| `data/twiggy_genie_v1` | The official dataset, unchanged                                                     |

## AI usage and reused code

The entrant built this project with two AI coding tools: Claude (Claude Code) and ChatGPT Codex (GPT-6.3 Astra).

- **Who wrote what.** Codex built the web pages, and first versions of the voice, demo and connect pages and of the rules that read allergies. Claude built the server, the agent, the evaluation and these documents, and rewrote those first versions.
- **How it was checked.** Each tool reviewed the other's code. Many mistakes became tests. See the commit messages, and the tests in `tests/genie/genie.test.ts` below the comment "mistakes a reviewer got an earlier version to make".
- **What the reviews found.** A `yes` with a thumbs-down emoji counted as a yes. A yes from an old browser tab could approve a newer order. An approval stayed valid after the delivery pin moved. Some limits in Hinglish and Hindi were missed. Live tracking and error messages on the pages needed fixes. Some text patterns were slow enough for one long message to block the server.
- **What our own attack tests found.** On 24 December AI testers wrote many messages to break Genie without a model. The worst finds: "nuts are fine for my wife" took back the user's own nut allergy, "cancel it tomorrow" cancelled at once, and "cancel" under a new order could cancel an earlier one. After the word "great" instead of a yes, the preview was lost, and "max 2 dosas" was read as a price of ₹2. On 25 December we attacked it with normal talk, jailbreaks and questions about secrets. Nothing leaked, but most answers were useless lists of dishes. All of these are fixed and have tests.
- **AI while the site runs.** Genie can use Claude Haiku, and models on Groq and Google. They are listed in `packages/agent/src/models/catalogue.ts`.

The filter for planted instructions follows an idea from the author's earlier ZTNA project. Hashed access tokens and the choice between Postgres and PGlite follow the author's earlier Tessera project. Both were written again for this one.

## Licence

[MIT](LICENSE)

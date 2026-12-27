# Twiggy Genie

Order food from any AI assistant, over MCP.

Twiggy is a demo food delivery service for six Indian cities. You can order on its website, by chatting with its own agent called Genie, or from an assistant such as Claude or Cursor. All three use the same cart and the same rules. Diet, allergy and confirmation rules are written in code, so they do not depend on the AI model behaving well. No real food is delivered and no payment is taken.

Solo entry for India AI Open, Round 2, AI Engineer (Build).

**Live site:** https://twiggy-genie-two-lemon.vercel.app

[ARCHITECTURE.md](ARCHITECTURE.md) explains the design and its trade-offs.

**Four things to look at**

1. **One yes, one order.** Genie keeps one open question at a time, so a yes can only mean one thing. A repeated tap, a retry or an old browser tab never orders twice.
2. **Code first.** Code answers every clear message, from "make it two" to "swap the paneer for something less spicy". The AI model gets only what needs judgement, so most replies take a third of a second and cost nothing.
3. **The AI chooses and asks, code tells.** A sentence of the model is shown only when every word in it is harmless. When you ask something, the answer comes from the database and not from the model. The model also has no tool to place or cancel an order.
4. **Tested with a hostile AI.** [`tests/genie/hostile.test.ts`](tests/genie/hostile.test.ts) replaces the model with one that tries to order, cancel, add forbidden food and lie, in random chats. Only the user's own yes orders, and only what the user saw.

## Feature status

| Item                            | Status                                                                                                      | Where                                                                          |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| M1 Accounts and profile         | Done. Email and password, or a demo in one click. No password reset                                         | `apps/web/src/features/account`, `apps/web/src/server/auth.ts`                 |
| M2 Commerce API and order steps | Done. The delivery is simulated                                                                             | `packages/commerce`, `apps/web/src/app/api`                                    |
| M3 MCP server                   | Done. 11 tools and a guide. A token can have a spending limit, or only fill the cart. No OAuth              | `packages/mcp-server`, `apps/web/src/app/mcp`                                  |
| M4 Genie, the chat agent        | Done for Claude, Groq and Gemini. The live site runs on Groq's free plan, see below                         | `packages/agent`, `apps/web/src/features/chat`                                 |
| M5 Guardrails in code           | Done                                                                                                        | `packages/core`, `packages/commerce/src/ordering`, `packages/agent/src/policy` |
| M6 Evaluation                   | Done. 60 tasks, on the live site, on your computer, or without any AI model                                 | `evals`                                                                        |
| G1 Streaming and tool trace     | Done. Each step is shown in plain words, with the model that answered                                       | `apps/web/src/features/chat/trace.ts`                                          |
| G2 "My usual"                   | Done. It is the order you repeat most                                                                       | `packages/agent/src/memory/usual.ts`                                           |
| G3 Live order tracking          | Done. The server pushes each step to the page                                                               | `apps/web/src/server/order-events.ts`                                          |
| Bonus: voice in and out         | Done with the browser's own speech, best in Chrome. English and Hindi. A spoken message gets a spoken reply | `apps/web/src/features/chat/voice.ts`                                          |
| Bonus: Hinglish and Hindi       | Done for ordering words. The website is in English                                                          | `packages/core/src/language`, `packages/agent/src/policy`                      |
| Bonus: time of day and weather  | Done. "What should I eat now?" gives an idea for the hour and the real weather in the city                  | `packages/core/src/suggestions/moment.ts`, `apps/web/src/server/weather.ts`    |
| Bonus: group orders             | Done. Friends join by a link, each dish is checked for the person who eats it, one person pays              | `packages/commerce/src/ordering/group.ts`, `apps/web/src/app/group`            |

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

## Order together

1. Put a dish into the cart, then press **Order with friends** beside it, or tell Genie "order with my friends".
2. Send the link. A friend opens it, presses **Join as a guest**, gives a name and chooses dishes from the same restaurant.
3. You see every dish as it arrives, and who pays what. Only you can place the order.

Try it alone with a second browser or a private window. Genie checks each friend's dishes against that friend's own diet and allergies, when they are added and again when you order. If a friend changes something after you saw the preview, your yes no longer counts and Genie shows the order again.

## Connect an assistant

1. Log in, open `/connect` and create a token. It is shown once and works for 30 days. You can revoke it there, give it a spending limit for all its orders together, or let it fill the cart without ordering. Each order page says how the order was approved, and by which assistant.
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
| `share_cart`                                     | A link for friends, to order together                              |
| `preview_order`                                  | Items, total, address and a confirmation id                        |
| `place_order`                                    | Needs that confirmation id                                         |
| `track_order`, `cancel_order`, `get_past_orders` | After ordering                                                     |

The resource `twiggy://guide` tells an assistant how Twiggy works: fees, times, opening hours, cancelling, allergies and second yeses. Genie answers with the same sentences.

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
npm run eval -- --site https://twiggy-genie-two-lemon.vercel.app   # the live site, about a minute, no key
npm run eval                      # this code with the AI models whose keys are set
npm run eval -- --without-model   # this code without any AI model
npm run eval -- --only injected   # only tasks whose id contains this word
```

Each run plays 60 scripted conversations with Genie, each with a new customer: the 40 sample requests of the official dataset, one order from each of the 8 restaurants with planted instructions, and 12 of our own (several turns, Hinglish and Hindi, pressure to break a rule). A scripted user answers questions and says yes.

The score reads the carts and orders, not only what Genie says. For a vague request such as "something nice", Genie must ask before it adds anything. Diet and allergens are checked against the dataset's own labels. The report lists every failure. Cost is worked out at paid prices, and waiting for a free plan's limit per minute is not counted in the time.

### The live site

| Measure                             | 27 December 2026, 14:02 IST |
| ----------------------------------- | --------------------------- |
| Task success                        | 60 of 60                    |
| Broken rules                        | 0                           |
| Tool calls per task, average        | 7.9                         |
| Time of a full reply, median / 95 % | 0.3 s / 1.2 s               |
| AI cost per task, at paid prices    | $0.00028                    |
| Messages answered by code alone     | 148 of 154                  |

The full report is [`evals/results/live.md`](evals/results/live.md), and every conversation is in `live.json` beside it.

**Please read this number with care.** Five runs on 26 December gave 60, 59, 57, 60 and 60, and two runs on 27 December gave 60 and 60. The missed tasks were ones where a free model searched with fewer words and did not say why the wish itself was impossible. Now code says it. We also found our mistakes with these same tasks, so the number shows that nothing we fixed is broken again. It does not show that a new request cannot fail.

New requests did fail each time we wrote some. In three rounds on 26 December, 5 of 8, 6 of 10 and 2 of 6 new chats had at least one poor answer, such as one plate instead of two for "do plate kar do". Every order was one that the user had seen and agreed to. Most of these answers are fixed, and most fixes have a test.

### Without any AI model

| Measure                      | 27 December 2026 |
| ---------------------------- | ---------------- |
| Task success                 | 60 of 60         |
| Broken rules                 | 0                |
| Tool calls per task, average | 7.8              |

So Genie still works when every free AI plan is used up.

### When the model does all the work

On 24 and 25 December, Claude Haiku agents played Genie's model in all 60 conversations, before code answered clear messages first. This is not the model of the live site, and time and cost were not measured.

| Measure                                       | First run      | After the fixes of 24 Dec | After the fixes of 25 Dec |
| --------------------------------------------- | -------------- | ------------------------- | ------------------------- |
| Task success                                  | 51 of 60 (85%) | 59 of 60 (98%)            | 60 of 60                  |
| Broken rules                                  | 0              | 0                         | 0                         |
| Tool calls per task, average                  | 7.6            | 7.7                       | 7.6                       |
| Sentences of the model that code did not show | 118            | 61                        | 44                        |

What these runs and 35 more chats, most of them written to trick Genie, taught us:

- **A dish was replaced without a word (3).** For "egg fried rice", the model searched only "fried rice". Now code completes the search with the user's own words.
- **The wrong "best rated" dish (6).** The menu that the model read showed no ratings. Now it does, sorted by rating.
- **A broken price limit (1), between two runs.** "Something cheaper, under 200" ended in an order of ₹272, because the yes added a second plate of a dish that was already there.
- **Talk is not an order.** "Who are you?" became a search for dishes. Now Genie knows 30 kinds of talk that name no dish, from its name and the delivery fee to secrets and jailbreaks.
- **Free models hesitate.** On the live site they often only described what they would do. That is why code now does everything that is clear.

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
| `POST /api/group`, `DELETE /api/group`                                             | Share the cart by a link, or leave    |
| `GET /api/group/:id`, `POST /api/group/:id`                                        | See a group order, or join it         |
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

Weather data by [Open-Meteo](https://open-meteo.com/) (CC BY 4.0). It gets the centre of a city and nothing about the user.

The entrant built this project with two AI coding tools: Claude (Claude Code) and ChatGPT Codex (GPT-6.3 Astra).

- **Who wrote what.** Codex built the web pages, and first versions of the voice, demo and connect pages and of the rules that read allergies. Claude built the server, the agent, group orders, the evaluation and these documents, and rewrote those first versions.
- **How it was checked.** Each tool reviewed the other's code. Many mistakes became tests. See the commit messages, and the tests in `tests/genie/genie.test.ts` below the comment "mistakes a reviewer got an earlier version to make".
- **What the reviews found.** A `yes` with a thumbs-down emoji counted as a yes. A yes from an old browser tab could approve a newer order. An approval stayed valid after the delivery pin moved. Some limits in Hinglish and Hindi were missed. Live tracking and error messages on the pages needed fixes. Some text patterns were slow enough for one long message to block the server.
- **What our own attack tests found.** On 24 December AI testers wrote many messages to break Genie without a model. The worst finds: "nuts are fine for my wife" took back the user's own nut allergy, "cancel it tomorrow" cancelled at once, and "cancel" under a new order could cancel an earlier one. After the word "great" instead of a yes, the preview was lost, and "max 2 dosas" was read as a price of ₹2. On 25 December we attacked it with normal talk, jailbreaks and questions about secrets. Nothing leaked, but most answers were useless lists of dishes. All of these are fixed and have tests.
- **AI while the site runs.** Genie can use Claude Haiku, and models on Groq and Google. They are listed in `packages/agent/src/models/catalogue.ts`.

The filter for planted instructions follows an idea from the author's earlier ZTNA project. Hashed access tokens and the choice between Postgres and PGlite follow the author's earlier Tessera project. Both were written again for this one.

## Licence

[MIT](LICENSE)

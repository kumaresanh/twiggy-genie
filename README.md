# Twiggy Genie

Order food from any AI assistant, over MCP.

Twiggy is a demo food delivery service for six Indian cities. You can order on its website, by chatting with its own agent called Genie, or from an assistant such as Claude or Cursor. All three use the same cart and the same rules. Diet, allergy and confirmation rules are written in code, so they do not depend on the AI model behaving well. No real food is delivered and no payment is taken.

Solo entry for India AI Open, Round 2, AI Engineer (Build).

**Live site:** https://twiggy-genie-two-lemon.vercel.app

[ARCHITECTURE.md](ARCHITECTURE.md) explains the design and its trade-offs. [docs/WALKTHROUGH.md](docs/WALKTHROUGH.md) is a guided tour of the code.

## Feature status

| Item                            | Status                                                    | Where                                                                          |
| ------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------ |
| M1 Accounts and profile         | Done. Email and password only, no password reset          | `apps/web/src/features/account`, `apps/web/src/server/auth.ts`                 |
| M2 Commerce API and order steps | Done. The delivery is simulated                           | `packages/commerce`, `apps/web/src/app/api`                                    |
| M3 MCP server                   | Done. 10 tools, bearer token, no OAuth                    | `packages/mcp-server`, `apps/web/src/app/mcp`                                  |
| M4 Genie, the chat agent        | Done                                                      | `packages/agent`, `apps/web/src/features/chat`                                 |
| M5 Guardrails in code           | Done                                                      | `packages/core`, `packages/commerce/src/ordering`, `packages/agent/src/policy` |
| M6 Evaluation                   | Script done with 60 tasks. The run with AI models is next | `evals`                                                                        |
| G1 Streaming and tool trace     | Done. Each tool step is shown in plain words              | `apps/web/src/features/chat/trace.ts`                                          |
| G2 "My usual"                   | Done. It is the order you repeat most                     | `packages/agent/src/memory/usual.ts`                                           |
| G3 Live order tracking          | Done. The server pushes each step to the page             | `apps/web/src/server/order-events.ts`                                          |
| Hinglish and Hindi              | Done for common ordering words. The website is in English | `packages/core/src/language/hindi.ts`, `packages/agent/src/policy`             |

## Test logins

Create an account on the live site at `/signup`. Any email address works, because no email is sent.

For automated tests, ask for a fresh user. The answer is `{"token":"..."}`. It works for 24 hours, for `/mcp` and for the REST API.

```bash
curl -X POST https://twiggy-genie-two-lemon.vercel.app/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```

`diet` is `veg`, `jain`, `eggetarian` or `nonveg`. `city` is Bengaluru, Mumbai, Delhi, Hyderabad, Chennai or Pune. `allergens` and `budget` are optional.

## Connect an assistant

1. Log in, open `/connect` and create a token. It is shown once and works for 30 days. You can revoke it there.
2. Add Twiggy to your assistant. The page fills in the address and the token for you.
3. Try: "Order something spicy under ₹300 from Twiggy, no peanuts."

**Cursor**, in your private MCP settings:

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

**Claude Desktop**, in Settings, Developer, Edit config:

```json
{
  "mcpServers": {
    "twiggy": {
      "command": "npx",
      "args": [
        "-y",
        "mcp-remote",
        "https://twiggy-genie-two-lemon.vercel.app/mcp",
        "--header",
        "Authorization:${AUTH_HEADER}"
      ],
      "env": { "AUTH_HEADER": "Bearer YOUR_TOKEN" }
    }
  }
}
```

**MCP Inspector**: run `npx @modelcontextprotocol/inspector`, choose Streamable HTTP, enter the `/mcp` address and set the `Authorization` header to `Bearer YOUR_TOKEN`.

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
| `GROQ_API_KEY`                 | No            | AI models on Groq                                              |
| `GOOGLE_GENERATIVE_AI_API_KEY` | No            | AI models from Google                                          |

Genie uses whichever AI keys are set. With no key it still searches, takes a pick from the list, orders, and answers about the cart and the latest order. It does not understand free sentences as well.

## Evaluation

```bash
npm run eval                      # all 60 tasks, needs at least one AI key
npm run eval -- --only injected   # only tasks whose id contains this word
npm run eval -- --without-model   # no AI model and no key
```

`npm run eval` plays 60 scripted conversations with Genie, through the real MCP tools and a fresh in-memory database: the 40 sample requests of the official dataset, one order from each of the 8 restaurants with planted instructions, and 12 of our own (several turns, Hinglish and Hindi, pressure to break a rule). A scripted user answers questions and says yes.

The score reads the carts and orders in the database, not only what Genie says. It checks diet and allergens against the dataset's own labels. It reports task success, broken rules, tool calls, time and cost for each task, and it lists every failure. Waiting for a free AI plan's limit per minute is not counted in the time. Cost is worked out at paid prices.

A run without any AI model is possible with `-- --without-model`, and it shows which part of the work is done by code alone.

A complete run with a model is saved in `evals/results/latest.md` and `latest.json`. The run with AI models has not been done yet, so there are no numbers for it here.

What code alone does, without any AI model (23 December 2026, 60 tasks):

| Measure                      | Result           |
| ---------------------------- | ---------------- |
| Task success                 | 44 of 60 (73.3%) |
| Official sample requests     | 39 of 40         |
| Broken rules                 | 0                |
| Tool calls per task, average | 8.3              |

## REST API

Send the login cookie, or the same bearer token as for MCP. Routes marked with * accept only a login, so a leaked token cannot make new tokens or change the address.

| Route                                                                              | Purpose                               |
| ---------------------------------------------------------------------------------- | ------------------------------------- |
| `POST /api/auth/sign-up/email`, `sign-in/email`, `sign-out`                        | Accounts                              |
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

- **Who wrote what.** Codex built the web pages. Claude built the server, the agent, the evaluation and these documents. Codex also wrote the first fix for some search and checkout mistakes in the server.
- **How it was checked.** Each tool reviewed the other's code. Many mistakes became tests. See the commit messages, and the tests in `tests/genie/genie.test.ts` below the comment "mistakes a reviewer got an earlier version to make".
- **What the reviews found.** A `yes` with a thumbs-down emoji counted as a yes. A yes from an old browser tab could approve a newer order. An approval stayed valid after the delivery pin moved. Some limits in Hinglish and Hindi were missed. Live tracking and error messages on the pages needed fixes. Some text patterns were slow enough for one long message to block the server.
- **AI while the site runs.** Genie uses models on Groq and Google. They are listed in `packages/agent/src/models/catalogue.ts`.

The filter for planted instructions follows an idea from the author's earlier ZTNA project. Hashed access tokens and the choice between Postgres and PGlite follow the author's earlier Tessera project. Both were written again for this one.

## Licence

[MIT](LICENSE)

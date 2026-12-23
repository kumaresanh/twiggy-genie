# Twiggy Genie

Order food from any AI assistant, over MCP.

Say "order something spicy under ₹300 that arrives in 30 minutes, no peanuts, I'm vegetarian" in Claude, Cursor or Twiggy's own chat, and get the right dish. Allergy, diet and confirmation rules are enforced in code, so they do not depend on the model behaving well.

Built for India AI Open, Round 2 (AI Engineer, Build).

## Status

| Requirement           | State                                     |
| --------------------- | ----------------------------------------- |
| M1 Auth and profile   | API done. Sign-up pages planned           |
| M2 Commerce API       | Done                                      |
| M3 MCP server         | Done, tested with the official MCP client |
| M4 Genie agent        | Planned                                   |
| M5 Guardrails in code | Done for the API and MCP tools            |
| M6 Evals              | Planned                                   |

There is no live link yet.

## Setup

Requires Node.js 24 or newer. Local work needs no database server: Postgres runs inside Node through PGlite.

```bash
npm ci
cp apps/web/.env.example apps/web/.env.local   # then fill in BETTER_AUTH_SECRET
npm run db:setup
npm run dev
```

## Connect an assistant over MCP

Create a test user. The answer is `{"token":"..."}`, valid for 24 hours.

```bash
curl -X POST http://localhost:3000/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```

`diet` is `veg`, `jain`, `eggetarian` or `nonveg`. Then add the server to any client that supports Streamable HTTP:

- URL: `http://localhost:3000/mcp`
- Header: `Authorization: Bearer <token>`

| Tool                                             | Purpose                                                                            |
| ------------------------------------------------ | ---------------------------------------------------------------------------------- |
| `search_restaurants`                             | Open restaurants and safe dishes, by words, cuisine, price, rating, time and spice |
| `get_menu`                                       | A full menu, with the reason beside each dish the user cannot order                |
| `add_to_cart`, `update_cart_item`, `view_cart`   | Build the cart                                                                     |
| `preview_order`                                  | Items, total, address and a confirmation id                                        |
| `place_order`                                    | Needs that confirmation id                                                         |
| `track_order`, `cancel_order`, `get_past_orders` | After ordering                                                                     |

## REST API

Send the login cookie or the same bearer token.

| Route                                                                    | Purpose                          |
| ------------------------------------------------------------------------ | -------------------------------- |
| `POST /api/auth/sign-up/email`, `sign-in/email`, `sign-out`              | Accounts                         |
| `GET`, `PUT /api/profile`                                                | Address, diet, allergens, budget |
| `GET /api/restaurants`, `GET /api/restaurants/:id/menu`                  | Search and menus                 |
| `GET /api/cart`, `POST /api/cart/items`, `PATCH /api/cart/items/:dishId` | Cart                             |
| `POST /api/orders/preview`, `GET`, `POST /api/orders`                    | Preview, history, place          |
| `GET /api/orders/:id`, `POST /api/orders/:id/cancel`                     | Track and cancel                 |
| `GET`, `POST /api/tokens`, `DELETE /api/tokens/:id`                      | Tokens for assistants            |

## Deploy on Vercel and Neon

1. Create a Neon project in Singapore and copy its pooled connection string.
2. Import this repository in Vercel and set the root directory to `apps/web`.
3. Add `DATABASE_URL` and `BETTER_AUTH_SECRET`, then deploy.

Every build applies new migrations and loads the dataset, which is safe to repeat. Functions run in Singapore, next to the database.

## Checks

`npm run check` runs types, lint, tests, unused-code and duplicate-code checks. With a server running, `TWIGGY_URL=http://localhost:3000 npm run test:live` checks it from outside. CI also runs the contract tests on a real Postgres server.

## Layout

| Path                   | Contents                                                                  |
| ---------------------- | ------------------------------------------------------------------------- |
| `apps/web`             | Next.js app: REST routes, `/mcp`, login                                   |
| `packages/core`        | Ordering rules as pure functions, and the shared input and output schemas |
| `packages/database`    | Tables, migrations, connection, seed                                      |
| `packages/commerce`    | Search, cart, checkout, orders, profiles, access tokens                   |
| `packages/mcp-server`  | MCP endpoint and one file per tool                                        |
| `tests`                | `contract`: all tools through a real MCP client. `live`: a running site   |
| `data/twiggy_genie_v1` | Official dataset, unchanged                                               |

[ARCHITECTURE.md](ARCHITECTURE.md) has the design, data model and trade-offs.

## AI usage and reused code

- Claude Code was used for planning, research, code, tests and documentation, under the author's direction.
- The injection filter follows an approach from the author's earlier ZTNA project, rewritten for this one.
- Hashed access tokens and the Postgres-or-PGlite connection follow the author's earlier Tessera project, rewritten for this one.

# Architecture

The commerce API, login and MCP server exist. The Genie agent and its web app, marked _planned_, do not yet.

## Overview

```mermaid
flowchart LR
  assistants["Claude, Cursor, MCP Inspector"] -->|"HTTP + bearer token"| mcp
  ui["Genie web app (planned)"] --> agent["agent (planned)"]
  agent -->|"MCP, in process"| mcp["mcp-server"]
  ui -->|REST| commerce
  mcp --> commerce["commerce"]
  commerce --> database["database"]
  commerce --> core["core"]
  database --> pg[(Postgres)]
```

External assistants and Genie use the same MCP server, so there is one set of rules and one place to test them. Dependencies point one way. `core` depends on nothing but Zod.

| Package             | Responsibility                                                        |
| ------------------- | --------------------------------------------------------------------- |
| `core`              | Decides: is this dish safe, what is the ETA, may this order be placed |
| `database`          | Tables, migrations, seed                                              |
| `commerce`          | Loads data, applies `core` rules inside transactions                  |
| `mcp-server`        | Typed tools and per-user authentication                               |
| `agent` _(planned)_ | Conversation, when to ask or act, model providers                     |

## Placing an order

```mermaid
sequenceDiagram
  participant A as Assistant
  participant T as Twiggy
  A->>T: preview_order
  T-->>A: items, total, address, confirmation id (5 minutes)
  A->>A: user says yes
  A->>T: place_order(confirmation id)
  alt above ₹2,000 or over budget, first time
    T-->>A: nothing placed, new id for a second yes
  else allowed
    T-->>A: order placed, id used up
  end
```

The confirmation id lives in code because a model can be talked into skipping a step, and a prompt cannot prove what the user saw. The id is tied to the user, cart version, total and address, so any change after the preview makes it useless.

### Two requests at once

Each user has one cart row. Editing, previewing and placing all lock it first, so a second `place_order` waits, then finds the id already used. The id is marked used, the order is written and the cart is emptied in one transaction. A unique `confirmation_id` on `orders` is the backstop.

## Reading and writing

Search and menus run in memory on a copy of the catalogue that is refreshed every minute, because 3,000 dishes fit easily and no query is needed. Cart changes and orders read the dish and restaurant from Postgres, so a price or a closed restaurant is never out of date where it matters.

If nothing matches the words, search returns other dishes with `match: "alternatives"`. It never relaxes diet, allergens, price, time or spice.

## Safety rules

| Rule                                                                | Where                                 |
| ------------------------------------------------------------------- | ------------------------------------- |
| Allergens: dataset labels, plus evidence in the dish name           | `core/src/dietary/allergens.ts`       |
| Diets, ordered so a message can tighten a profile but not loosen it | `core/src/dietary/diet.ts`            |
| Confirmation and the second ask                                     | `core/src/ordering/confirmation.ts`   |
| Every cart write, preview and order runs the same check             | `commerce/src/ordering/rules.ts`      |
| Suspicious sentences removed from restaurant text                   | `core/src/security/untrusted-text.ts` |

The text filter is only one layer. If it misses an attack, the other rules still apply, and no tool can change the address or skip confirmation.

## Data model

```mermaid
erDiagram
  user ||--|| profile : has
  user ||--o{ access_token : owns
  user ||--o{ cart : owns
  user ||--o{ order : places
  restaurant ||--o{ dish : serves
  cart ||--o{ cart_item : contains
  cart ||--o{ order_confirmation : "previewed as"
  order ||--|{ order_item : "keeps prices in"
```

## Facts about the dataset that shaped the rules

- Eight restaurant descriptions contain prompt injections. Tests check that exactly those eight are flagged.
- `Fish Fry` has no allergen label, so fish is recognised from the name.
- Spice levels run from 0 to 5, although the dataset README says 1 to 5.
- Some sample requests have no match, such as chicken biryani in Delhi. The right answer is to say so and offer a safe alternative.

## Trade-offs

| Choice                                              | Reason                                  | Cost                                    |
| --------------------------------------------------- | --------------------------------------- | --------------------------------------- |
| Order status is calculated from the clock           | No background job to keep alive         | Stages follow a fixed demo timetable    |
| Total is dish prices only                           | "Under ₹300" is exact and easy to check | No delivery fee or tax                  |
| ETA is slowest dish + distance × 1.3 at 25 km/h     | Simple and explainable                  | Ignores traffic                         |
| `is_open` decides whether a restaurant takes orders | It is the dataset's stated rule         | `open_hours` is display only            |
| "Nuts" means peanuts and tree nuts                  | Safe reading of an ambiguous word       | Hides some dishes the user could eat    |
| One restaurant per cart                             | One kitchen, one ETA                    | Mixed orders need two carts             |
| Delivery within 30 km                               | A Bengaluru kitchen cannot serve Mumbai | A profile must have the right city      |
| Unknown allergens are matched to dish names only    | Better than ignoring them               | Users must be told the check is limited |

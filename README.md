# Twiggy Genie

Order food from any AI assistant, over MCP.

Say "order something spicy under ₹300 that arrives in 30 minutes, no peanuts, I'm vegetarian" in Claude, Cursor or Twiggy's own chat, and get the right dish. Allergy, diet and confirmation rules are enforced in code, so they do not depend on the model behaving well.

Built for India AI Open, Round 2 (AI Engineer, Build).

## Status

| Requirement                                                                              | State                                   |
| ---------------------------------------------------------------------------------------- | --------------------------------------- |
| Ordering rules: diet, allergens, ETA, totals, confirmation, order stages, untrusted text | Done, tested against the full dataset   |
| M1 Auth and profile                                                                      | Planned                                 |
| M2 Commerce API                                                                          | Planned (its rules are done)            |
| M3 MCP server                                                                            | Planned                                 |
| M4 Genie agent                                                                           | Planned                                 |
| M5 Guardrails in code                                                                    | Rules done, not yet connected to an API |
| M6 Evals                                                                                 | Planned                                 |

There is no live link yet.

## Setup

Requires Node.js 24 or newer.

```bash
npm ci
npm run check
```

`check` runs types, lint, tests, unused-code and duplicate-code checks. Each also runs alone: `npm run typecheck`, `lint`, `test`, `unused`, `duplicates`.

## Layout

| Path                   | Contents                                                            |
| ---------------------- | ------------------------------------------------------------------- |
| `packages/core`        | Ordering rules as pure functions: no database, network or framework |
| `data/twiggy_genie_v1` | Official dataset, unchanged                                         |

[ARCHITECTURE.md](ARCHITECTURE.md) has the design, data model and trade-offs.

## AI usage and reused code

- Claude Code was used for planning, research, code, tests and documentation, under the author's direction.
- The injection filter follows an approach from the author's earlier ZTNA project, rewritten for this one.

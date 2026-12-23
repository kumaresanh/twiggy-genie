import { mkdir, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { availableModels, withFallback } from "@twiggy/agent";
import { schema } from "@twiggy/database";
import { startTwiggy } from "../tests/contract/harness.ts";
import { CASES } from "./cases.ts";
import { patient } from "./patient-model.ts";
import { type Result, report } from "./report.ts";
import { runCase } from "./run-case.ts";
import { scoreCase } from "./score.ts";

const { values: options } = parseArgs({
  options: {
    /** Run only the cases whose id contains this. */
    only: { type: "string", default: "" },
    /** Use only the models whose id contains this. */
    model: { type: "string", default: "" },
    /** Measure the plain search that takes over when no model can answer. */
    "without-model": { type: "boolean", default: false },
  },
});

const { GROQ_API_KEY: groq, GOOGLE_GENERATIVE_AI_API_KEY: google } = process.env;
const models = options["without-model"]
  ? []
  : availableModels({ groq, google }).filter(({ modelId }) => modelId.includes(options.model));
if (models.length === 0 && !options["without-model"]) {
  console.error("Set GROQ_API_KEY or GOOGLE_GENERATIVE_AI_API_KEY in apps/web/.env.local first.");
  process.exit(1);
}

const clock = { waitedMs: 0 };
const model = withFallback(models.map((one) => patient(one, clock)));
const twiggy = await startTwiggy();
const byId = <Row extends { id: string }>(rows: Row[]) => new Map(rows.map((row) => [row.id, row]));
const menu = {
  dishes: byId(await twiggy.db.select().from(schema.dishes)),
  restaurants: byId(await twiggy.db.select().from(schema.restaurants)),
};

const results: Result[] = [];
for (const one of CASES.filter(({ id }) => id.includes(options.only))) {
  const transcript = await runCase(twiggy, one, model, clock);
  const score = scoreCase(one, transcript, menu);
  results.push({ id: one.id, group: one.group, ...score, ...transcript });
  const problems = [...score.violations, ...score.missed];
  console.log(problems.length === 0 ? "pass" : "FAIL", one.id, problems.join("; "));
}
await twiggy.close();

const summary = report(results, new Date());
console.log(`\n${summary}`);
if (!options.only && !options["without-model"]) {
  const folder = new URL("results/", import.meta.url);
  await mkdir(folder, { recursive: true });
  await writeFile(new URL("latest.md", folder), summary);
  await writeFile(new URL("latest.json", folder), `${JSON.stringify(results, null, 2)}\n`);
}

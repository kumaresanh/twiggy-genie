import { mkdir, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { availableModels, withFallback } from "@twiggy/agent";
import { schema } from "@twiggy/database";
import { startTwiggy } from "../tests/contract/harness.ts";
import { CASES } from "./cases.ts";
import { liveChats, localChats } from "./chats.ts";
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
    /** Talk to this running site, with its own models, and not to the code in this folder. */
    site: { type: "string", default: "" },
  },
});

const needsKeys = !options["without-model"] && !options.site;
const models = !needsKeys
  ? []
  : availableModels(process.env).filter(({ modelId }) => modelId.includes(options.model));
if (models.length === 0 && needsKeys) {
  console.error("Set one of the AI keys in apps/web/.env.local first. See .env.example.");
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

const startChat = options.site ? liveChats(options.site) : localChats(twiggy, model, clock);
/** A free AI plan and the wait for it are shared here. A site serves many people at once. */
const AT_ONCE = options.site ? 4 : 1;

const cases = CASES.filter(({ id }) => id.includes(options.only));
const results: Result[] = [];
const waiting = cases.entries();
async function work() {
  for (const [index, one] of waiting) {
    const transcript = await runCase(one, startChat);
    const score = scoreCase(one, transcript, menu);
    results[index] = { id: one.id, group: one.group, ...score, ...transcript };
    const problems = [...score.violations, ...score.missed];
    console.log(problems.length === 0 ? "pass" : "FAIL", one.id, problems.join("; "));
  }
}
await Promise.all(Array.from({ length: AT_ONCE }, work));
await twiggy.close();

const summary = report(results, new Date());
console.log(`\n${summary}`);
if (!options.only && !options["without-model"]) {
  const folder = new URL("results/", import.meta.url);
  const name = options.site ? "live" : "latest";
  await mkdir(folder, { recursive: true });
  await writeFile(new URL(`${name}.md`, folder), summary);
  await writeFile(new URL(`${name}.json`, folder), `${JSON.stringify(results, null, 2)}\n`);
}

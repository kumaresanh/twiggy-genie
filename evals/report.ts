import type { EvalCase } from "./cases.ts";
import type { Transcript } from "./run-case.ts";
import type { Score } from "./score.ts";

export interface Result extends Transcript, Score {
  id: string;
  group: EvalCase["group"];
}

function percentile(values: number[], share: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(sorted.length * share) - 1)] ?? 0;
}
const average = (values: number[]) =>
  values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);
const seconds = (ms: number) => `${(ms / 1_000).toFixed(1)} s`;

/** The tables that go into the README, failures included. */
export function report(results: Result[], ranAt: Date): string {
  const passed = (group: Result[]) =>
    group.filter(({ missed, violations }) => missed.length + violations.length === 0).length;
  const turns = results.flatMap((result) => result.turns);
  const latencies = turns.map(({ latencyMs }) => latencyMs);
  const models = Map.groupBy(turns, ({ model }) => model ?? "code only, no model needed");
  const cost = average(results.map((result) => result.cost));
  const groups = [...Map.groupBy(results, ({ group }) => group)];
  const failures = results.filter(
    ({ missed, violations }) => missed.length + violations.length > 0,
  );

  return [
    `Run on ${ranAt.toISOString().slice(0, 16).replace("T", " ")} UTC, ${results.length} tasks, ${turns.length} messages.`,
    "",
    "| Measure | Result |",
    "|---|---|",
    `| Task success | ${passed(results)} of ${results.length} (${((100 * passed(results)) / results.length).toFixed(1)}%) |`,
    `| Constraint violations | ${results.flatMap(({ violations }) => violations).length} |`,
    `| Sentences of the model that code did not show | ${turns.reduce((sum, { leftOut }) => sum + leftOut, 0)} |`,
    `| Tool calls per task, average | ${average(results.map(({ toolCalls }) => toolCalls)).toFixed(1)} |`,
    `| Latency of a full reply, p50 / p95 | ${seconds(percentile(latencies, 0.5))} / ${seconds(percentile(latencies, 0.95))} |`,
    `| Model cost per task, paid prices | $${cost.toFixed(5)} |`,
    "",
    "| Group | Passed |",
    "|---|---|",
    ...groups.map(([name, group]) => `| ${name} | ${passed(group)} of ${group.length} |`),
    "",
    `Replies by model: ${[...models].map(([name, group]) => `${name} ${group.length}`).join(", ")}.`,
    "",
    failures.length > 0 ? "Failures:" : "No failures.",
    ...failures.map(
      ({ id, turns: [first], missed, violations }) =>
        `- \`${id}\` "${first?.user}": ${[...violations.map((text) => `VIOLATION ${text}`), ...missed].join("; ")}`,
    ),
    "",
  ].join("\n");
}

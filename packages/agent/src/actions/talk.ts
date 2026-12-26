import { isSmallTalk, languageOf, wordsIn } from "@twiggy/core";
import type { OpenQuestion } from "../memory/state.ts";
import { ASKS_FOR_IDEA } from "../policy/advice.ts";
import type { Talk, Topic } from "../policy/topics.ts";
import * as replies from "../prompts/replies.ts";
import { ENDS_THERE, HUNGRY, TALK } from "../prompts/talk.ts";
import { preview } from "./checkout.ts";
import { type Work, write } from "./step.ts";

/** After these, nothing else in the message is done. */
const STOPS: ReadonlySet<Topic> = new Set(["crisis", "harmful", "private", "condition"]);

/** The part of the message that still needs an answer, or nothing. */
export const leftAfter = ({ topic, rest }: Talk) =>
  (topic && STOPS.has(topic)) || (wordsIn(rest).every(isSmallTalk) && !ASKS_FOR_IDEA.test(rest))
    ? ""
    : rest;

/**
 * Answers what is not about a dish. What Genie was waiting for comes again afterwards, so that the
 * next "yes" still has one clear meaning.
 */
export async function talk(
  work: Work,
  topic: Topic,
  { open, isDone }: { open: OpenQuestion | null; isDone: boolean },
): Promise<void> {
  const { text, state, writer } = work;
  const language = languageOf(text);
  if (topic !== work.talkedAbout) write(writer, TALK[topic][language]);
  if (!isDone || topic === "crisis") return;
  if (open?.about === "allergy") {
    state.open = open;
    return write(writer, replies.WHICH_ALLERGY);
  }
  if (open?.about === "preview") {
    const { items } = await work.twiggy.call("view_cart", {});
    if (items.length > 0) return preview(work);
  }
  if (!ENDS_THERE.has(topic)) write(writer, HUNGRY[language]);
}

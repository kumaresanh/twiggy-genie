import { generateId, type UIMessageStreamWriter } from "ai";
import type { ConversationState } from "../memory/state.ts";
import type { GenieMessage } from "../messages.ts";
import type { Topic } from "../policy/topics.ts";
import { BROKEN } from "../prompts/replies.ts";
import {
  type InputOf,
  type OutputOf,
  Refusal,
  type ToolName,
  type Twiggy,
} from "../tools/connection.ts";

/** What one message works with. */
export interface Work {
  text: string;
  state: ConversationState;
  twiggy: Twiggy;
  writer: UIMessageStreamWriter<GenieMessage>;
  /** This part of the message has its answer. A search that finds nothing can then stay silent. */
  talkedAbout?: Topic;
  /** The words of the user that no menu has. A model may search on without them. */
  missing?: string | null;
  /** It asks for food, although no dish fits every word. */
  wantsFood?: boolean;
}

/**
 * A tool call made by code. It appears in the trace exactly like one made by the model. With
 * `isUseful` it appears only when its result is worth showing.
 */
export async function step<Name extends ToolName>(
  { twiggy, writer }: Work,
  toolName: Name,
  input: InputOf<Name>,
  isUseful?: (output: OutputOf<Name>) => boolean,
): Promise<OutputOf<Name>> {
  const toolCallId = generateId();
  const start = () => writer.write({ type: "tool-input-available", toolCallId, toolName, input });
  if (!isUseful) start();
  try {
    const output = await twiggy.call(toolName, input);
    if (isUseful && !isUseful(output)) return output;
    if (isUseful) start();
    writer.write({ type: "tool-output-available", toolCallId, output });
    return output;
  } catch (error) {
    if (isUseful) start();
    const errorText = error instanceof Refusal ? error.message : BROKEN;
    writer.write({ type: "tool-output-error", toolCallId, errorText });
    throw error;
  }
}

/** A sentence written by code. */
export function write(writer: Work["writer"], delta: string): void {
  const id = generateId();
  writer.write({ type: "text-start", id });
  writer.write({ type: "text-delta", id, delta });
  writer.write({ type: "text-end", id });
}

/** Says why Twiggy refused. Any other error is ours and goes on. */
export function writeRefusal(writer: Work["writer"], error: unknown): void {
  if (!(error instanceof Refusal)) throw error;
  write(writer, error.message);
}

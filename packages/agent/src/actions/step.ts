import { generateId, type UIMessageStreamWriter } from "ai";
import type { ConversationState } from "../memory/state.ts";
import type { GenieMessage } from "../messages.ts";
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
}

/** A tool call made by code. It appears in the trace exactly like one made by the model. */
export async function step<Name extends ToolName>(
  { twiggy, writer }: Work,
  toolName: Name,
  input: InputOf<Name>,
): Promise<OutputOf<Name>> {
  const toolCallId = generateId();
  writer.write({ type: "tool-input-available", toolCallId, toolName, input });
  try {
    const output = await twiggy.call(toolName, input);
    writer.write({ type: "tool-output-available", toolCallId, output });
    return output;
  } catch (error) {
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

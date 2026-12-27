import type { GenieMessage } from "@twiggy/agent/messages";

/** One line for the server log. It counts what happened and holds no word of the chat. */
export function replyLine({ metadata, parts }: GenieMessage): string {
  const refused = parts.filter((part) => "state" in part && part.state === "output-error").length;
  return JSON.stringify({ event: "genie_reply", ...metadata, refused });
}

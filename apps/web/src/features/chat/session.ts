import { Chat } from "@ai-sdk/react";
import type { GenieMessage } from "@twiggy/agent/messages";
import { DefaultChatTransport } from "ai";
import { checked, failure, RequestError, request } from "../../components/ui/request.ts";
import { textOf } from "./trace.ts";

type History = { id: string | null; messages: GenieMessage[] };

export function lastReply(messages: GenieMessage[]) {
  return messages.findLast(({ role }) => role === "assistant")?.id ?? null;
}

const transport = new DefaultChatTransport<GenieMessage>({
  api: "/api/chat",
  fetch: async (url, options) => checked(await fetch(url, options)),
  prepareSendMessagesRequest: ({ id, messages }) => ({
    body: { id, text: textOf(messages.at(-1)), after: lastReply(messages) },
  }),
});

export function openChat(history?: History) {
  return new Chat<GenieMessage>({
    id: history?.id ?? crypto.randomUUID(),
    messages: history?.messages ?? [],
    transport,
  });
}

export async function latestChat() {
  return openChat(await request<History>("chat"));
}

export async function sendTurn(chat: Chat<GenieMessage>, text: string) {
  const previous = chat.messages;
  try {
    await chat.sendMessage({ text: text.trim() });
    // The SDK reports a failed request on the chat even when sendMessage resolves.
    if (chat.error) throw chat.error;
    return null;
  } catch (error) {
    chat.messages = previous;
    const problem = failure(error);
    if (error instanceof RequestError && error.code === "CHAT_MOVED") {
      try {
        return { draft: text, problem, chat: await latestChat() };
      } catch (reloadError) {
        return { draft: text, problem: `${problem} ${failure(reloadError)}`, chat };
      }
    }
    return { draft: text, problem, chat };
  }
}

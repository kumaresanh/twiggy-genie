import type { LanguageModelV4 } from "@ai-sdk/provider";
import { createGenie, type GenieReply, NEW_CONVERSATION } from "@twiggy/agent";
import type { GenieMessage } from "@twiggy/agent/messages";
import type { Weather } from "@twiggy/core";
import { newUser, type Twiggy } from "../contract/harness.ts";

type ToolPart = Extract<GenieMessage["parts"][number], { type: `tool-${string}` }>;

/** One chat between a new user and Genie, through the real MCP server and database. Also used by evals. */
export async function startChat(
  twiggy: Twiggy,
  model: LanguageModelV4,
  profile: Record<string, unknown> = {},
  {
    codeFirst = true,
    replyWithinMs,
    weather = null,
  }: { codeFirst?: boolean; replyWithinMs?: number; weather?: Weather | null } = {},
) {
  const { commerce, endpoint, clock } = twiggy;
  const { token } = await newUser(commerce, profile);
  const owner = await commerce.resolveAccessToken(token);
  if (!owner) throw new Error("The test user has no token.");
  const { userId } = owner;
  const genie = createGenie(model, {
    codeFirst,
    now: () => new Date(Date.now() + clock.offsetMs),
    ...(replyWithinMs !== undefined && { replyWithinMs }),
  });
  const history: GenieMessage[] = [];
  let state = NEW_CONVERSATION;

  return {
    userId,
    get state() {
      return state;
    },
    async say(text: string) {
      const { city, diet, allergens, budget } = await commerce.getProfile(userId);
      const customer = { city, diet, allergens, budget };
      let reply: GenieReply | undefined;
      const stream = genie({
        text,
        history,
        state,
        customer,
        weather,
        fetch: endpoint.fetchAs(userId),
        onReply: (finished) => {
          reply = finished;
        },
      });
      for await (const _ of stream) {
        // Reading to the end is what a browser does.
      }
      if (!reply) throw new Error("The stream ended without a reply.");
      state = reply.state;
      history.push(
        { id: crypto.randomUUID(), role: "user", parts: [{ type: "text", text }] },
        reply.message,
      );
      const tools = reply.message.parts.filter((part): part is ToolPart =>
        part.type.startsWith("tool-"),
      );
      return {
        ...reply,
        tools,
        names: tools.map((part) => part.type.slice("tool-".length)),
        text: reply.message.parts.map((part) => (part.type === "text" ? part.text : "")).join(" "),
      };
    },
  };
}

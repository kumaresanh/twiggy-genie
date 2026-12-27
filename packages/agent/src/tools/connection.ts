import { createMCPClient } from "@ai-sdk/mcp";
import type { GenieTools } from "../messages.ts";

export type ToolName = keyof GenieTools & string;
export type InputOf<Name extends ToolName> = GenieTools[Name]["input"];
export type OutputOf<Name extends ToolName> = GenieTools[Name]["output"];

/** Twiggy refused. The message is safe to show, and the model reads it to choose another way. */
export class Refusal extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "Refusal";
    this.code = code;
  }
}

export interface Twiggy {
  call<Name extends ToolName>(name: Name, input: InputOf<Name>): Promise<OutputOf<Name>>;
  /** What the server says a tool does. */
  describe(name: ToolName): Promise<string>;
  /** How many tools were called, for the evaluation report. */
  readonly calls: number;
  close(): Promise<void>;
}

/** Descriptions are part of the code, so one read per process is enough. */
let descriptions: Promise<Map<string, string>> | null = null;

function readRefusal(content: unknown): Refusal {
  const [first] = Array.isArray(content) ? content : [];
  try {
    const { code, message } = JSON.parse(first.text);
    if (typeof code === "string" && typeof message === "string") return new Refusal(code, message);
  } catch {
    // Not our error format, so say nothing about it to the user.
  }
  return new Refusal("INTERNAL", "That step did not work. Try a different way.");
}

/**
 * Genie is an ordinary MCP client: same tools, schemas and errors as Claude or Cursor.
 * `fetch` decides which user it acts for.
 */
export async function connectTwiggy(fetch: typeof globalThis.fetch): Promise<Twiggy> {
  const client = await createMCPClient({
    transport: { type: "http", url: "https://twiggy.internal/mcp", fetch },
  });
  let calls = 0;
  return {
    async call<Name extends ToolName>(name: Name, input: InputOf<Name>) {
      calls += 1;
      const result = await client.callTool({ name, arguments: { ...input } });
      if (result.isError) throw readRefusal(result.content);
      // The server checks every result against the schema that this type comes from.
      return result.structuredContent as OutputOf<Name>;
    },
    async describe(name) {
      descriptions ??= client
        .listTools()
        .then(({ tools }) => new Map(tools.map((tool) => [tool.name, tool.description ?? ""])));
      const found = await descriptions.catch((error) => {
        descriptions = null;
        throw error;
      });
      return found.get(name) ?? "";
    },
    get calls() {
      return calls;
    },
    close: () => client.close(),
  };
}

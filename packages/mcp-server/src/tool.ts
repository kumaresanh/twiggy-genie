import type { McpServer } from "@modelcontextprotocol/server";
import type { Commerce } from "@twiggy/commerce";
import { DomainError } from "@twiggy/core";
import type { z } from "zod";

/** Reading, changing the cart, or doing something with real consequences. */
type Effect = "read" | "write" | "commit";

interface ToolDefinition<Input extends z.ZodObject, Output extends z.ZodObject> {
  name: string;
  title: string;
  description: string;
  effect: Effect;
  input: Input;
  output: Output;
  run: (commerce: Commerce, userId: string, input: z.output<Input>) => Promise<z.input<Output>>;
}

export type RegisterTool = (server: McpServer, commerce: Commerce, userId: string) => void;

function errorResult(error: unknown) {
  const known = error instanceof DomainError;
  if (!known) console.error("MCP tool failed:", error);
  const body = known
    ? { code: error.code, message: error.message }
    : { code: "INTERNAL", message: "Something went wrong. Check the cart or orders, then retry." };
  return {
    isError: true as const,
    content: [{ type: "text" as const, text: JSON.stringify(body) }],
  };
}

/** Gives every tool the same schemas, hints, user binding and error format. */
export function defineTool<Input extends z.ZodObject, Output extends z.ZodObject>(
  tool: ToolDefinition<Input, Output>,
): RegisterTool {
  return (server, commerce, userId) => {
    server.registerTool(
      tool.name,
      {
        title: tool.title,
        description: tool.description,
        inputSchema: tool.input as z.ZodObject,
        outputSchema: tool.output as z.ZodObject,
        annotations: {
          readOnlyHint: tool.effect === "read",
          destructiveHint: tool.effect === "commit",
          openWorldHint: false,
        },
      },
      async (input: unknown) => {
        try {
          const result = await tool.run(commerce, userId, input as z.output<Input>);
          return {
            content: [{ type: "text" as const, text: JSON.stringify(result) }],
            structuredContent: result as Record<string, unknown>,
          };
        } catch (error) {
          return errorResult(error);
        }
      },
    );
  };
}

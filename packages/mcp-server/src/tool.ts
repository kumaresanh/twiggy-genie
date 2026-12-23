import type { McpServer } from "@modelcontextprotocol/server";
import type { Commerce } from "@twiggy/commerce";
import { DomainError, rejectNul } from "@twiggy/core";
import { z } from "zod";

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

/** Harmless extras that assistants like to add. The token already says which user and cart. */
const HARMLESS = new Set(["user_id", "cart_id", "session_id", "city", "confirm"]);

function errorResult(error: unknown) {
  const known = error instanceof DomainError;
  if (!known) console.error("MCP tool failed:", error);
  const body = known
    ? { code: error.code, message: error.message, order_id: error.orderId }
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
  const fields = Object.keys(tool.input.shape);
  const usage = fields.length
    ? `This tool takes ${fields.join(", ")}.`
    : "This tool takes no arguments.";
  return (server, commerce, userId) => {
    server.registerTool(
      tool.name,
      {
        title: tool.title,
        description: tool.description,
        // Keep Zod's JSON schema for tools/list. The SDK turns validation issues into
        // plain text, so pass the original arguments to our JSON error handler below.
        inputSchema: {
          "~standard": {
            ...tool.input["~standard"],
            validate: (value: unknown) => ({ value }),
          },
        },
        outputSchema: tool.output as z.ZodObject,
        annotations: {
          readOnlyHint: tool.effect === "read",
          destructiveHint: tool.effect === "commit",
          openWorldHint: false,
        },
      },
      async (args: unknown) => {
        try {
          rejectNul(args);
          const extra = Object.keys(args ?? {}).filter(
            (key) => !fields.includes(key) && !(tool.effect === "write" && HARMLESS.has(key)),
          );
          if (tool.effect === "write" && extra.length) {
            throw new DomainError("INVALID_INPUT", `Unknown: ${extra.join(", ")}. ${usage}`);
          }
          const parsed = tool.input.safeParse(args, {
            error: (issue) => (issue.input === undefined ? "This field is required." : undefined),
          });
          if (!parsed.success) {
            throw new DomainError("INVALID_INPUT", z.prettifyError(parsed.error));
          }
          const result = await tool.run(commerce, userId, parsed.data);
          if (tool.effect === "read" && extra.length && Array.isArray(result.notes)) {
            result.notes.push(`Ignored: ${extra.join(", ")}. ${usage}`);
          }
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

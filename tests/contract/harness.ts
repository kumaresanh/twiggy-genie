import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { type Commerce, createCommerce } from "@twiggy/commerce";
import { profileInput } from "@twiggy/core";
import { connectDatabase } from "@twiggy/database";
import { seedCatalog } from "@twiggy/database/seed";
import { DATASET_FOLDER, MIGRATIONS_FOLDER } from "@twiggy/database/setup";
import { createMcpEndpoint } from "@twiggy/mcp-server";

/** Set TEST_DATABASE_URL to run the same tests on a real Postgres server. */
export async function startTwiggy() {
  const connection = await connectDatabase(process.env.TEST_DATABASE_URL ?? "pglite:memory");
  await connection.migrate(MIGRATIONS_FOLDER);
  await seedCatalog(connection.db, DATASET_FOLDER);
  const clock = { offsetMs: 0 };
  const commerce = createCommerce(connection.db, () => new Date(Date.now() + clock.offsetMs));
  return { ...connection, commerce, endpoint: createMcpEndpoint(commerce), clock };
}

export type Twiggy = Awaited<ReturnType<typeof startTwiggy>>;

export function newUser(commerce: Commerce, profile: Record<string, unknown> = {}) {
  const defaults = { diet: "nonveg", allergens: [], city: "Bengaluru" };
  return commerce.createEvalUser(profileInput.parse({ ...defaults, ...profile }));
}

export function connect({ endpoint }: Pick<Twiggy, "endpoint">, token: string) {
  const headers = { Authorization: `Bearer ${token}` };
  return connectWith((url, init) => endpoint.handle(new Request(url, init)), { headers });
}

/** Goes through the real MCP client and wire format, without opening a port. */
export async function connectWith(
  fetch: (url: string | URL, init?: RequestInit) => Promise<Response>,
  requestInit: RequestInit = {},
) {
  const client = new Client({ name: "contract-tests", version: "1.0.0" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL("http://twiggy.test/mcp"), { fetch, requestInit }),
  );
  // Once a client knows the output schemas, it refuses results that do not match them.
  await client.listTools();
  return {
    client,
    async call(name: string, args: Record<string, unknown> = {}) {
      const result = await client.callTool({ name, arguments: args });
      const [first] = result.content as { text: string }[];
      // Assertions read many different tool results, so the shape is left open here.
      // biome-ignore lint/suspicious/noExplicitAny: see above
      const body: any = result.structuredContent ?? JSON.parse(first?.text ?? "null");
      return { failed: result.isError === true, body };
    },
  };
}

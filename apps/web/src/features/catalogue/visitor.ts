import { customer, viewer } from "@/server/viewer";

/** Guests can browse. Signed-in customers who need a profile should come back here. */
export async function catalogueVisitor(path: string) {
  const visitor = await viewer();
  return visitor.userId ? customer(path) : visitor;
}

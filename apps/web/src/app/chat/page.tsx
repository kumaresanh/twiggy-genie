import { Genie } from "@/features/chat/genie";
import { customer, field, type Query } from "@/server/viewer";
export const metadata = { title: "Genie" };
export default async function Page({ searchParams }: { searchParams: Query }) {
  const draft = field((await searchParams).ask).slice(0, 500);
  await customer(draft ? `/chat?ask=${encodeURIComponent(draft)}` : "/chat");
  return <Genie draft={draft} />;
}

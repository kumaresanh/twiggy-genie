import { Genie } from "@/features/chat/genie";
import { customer } from "@/server/viewer";

export const metadata = { title: "Genie" };

export default async function Page() {
  await customer("/chat");
  return <Genie />;
}

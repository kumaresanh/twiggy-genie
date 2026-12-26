import { Genie } from "@/features/chat/genie";
import { customer } from "@/server/viewer";
import { momentOf } from "@/server/weather";

export const metadata = { title: "Genie" };

export default async function Page() {
  const { city } = (await customer("/chat")).profile;
  return <Genie city={city} moment={await momentOf(city)} />;
}

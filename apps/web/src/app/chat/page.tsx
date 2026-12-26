import { momentAt } from "@twiggy/core";
import { Genie } from "@/features/chat/genie";
import { customer } from "@/server/viewer";
import { weatherIn } from "@/server/weather";

export const metadata = { title: "Genie" };

export default async function Page() {
  const { city } = (await customer("/chat")).profile;
  return <Genie city={city} moment={momentAt(new Date(), await weatherIn(city))} />;
}

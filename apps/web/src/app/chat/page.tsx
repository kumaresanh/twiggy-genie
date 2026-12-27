import { ideaFor } from "@/features/catalogue/groups";
import { Genie } from "@/features/chat/genie";
import { customer } from "@/server/viewer";
import { momentOf } from "@/server/weather";

export const metadata = { title: "Genie" };

export default async function Page() {
  const { city, reader, commerce } = await customer("/chat");
  const [places, moment] = await Promise.all([commerce.listRestaurants(reader), momentOf(city)]);
  return <Genie city={city} moment={moment} idea={ideaFor(moment, places)} />;
}

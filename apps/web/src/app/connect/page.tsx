import { Connect } from "@/features/connect/connect";
import { customer } from "@/server/viewer";
export const metadata = { title: "Connect your assistant" };
export default async function Page() {
  const { commerce, userId } = await customer("/connect");
  return <Connect initial={await commerce.listAccessTokens(userId)} />;
}

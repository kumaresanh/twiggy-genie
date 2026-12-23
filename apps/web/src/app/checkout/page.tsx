import { describe } from "@/components/ui/food";
import { Checkout } from "@/features/checkout/checkout";
import { customer } from "@/server/viewer";
export const metadata = { title: "Check your order" };
export default async function Page() {
  const { profile } = await customer("/checkout");
  return <Checkout limits={describe(profile)} />;
}

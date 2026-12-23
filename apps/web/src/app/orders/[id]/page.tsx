import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { Tracking } from "@/features/orders/tracking";
import { customer, missing } from "@/server/viewer";
export const metadata = { title: "Track order" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { commerce, userId } = await customer(`/orders/${id}`);
  const order = await commerce.trackOrder(userId, id).catch(missing);
  return (
    <div className="wrap narrow">
      <Link className="back" href="/orders">
        <ArrowLeft />
        All orders
      </Link>
      <Tracking initial={order} />
    </div>
  );
}

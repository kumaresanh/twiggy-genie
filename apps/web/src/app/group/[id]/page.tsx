import { describe } from "@/components/ui/food";
import { Group } from "@/features/group/group";
import { customer, missing } from "@/server/viewer";

export const metadata = { title: "Order together" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { commerce, userId, profile } = await customer(`/group/${id}`);
  const group = await commerce.viewGroup(userId, id).catch(missing);
  return <Group id={id} initial={group} limits={describe(profile)} />;
}

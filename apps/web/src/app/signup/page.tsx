import { AuthForm } from "@/features/account/auth";
import { destination, type Query } from "@/server/viewer";
export const metadata = { title: "Create account" };
export default async function Page({ searchParams }: { searchParams: Query }) {
  return <AuthForm signup={true} next={await destination(searchParams)} />;
}

import { AuthForm } from "@/features/account/auth";
import { destination, type Query } from "@/server/viewer";
export const metadata = { title: "Log in" };
export default async function Page({ searchParams }: { searchParams: Query }) {
  return <AuthForm signup={false} next={await destination(searchParams)} />;
}

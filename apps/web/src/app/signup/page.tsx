import { AuthForm } from "@/features/account/auth";
import { destination, type Query } from "@/server/viewer";
import { DemoButton } from "../login/demo-button";
export const metadata = { title: "Create account" };
export default async function Page({ searchParams }: { searchParams: Query }) {
  const next = await destination(searchParams);
  return (
    <>
      <DemoButton next={next} />
      <AuthForm signup={true} next={next} />
    </>
  );
}

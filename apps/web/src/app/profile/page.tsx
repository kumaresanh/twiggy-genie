import { redirect } from "next/navigation";
import { Profile } from "@/features/account/profile";
import { destination, type Query, viewer } from "@/server/viewer";
export const metadata = { title: "Your profile" };
export default async function Page({ searchParams }: { searchParams: Query }) {
  const { userId, profile, city } = await viewer();
  if (!userId) redirect("/login?next=/profile");
  const next = await destination(searchParams);
  return (
    <Profile
      next={next}
      city={city}
      profile={
        profile && {
          address: profile.address,
          city,
          diet: profile.diet,
          allergens: profile.allergens,
          budget: profile.budget,
          location: profile.location,
        }
      }
    />
  );
}

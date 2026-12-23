import { ArrowLeft, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { describe } from "@/components/ui/food";
import { eta, Notes, Plates, Rating } from "@/features/catalogue/cards";
import { Menu } from "@/features/catalogue/menu";
import { catalogue, missing } from "@/server/viewer";

export const metadata = { title: "Menu" };
export default async function Restaurant({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { reader, profile, commerce } = await catalogue();
  const menu = await commerce.getMenu(reader, id).catch(missing);
  const r = menu.restaurant;
  const place = (await commerce.listRestaurants(reader)).find((p) => p.restaurant_id === id);
  const limits = describe(profile);
  return (
    <>
      <div className="wrap">
        <Link href="/" className="back">
          <ArrowLeft />
          All restaurants
        </Link>
        <section className="place">
          {place && <Plates place={place} />}
          <div className="space-y-2">
            <h1>{r.name}</h1>
            <p className="flex flex-wrap gap-x-[18px]">
              <Rating value={r.rating} />
              {r.cuisine}
              <span>{place ? eta(place) : r.city}</span>
            </p>
            {place && (
              <p className="fit">
                <ShieldCheck />
                {place.fit} of {place.total} dishes fit you ({limits})
              </p>
            )}
          </div>
        </section>
        {place?.descriptionFiltered && (
          <p className="notice">
            Twiggy removed suspicious instructions from this restaurant’s description.
          </p>
        )}
        <Notes notes={menu.notes} />
      </div>
      <Menu menu={menu} limits={limits} />
    </>
  );
}

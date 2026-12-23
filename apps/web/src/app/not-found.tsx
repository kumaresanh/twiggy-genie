import Link from "next/link";
import { DishArt } from "@/components/ui/dish-art";
export default function NotFound() {
  return (
    <div className="empty wrap">
      <DishArt name="Vada Pav" />
      <h1>We can’t find that page</h1>
      <Link className="btn mt-3" href="/">
        See restaurants
      </Link>
    </div>
  );
}

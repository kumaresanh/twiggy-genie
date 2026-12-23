"use client";
import { DishArt } from "@/components/ui/dish-art";
export default function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <div className="wrap empty">
      <DishArt name="Bhel Puri" />
      <h1>Something went wrong</h1>
      <button className="btn mt-3" type="button" onClick={retry}>
        Try again
      </button>
    </div>
  );
}

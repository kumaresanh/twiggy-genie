"use server";
import { parseCity } from "@twiggy/core";
import { cookies } from "next/headers";

export async function chooseCity(input: string) {
  const city = parseCity(input);
  if (!city) throw Error("Unknown city");
  const jar = await cookies();
  jar.set("city", city, { path: "/", sameSite: "lax", maxAge: 31536000 });
}

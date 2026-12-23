import { parseCity } from "@twiggy/core";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { isDomainError } from "./domain-error";
import { services } from "./services";

export const viewer = cache(async () => {
  // Read first: this tells Next.js that every page belongs to one visitor, so a build prepares none
  // of them and needs no database.
  const visitor = await headers();
  const { auth, commerce } = await services();
  const session = await auth.api.getSession({ headers: visitor });
  const userId = session?.user.id;
  const profile = userId
    ? await commerce.getProfile(userId).catch((error) => {
        if (isDomainError(error) && error.code === "PROFILE_REQUIRED") return null;
        throw error;
      })
    : null;
  const city =
    profile?.city ?? parseCity((await cookies()).get("city")?.value ?? "") ?? "Bengaluru";
  return { commerce, userId, profile, city, reader: userId ?? { guest: city } };
});

export async function customer(path: string) {
  const v = await viewer();
  const next = `?next=${encodeURIComponent(path)}`;
  if (!v.userId) redirect(`/login${next}`);
  if (!v.profile) redirect(`/profile${next}`);
  return { ...v, userId: v.userId, profile: v.profile };
}

export async function catalogue() {
  const v = await viewer();
  if (v.userId && !v.profile) redirect("/profile");
  return v;
}

export function missing(error: unknown): never {
  if (isDomainError(error) && error.code.endsWith("_NOT_FOUND")) notFound();
  throw error;
}

export type Query = Promise<Record<string, string | string[] | undefined>>;
export async function destination(query: Query) {
  const path = field((await query).next);
  return /^\/(?:[\w/-]+)?(?:\?[^\s]*)?$/.test(path) && !path.startsWith("//") ? path : "/";
}
export function field(value: string | string[] | undefined) {
  return typeof value === "string" ? value : "";
}

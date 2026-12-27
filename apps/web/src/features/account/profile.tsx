"use client";
import { ALLERGENS, CITIES, type City, type ProfileInput } from "@twiggy/core";
import { ChevronRight, Link2, ReceiptText, User } from "lucide-react";
import Link from "next/link";
import { diets } from "@/components/ui/food";
import { request, useAction } from "@/components/ui/request";

export function Profile({
  profile,
  city,
  next,
}: {
  profile: ProfileInput | null;
  city: City;
  next: string;
}) {
  const { run, busy, error } = useAction();
  const extra = profile?.allergens.filter((a) => !ALLERGENS.some((value) => value === a)) ?? [];
  return (
    <div className="wrap narrow">
      <h1>Your profile</h1>
      <form
        method="post"
        className="panel form"
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          const other = String(data.get("other"))
            .split(",")
            .map((a) => a.trim())
            .filter(Boolean);
          void run(async () => {
            await request("profile", "PUT", {
              city: data.get("city"),
              address: data.get("address"),
              diet: data.get("diet"),
              budget: Number(data.get("budget")) || null,
              allergens: [...data.getAll("avoid"), ...other],
              location:
                profile?.city === data.get("city") && profile.address === data.get("address")
                  ? profile.location
                  : null,
            });
            location.replace(next);
          });
        }}
      >
        <h2>Food that fits you</h2>
        <p className="text-muted">Twiggy uses this for menus, Genie and assistants you connect.</p>
        <label>
          City
          <select name="city" defaultValue={city}>
            {CITIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          Delivery address
          <input
            name="address"
            autoComplete="street-address"
            minLength={5}
            maxLength={200}
            required
            defaultValue={profile?.address ?? ""}
          />
        </label>
        <fieldset>
          <legend>I eat</legend>
          <div className="chips">
            {Object.entries(diets).map(([key, label]) => (
              <label key={key}>
                <input
                  type="radio"
                  name="diet"
                  value={key}
                  required
                  defaultChecked={profile?.diet === key}
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend>I must avoid</legend>
          <div className="chips">
            {ALLERGENS.map((a) => (
              <label key={a}>
                <input
                  type="checkbox"
                  name="avoid"
                  value={a}
                  defaultChecked={profile?.allergens.includes(a)}
                />
                <span className="first-letter:uppercase">{a === "tree_nut" ? "Tree nuts" : a}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <label>
          Other allergies, separated by commas
          <input name="other" defaultValue={extra.join(", ")} />
        </label>
        <p className="fine">
          Fish and unlabelled allergies can only be checked against dish names. Confirm serious
          allergies with the restaurant.
        </p>
        <label>
          Usual budget for one order (₹, optional)
          <input
            type="number"
            name="budget"
            min="1"
            max="100000"
            defaultValue={profile?.budget ?? ""}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <button type="submit" disabled={busy} className="btn">
          Save changes
        </button>
      </form>
      <section className="panel links">
        <Link href="/orders">
          <ReceiptText />
          Your orders
          <ChevronRight />
        </Link>
        <Link href="/connect">
          <Link2 />
          Connect your assistant
          <ChevronRight />
        </Link>
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            run(async () => {
              await request("auth/sign-out", "POST", {});
              location.replace("/");
            })
          }
        >
          <User />
          Log out
        </button>
      </section>
    </div>
  );
}

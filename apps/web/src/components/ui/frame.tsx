"use client";
import { CITIES, type City } from "@twiggy/core";
import {
  Check,
  ChevronDown,
  House,
  MapPin,
  MessageCircle,
  ReceiptText,
  Search,
  User,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Bag } from "@/features/cart/panel";
import { chooseCity } from "@/server/city";
import { Modal } from "./dialog";
import { useAction } from "./request";

function Address({ city, address }: { city: City; address: string | null }) {
  const [open, setOpen] = useState(false);
  const { busy, run, error } = useAction();
  const content = (
    <>
      <MapPin />
      <span className="min-w-0">
        <small className="block text-[13px] text-muted">Deliver to</small>
        <b className="block truncate">
          {address && !address.includes(city) ? `${address}, ${city}` : (address ?? city)}
        </b>
      </span>
      <ChevronDown />
    </>
  );
  if (address)
    return (
      <Link href="/profile" className="address">
        {content}
      </Link>
    );
  return (
    <>
      <button
        type="button"
        className="address"
        onClick={(event) => {
          event.currentTarget.focus();
          setOpen(true);
        }}
      >
        {content}
      </button>
      {open && (
        <Modal title="Delivery city" close={() => setOpen(false)}>
          <div className="p-[22px]">
            <h2>Where should we deliver?</h2>
            <p className="my-3 text-muted">
              Restaurants and delivery times change with your address.
            </p>
            {error && <p role="alert">{error}</p>}
            {CITIES.map((place) => (
              <button
                key={place}
                type="button"
                className="flex w-full items-center gap-3 rounded-lg p-3 hover:bg-lilac aria-pressed:bg-lilac"
                aria-pressed={city === place}
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await chooseCity(place);
                    location.assign("/");
                  })
                }
              >
                <MapPin />
                {place}
                {city === place && <Check />}
              </button>
            ))}
          </div>
        </Modal>
      )}
    </>
  );
}

const nav = [
  ["/", "Home", House],
  ["/chat", "Genie", MessageCircle],
  ["/orders", "Orders", ReceiptText],
  ["/profile", "You", User],
] as const;

function Navigation({ mobile = false }: { mobile?: boolean }) {
  const path = usePathname();
  return (
    <nav aria-label={mobile ? "Phone" : "Main"} className={mobile ? "tabs" : "desktop"}>
      {nav.map(([href, label, Icon]) => (
        <Link
          key={href}
          aria-label={label}
          href={href}
          aria-current={path === href || path.startsWith(`${href}/`) ? "page" : undefined}
        >
          <Icon />
          <span>{label}</span>
        </Link>
      ))}
    </nav>
  );
}

export function Header(props: { city: City; address: string | null }) {
  const query = useSearchParams().get("q") ?? "";
  return (
    <header className="top">
      <div className="wrap">
        <Link href="/" aria-label="Twiggy home" className="logo">
          <svg aria-hidden="true" viewBox="0 0 32 32">
            <path d="M16 30V13" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
            <path d="M16 17C6 17 3 10 3 3c8 0 13 4 13 14Z" fill="var(--color-leaf)" />
            <path d="M16 21c0-9 5-13 13-13 0 7-4 13-13 13Z" fill="currentColor" />
          </svg>
          <span>Twiggy</span>
        </Link>
        <Address {...props} />
        <form action="/search" className="search" aria-label="Search">
          <Search />
          <input
            key={query}
            defaultValue={query}
            name="q"
            type="search"
            aria-label="Search dishes or restaurants"
            placeholder="Search dishes or restaurants"
            maxLength={200}
          />
        </form>
        <Navigation />
        <Link href="/profile" aria-label="Your profile" className="account">
          <User />
        </Link>
        <Bag />
      </div>
    </header>
  );
}

export function Phone() {
  const path = usePathname();
  return (
    <>
      <Navigation mobile />
      {path !== "/chat" && <Bag key={path} mobile />}
    </>
  );
}

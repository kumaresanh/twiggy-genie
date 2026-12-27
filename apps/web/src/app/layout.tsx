import "@fontsource-variable/baloo-2";
import "@fontsource/mukta/400.css";
import "@fontsource/mukta/500.css";
import "@fontsource/mukta/600.css";
import "@fontsource/mukta/700.css";
import "./globals.css";
import Link from "next/link";
import type { ReactNode } from "react";
import { QuestionProvider } from "@/components/ui/dialog";
import { Header, Phone } from "@/components/ui/frame";
import { CartProvider } from "@/features/cart/cart";
import { viewer } from "@/server/viewer";

export const metadata = { title: { default: "Order food | Twiggy", template: "%s | Twiggy" } };
export default async function Layout({ children }: { children: ReactNode }) {
  const { city, profile, commerce, userId } = await viewer();
  const cart = userId && profile ? await commerce.viewCart(userId) : null;
  return (
    <html lang="en">
      <body>
        <QuestionProvider>
          <CartProvider initial={cart}>
            <a href="#main" className="sr-only focus:not-sr-only">
              Skip to food
            </a>
            <Header city={city} address={profile?.address ?? null} />
            <main id="main" tabIndex={-1}>
              {children}
            </main>
            <footer className="bg-mist text-sm text-muted">
              <div className="wrap flex flex-wrap justify-between gap-3 py-5">
                Demo orders, no real payment.<Link href="/connect">Connect your assistant</Link>
              </div>
            </footer>
            <Phone />
          </CartProvider>
        </QuestionProvider>
      </body>
    </html>
  );
}

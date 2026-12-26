"use client";

import { checked, useAction } from "@/components/ui/request";

export function DemoButton({ next }: { next: string }) {
  const { busy, run, error } = useAction();
  const isInvited = next.startsWith("/group/");
  return (
    <section className="wrap narrow panel flex flex-wrap items-center gap-3">
      {isInvited && <h1 className="basis-full">Your friend invites you to order together</h1>}
      <button
        type="button"
        className="btn yes"
        disabled={busy}
        onClick={() =>
          run(async () => {
            await checked(await fetch("/login/demo", { method: "POST" }));
            location.replace(next === "/" ? "/chat" : next);
          })
        }
      >
        {busy ? "Starting…" : isInvited ? "Join as a guest" : "Try the demo"}
      </button>
      <p className="min-w-48 flex-1">
        {isInvited
          ? "No password needed. You choose your own dishes, and your friend places the order."
          : "Get a private account without a password. Ask Genie for “my usual”."}
      </p>
      {error && (
        <p className="basis-full" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

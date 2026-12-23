"use client";

import { checked, useAction } from "@/components/ui/request";

export function DemoButton({ next }: { next: string }) {
  const { busy, run, error } = useAction();
  return (
    <section className="wrap narrow panel flex flex-wrap items-center gap-3">
      <button
        type="button"
        className="btn secondary"
        disabled={busy}
        onClick={() =>
          run(async () => {
            await checked(await fetch("/login/demo", { method: "POST" }));
            location.replace(next === "/" ? "/chat" : next);
          })
        }
      >
        {busy ? "Starting demo…" : "Try the demo"}
      </button>
      <p className="min-w-48 flex-1">
        Get a private account without a password. Ask Genie for “my usual”.
      </p>
      {error && (
        <p className="basis-full" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

"use client";
import Link from "next/link";
import { request, useAction } from "@/components/ui/request";

export function AuthForm({ signup, next }: { signup: boolean; next: string }) {
  const { run, busy, error } = useAction();
  const suffix = `?next=${encodeURIComponent(next)}`;
  return (
    // "post": sent before the script has loaded, a password must not end up in the address.
    <form
      method="post"
      className="wrap narrow panel form"
      onSubmit={(e) => {
        e.preventDefault();
        const data = Object.fromEntries(new FormData(e.currentTarget));
        void run(async () => {
          await request(`auth/${signup ? "sign-up" : "sign-in"}/email`, "POST", data);
          location.replace(signup ? `/profile${suffix}` : next);
        });
      }}
    >
      <h1>{signup ? "Create your account" : "Log in"}</h1>
      <p className="text-muted">
        {signup
          ? "Next, tell us what you eat."
          : "You can browse without an account. Log in to add a dish or ask Genie."}
      </p>
      {signup && (
        <label>
          Name
          <input name="name" required autoComplete="name" maxLength={80} />
        </label>
      )}
      <label>
        Email
        <input
          name="email"
          type="email"
          required
          autoComplete="email"
          placeholder="you@example.com"
        />
      </label>
      <label>
        Password
        <input
          name="password"
          type="password"
          required
          minLength={8}
          maxLength={128}
          autoComplete={signup ? "new-password" : "current-password"}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <button className="btn" type="submit" disabled={busy}>
        {signup ? "Create account" : "Log in"}
      </button>
      <p>
        {signup ? "Have an account? " : "New here? "}
        <Link href={(signup ? "/login" : "/signup") + suffix}>
          {signup ? "Log in" : "Create an account"}
        </Link>
      </p>
    </form>
  );
}

"use client";
import { useRef, useState } from "react";

export class RequestError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

export function login() {
  location.assign(`/login?next=${encodeURIComponent(location.pathname + location.search)}`);
}

export async function checked(response: Response) {
  if (response.ok) return response;
  const body = await response.json().catch(() => null);
  const problem = body?.error ?? body;
  if (response.status === 401 && !response.url.includes("/api/auth/")) login();
  if (problem?.code === "PROFILE_REQUIRED") location.assign("/profile");
  throw new RequestError(
    problem?.code ?? "UNKNOWN",
    problem?.message ?? "Could not reach Twiggy. Please try again.",
  );
}

export async function request<T>(url: string, method = "GET", body?: unknown): Promise<T> {
  const result = await checked(
    await fetch(`/api/${url}`, {
      method,
      ...(body !== undefined && {
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    }),
  );
  return result.json();
}

export function failure(error: unknown) {
  return error instanceof RequestError
    ? error.message
    : "Could not reach Twiggy. Check your connection and try again.";
}

export function useAction() {
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run(work: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (e) {
      setError(failure(e));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return { busy, error, run };
}

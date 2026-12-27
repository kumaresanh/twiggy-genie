"use client";
import { useRef, useState } from "react";
import { learnTime } from "./time.ts";

export class RequestError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

function redirectWithNext(path: string) {
  location.assign(`${path}?next=${encodeURIComponent(location.pathname + location.search)}`);
}

export function login() {
  redirectWithNext("/login");
}

export async function checked(response: Response) {
  learnTime(response);
  if (response.ok) return response;
  const body = await response.json().catch(() => null);
  const problem = body?.error ?? body;
  if (response.status === 401 && !response.url.includes("/api/auth/")) login();
  if (problem?.code === "PROFILE_REQUIRED") redirectWithNext("/profile");
  throw new RequestError(
    problem?.code ?? "UNKNOWN",
    problem?.message ?? "Something went wrong. Please try again.",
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
  if (
    error instanceof TypeError &&
    /fetch|network|load failed|error in input stream/i.test(error.message)
  ) {
    return "Could not reach Twiggy. Check your connection and try again.";
  }
  return error instanceof Error && error.message
    ? error.message
    : "Something went wrong. Please try again.";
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

"use client";
import type { Moment } from "@twiggy/core";
import { useState } from "react";
import { Examples } from "./examples";

const key = "twiggy.ask";

export function takeQuestion() {
  try {
    const question = sessionStorage.getItem(key);
    sessionStorage.removeItem(key);
    return question;
  } catch {
    return null;
  }
}

export function AskGenie({ moment, idea }: { moment: Moment; idea: string | undefined }) {
  const [error, setError] = useState("");

  function ask(question: string) {
    try {
      sessionStorage.setItem(key, question.trim());
    } catch {
      setError("Allow tab storage to ask here, or open Genie and type your message there.");
      return;
    }
    location.assign("/chat");
  }

  return (
    <>
      <form
        className="my-3.5 flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          ask(String(new FormData(event.currentTarget).get("ask") ?? ""));
        }}
        method="post"
      >
        <input
          name="ask"
          maxLength={500}
          autoComplete="off"
          aria-label="Tell Genie what you want"
          placeholder="Veg, spicy, under ₹300"
        />
        <button className="btn" type="submit">
          Ask Genie
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
      <Examples moment={moment} idea={idea} ask={ask} />
    </>
  );
}

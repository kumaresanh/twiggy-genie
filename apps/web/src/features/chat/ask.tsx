"use client";
import { useState } from "react";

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

export function AskGenie() {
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
          placeholder="Something spicy under ₹300, in 30 minutes"
        />
        <button className="btn" type="submit">
          Ask Genie
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
      <div className="chips">
        {["Something spicy under ₹300", "Mild and dairy free", "A dessert under ₹150"].map(
          (question) => (
            <button type="button" className="pill" key={question} onClick={() => ask(question)}>
              {question}
            </button>
          ),
        )}
      </div>
    </>
  );
}

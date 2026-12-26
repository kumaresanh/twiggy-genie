import type { GenieMessage } from "@twiggy/agent/messages";
import { languageOf } from "@twiggy/core";
import { textOf } from "./trace.ts";

/** Speech in and out, only with what the browser has. No recording reaches Twiggy. */

const LONGEST_MESSAGE = 500;

/**
 * Spoken words join what is typed and are sent, but not while an order waits for a yes: a misheard
 * word must never buy or cancel anything. Then they stay in the box until the person presses Send.
 */
export function voiceTurn(typed: string, spoken: string, last: GenieMessage | undefined) {
  const text = [typed.trim(), spoken.trim()].filter(Boolean).join(" ");
  const open = last?.metadata?.open;
  const mustPress = open === "preview" || open === "cancel";
  return { text, send: !mustPress && spoken.trim() !== "" && text.length <= LONGEST_MESSAGE };
}

/** Genie's own sentences, without the steps, and with amounts the way people say them. */
export function spokenAnswer(message: GenieMessage) {
  const text = textOf(message);
  const rupees = languageOf(text) === "hindi" ? "रुपये" : "rupees";
  return text
    .replace(/https?:\/\/\S+/g, "")
    .replace(/₹\s*(\d+(?:,\d+)*(?:\.\d+)?)/g, `$1 ${rupees}`)
    .replaceAll(" × ", " ");
}

/** The part of the browser's speech recognition that Twiggy uses. */
export interface Recognition {
  lang: string;
  interimResults: boolean;
  onresult: (event: SpeechRecognitionEvent) => void;
  onerror: (event: SpeechRecognitionErrorEvent) => void;
  onend: () => void;
  start(): void;
  stop(): void;
  abort(): void;
}

type Microphone = new () => Recognition;
type Browser = Window & { SpeechRecognition?: Microphone; webkitSpeechRecognition?: Microphone };

/** Undefined in browsers that cannot turn speech into text. */
export const microphoneOf = (browser: Browser) =>
  browser.SpeechRecognition ?? browser.webkitSpeechRecognition;

export const microphoneProblem = (error: string) =>
  /not-?allowed/i.test(error)
    ? "Your browser does not let Twiggy use the microphone."
    : "I couldn’t hear you. Try again or type your message.";

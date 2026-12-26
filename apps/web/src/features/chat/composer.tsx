import type { GenieMessage } from "@twiggy/agent/messages";
import { languageOf } from "@twiggy/core";
import { Mic, SendHorizontal, Square, Volume2, VolumeX } from "lucide-react";
import { type RefObject, useEffect, useRef, useState } from "react";
import {
  microphoneOf,
  microphoneProblem,
  type Recognition,
  spokenAnswer,
  voiceTurn,
} from "./voice";

interface Props {
  last: GenieMessage | undefined;
  /** Genie has finished its reply. */
  ready: boolean;
  input: string;
  setInput: (text: string) => void;
  send: (text: string) => void;
  busy: boolean;
  listening: boolean;
  setListening: (listening: boolean) => void;
}

/** Turns speech into the message box while the person talks. */
function useMicrophone(
  { last, input, setInput, send, setListening }: Props,
  language: string,
  spoke: RefObject<boolean>,
) {
  const active = useRef<Recognition | null>(null);
  const [problem, setProblem] = useState("");
  useEffect(() => () => active.current?.abort(), []);

  // The chat is only shown in the browser, after its messages have loaded.
  const Microphone = microphoneOf(window);
  function start() {
    if (!Microphone) return;
    window.speechSynthesis?.cancel();
    setProblem("");
    const microphone = new Microphone();
    let spoken = "";
    const finish = () => {
      active.current = null;
      setListening(false);
    };
    microphone.lang = language;
    microphone.interimResults = true;
    microphone.onresult = ({ results }) => {
      spoken = Array.from(results, ([best]) => best?.transcript).join(" ");
      setInput(voiceTurn(input, spoken, last).text);
    };
    microphone.onerror = ({ error }) => {
      spoken = "";
      if (error !== "aborted") setProblem(microphoneProblem(error));
    };
    microphone.onend = () => {
      if (active.current !== microphone) return;
      finish();
      spoke.current = spoken.trim() !== "";
      const turn = voiceTurn(input, spoken, last);
      if (turn.send) send(turn.text);
    };
    microphone.start();
    active.current = microphone;
    setListening(true);
  }
  return { canListen: !!Microphone, start, stop: () => active.current?.stop(), problem };
}

/** Who speaks to Genie hears the reply. The switch reads every reply aloud. */
function useSpeaker({ last, ready, listening }: Props, spoke: RefObject<boolean>) {
  const [isOn, setOn] = useState(false);
  const read = useRef(last?.id);
  useEffect(() => () => window.speechSynthesis?.cancel(), []);
  useEffect(() => {
    if (!ready || last?.role !== "assistant" || last.id === read.current) return;
    read.current = last.id;
    const wantsSound = isOn || spoke.current;
    spoke.current = false;
    if (!wantsSound || listening || !window.speechSynthesis) return;
    const text = spokenAnswer(last);
    const answer = new SpeechSynthesisUtterance(text);
    answer.lang = languageOf(text) === "hindi" ? "hi-IN" : "en-IN";
    speechSynthesis.cancel();
    speechSynthesis.speak(answer);
  }, [ready, last, isOn, listening, spoke]);
  function toggle() {
    speechSynthesis.cancel();
    setOn(!isOn);
  }
  return { canSpeak: "speechSynthesis" in window, isOn, toggle };
}

export function Composer(props: Props) {
  const { last, input, setInput, send, busy, listening } = props;
  const [language, setLanguage] = useState(() => localStorage.getItem("voice") ?? "en-IN");
  /** The message that waits for its reply came from the microphone. */
  const spoke = useRef(false);
  const microphone = useMicrophone(props, language, spoke);
  const speaker = useSpeaker(props, spoke);
  const mustPress = !voiceTurn("", "yes", last).send;
  return (
    <>
      <form
        className="composer"
        onSubmit={(event) => {
          event.preventDefault();
          if (!listening) send(input);
        }}
      >
        <input
          aria-label="Message Genie"
          placeholder="Try “make it two” or “something less spicy”"
          value={input}
          readOnly={busy || listening}
          maxLength={500}
          onChange={(event) => setInput(event.target.value)}
        />
        {microphone.canListen && (
          <button
            type="button"
            className="btn secondary"
            aria-label={listening ? "Stop listening" : "Speak"}
            aria-pressed={listening}
            disabled={busy}
            onClick={listening ? microphone.stop : microphone.start}
          >
            {listening ? <Square /> : <Mic />}
          </button>
        )}
        <button
          className="btn"
          type="submit"
          aria-label="Send"
          disabled={busy || listening || !input.trim()}
        >
          <SendHorizontal />
        </button>
      </form>
      <div className="row mt-2 flex-wrap">
        <p className="fine" role="status">
          {microphone.problem ||
            (listening
              ? "Listening…"
              : mustPress && microphone.canListen
                ? "Check your order. Spoken words wait here until you press Send."
                : "")}
        </p>
        {(microphone.canListen || speaker.canSpeak) && (
          <div className="chips">
            <button
              type="button"
              className="pill"
              disabled={listening}
              onClick={() => {
                const next = language === "en-IN" ? "hi-IN" : "en-IN";
                localStorage.setItem("voice", next);
                setLanguage(next);
              }}
            >
              {language === "en-IN" ? "English" : "हिन्दी"}
            </button>
            {speaker.canSpeak && (
              <button
                type="button"
                className="pill"
                aria-pressed={speaker.isOn}
                onClick={speaker.toggle}
              >
                {speaker.isOn ? <Volume2 /> : <VolumeX />} Read aloud
              </button>
            )}
          </div>
        )}
      </div>
    </>
  );
}

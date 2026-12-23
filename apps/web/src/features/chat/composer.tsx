import type { GenieMessage } from "@twiggy/agent/messages";
import { Mic, Square, Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef, useState } from "react";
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
function useMicrophone({ last, input, setInput, send, setListening }: Props, language: string) {
  const active = useRef<Recognition | null>(null);
  const [problem, setProblem] = useState("");
  useEffect(() => () => active.current?.abort(), []);

  // The chat is only shown in the browser, after its messages have loaded.
  const Microphone = microphoneOf(window);
  function start() {
    if (!Microphone) return;
    speechSynthesis.cancel();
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
      const turn = voiceTurn(input, spoken, last);
      if (turn.send) send(turn.text);
    };
    microphone.start();
    active.current = microphone;
    setListening(true);
  }
  return { canListen: !!Microphone, start, stop: () => active.current?.stop(), problem };
}

/** Reads each new reply aloud while it is switched on. */
function useSpeaker({ last, ready, listening }: Props, language: string) {
  const [isOn, setOn] = useState(false);
  const read = useRef(last?.id);
  useEffect(() => () => window.speechSynthesis?.cancel(), []);
  useEffect(() => {
    if (!ready || last?.role !== "assistant" || last.id === read.current) return;
    read.current = last.id;
    if (!isOn || listening) return;
    const answer = new SpeechSynthesisUtterance(spokenAnswer(last));
    answer.lang = language;
    speechSynthesis.cancel();
    speechSynthesis.speak(answer);
  }, [ready, last, isOn, listening, language]);
  function toggle() {
    speechSynthesis.cancel();
    setOn(!isOn);
  }
  return { canSpeak: "speechSynthesis" in window, isOn, toggle };
}

export function Composer(props: Props) {
  const { last, input, setInput, send, busy, listening } = props;
  const [language, setLanguage] = useState(() => localStorage.getItem("voice") ?? "en-IN");
  const microphone = useMicrophone(props, language);
  const speaker = useSpeaker(props, language);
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
        <button className="btn" type="submit" disabled={busy || listening || !input.trim()}>
          Send
        </button>
      </form>
      <div className="row mt-2 flex-wrap">
        <p className="fine" role="status">
          {microphone.problem ||
            (listening
              ? "Listening…"
              : mustPress && microphone.canListen
                ? "Check your order. Spoken words wait here until you press Send."
                : "Check your order before you say yes.")}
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

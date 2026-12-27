import { type Moment, momentIn } from "@twiggy/core";

/** Things to say to Genie. The idea is a dish for this time of day and weather. */
export const examples = (idea: string | undefined): string[] => [
  "What should I eat now?",
  ...(idea ? [idea] : []),
  "Something spicy under ₹300",
  "Kuch halka khila do",
  "My usual",
];

export const greeting = (moment: Moment, city: string) =>
  `What sounds good this ${momentIn(moment, "english")} in ${city}?`;

export function Examples({
  moment,
  idea,
  ask,
  busy = false,
}: {
  moment: Moment;
  idea: string | undefined;
  ask: (question: string) => void;
  busy?: boolean;
}) {
  return (
    <>
      <div className="chips">
        {examples(idea).map((question) => (
          <button
            className="pill"
            type="button"
            disabled={busy}
            key={question}
            onClick={() => ask(question)}
          >
            {question}
          </button>
        ))}
      </div>
      {moment.mood && (
        <p className="fine">
          Weather by <a href="https://open-meteo.com/">Open-Meteo</a>
        </p>
      )}
    </>
  );
}

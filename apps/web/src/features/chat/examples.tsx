import { dishesFor, type Moment, momentIn } from "@twiggy/core";

/** Things to say to Genie. The first ones fit the time of day and the weather. */
export const examples = (moment: Moment): string[] => [
  "What should I eat now?",
  ...dishesFor(moment).slice(0, 1),
  "Something spicy under ₹300",
  "Kuch halka khila do",
  "My usual",
];

export const greeting = (moment: Moment, city: string) =>
  `What sounds good this ${momentIn(moment, "english")} in ${city}?`;

export function Examples({
  moment,
  ask,
  busy = false,
}: {
  moment: Moment;
  ask: (question: string) => void;
  busy?: boolean;
}) {
  return (
    <>
      <div className="chips">
        {examples(moment).map((question) => (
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

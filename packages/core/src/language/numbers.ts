const ENGLISH = new Map(
  "one two three four five six seven eight nine ten"
    .split(" ")
    .map((word, index) => [word, index + 1]),
);
const HINDI = new Map("ek do teen char paanch".split(" ").map((word, index) => [word, index + 1]));

/** "Do" means two only in Hindi. */
export function numberWord(word: string, hindi: boolean): number | undefined {
  return (hindi ? HINDI : ENGLISH).get(word);
}

/** Leave dish counts alone. Only expand numbers with an explicit scale. */
export function expandAmounts(text: string): string {
  return text.replace(
    /\b(\d+|[a-z]+)\s*(hundred|sau|k)\b/gi,
    (match, value: string, unit: string) => {
      const word = value.toLowerCase();
      const scale = unit.toLowerCase();
      const n = word === "dhai" ? 2.5 : (numberWord(word, scale === "sau") ?? Number(word));
      return Number.isFinite(n) ? String(n * (scale === "k" ? 1000 : 100)) : match;
    },
  );
}

import { hindiToLatin } from "@twiggy/core";
import type { KnownDish } from "../memory/state.ts";

/**
 * "The AI chooses and asks, code tells." A sentence of the model is shown only when every word in
 * it is harmless: on the lists below, or part of a name from real results. The lists have no
 * number, no order state, no promise, no "yes" and no "no". So a wrong price, a wrong time or an
 * order that does not exist cannot be said, in words that nobody thought of either.
 *
 * Before a word joins a list, ask what a false sentence could do with it.
 */
const wordList = (words: string) => new Set(words.trim().split(/\s+/));

const HARMLESS = wordList(`
  a an the and or but so too very really quite also as well
  hi hello hey namaste good morning afternoon evening welcome thanks thank sorry please enjoy hope
  i im you your would might like try pick
  great nice lovely tasty yummy delicious classic comforting hearty simple
  choice idea one dish meal food lunch dinner breakfast snack treat
  ek aur bhi accha acchi achha badhiya mast swaad swadisht khana aap aapka aapko shukriya swagat
  maaf kijiye bataiye batao kripya
  नमस्ते स्वागत स्वादिष्ट बढ़िया आप आपको आपका माफ़ कीजिए बताइए`);

/** "Lemon Rice is a great choice" praises a dish. "It is" can be a yes to anything. */
const ONLY_WITH_A_DISH = wordList("is are hai hain");

/** "Would you like something else?" says nothing. "It is something else" could. */
const ONLY_IN_QUESTIONS = wordList(`
  is are it its this that these those they them any here we our me my of in on from for to at
  which what who how about do does did should shall could something anything else other another
  instead let know tell look see want prefer okay sure eat hungry more many much enough plate plates
  search find choose add remove replace swap change cart restaurant cuisine drink starter main dessert
  price time limit budget raise taste flavour mood day south north indian chinese style kind type
  hai hain yeh ye woh ka ki ke kya kaun kaunsa kaunsi sa si wala wali chahiye chahenge pasand kaisa
  kuch koi doosra ya karu karun doon hatau badlu dhundhu dekhu khane mann man aaj
  क्या कौन कैसा कैसी सा सी पसंद करूं दूं और कुछ कोई दूसरा या चाहेंगे हटा बदल ढूंढूं खाने मन आज`);

/** "Spicy or mild?" is a question. "Would you like the mild dosa?" says something about a dish. */
const ONLY_WITHOUT_A_DISH = wordList(`
  spicy mild light cheaper higher longer large regular special combo sasta teekha halka`);

/** Kind words that would not pass one by one. They say nothing about food or an order. */
const KIND =
  /\b(?:oh no|(?:so |very |really )?sorry (?:to hear that|for the wait)(?:,? (?:yaar|bhai))?|that(?: sounds|'s| is) (?:so |really )?(?:lovely|nice|fun|cosy|great|rough|tough|hard|awful|stressful)|nice to meet you|happy birthday(?: to (?:you|your (?:mum|mom|mother|dad|father|son|daughter|wife|husband|friend)))?|congratulations|take care|get well soon|stay (?:dry|warm|cool))\b/g;

type Named = Pick<KnownDish, "name" | "restaurant">;

const wordsOf = (text: string) => text.replaceAll("'", "").match(/[\p{L}\p{M}]+/gu) ?? [];
const isQuestion = (sentence: string) => /\?["'”’)\s]*$/.test(sentence);

/** The user wants to know something, so whatever the model states would be an answer. */
export const asksSomething = (text: string) =>
  /\?|^\s*(?:is|are|does|do|can|will|how|what|which|why|kya|kitn\w*)\b/i.test(text);

/** Only names from real results can put a new word into the model's mouth. */
export function isHarmless(sentence: string, known: readonly Named[]): boolean {
  let text = hindiToLatin(sentence).toLowerCase().replaceAll("’", "'").replace(KIND, " ");
  const cut = (names: string[]) =>
    names
      .toSorted((a, b) => b.length - a.length)
      .filter((name) => {
        const before = text;
        text = text.replaceAll(name.toLowerCase(), " ");
        return text !== before;
      });
  const places = cut(known.map(({ restaurant }) => restaurant));
  // Beside a restaurant, only its own dishes count.
  const dishes = known
    .filter(({ restaurant }) => places.length === 0 || places.includes(restaurant))
    .map(({ name }) => name);
  const hasFullName = cut(dishes).length > 0;
  const isAsked = isQuestion(sentence);
  // What is left has no digits, prices, stars or signs, only words and full stops.
  if (isAsked) text = text.replaceAll(":", " ");
  if (/[^\p{L}\p{M}\s.,!?'"“”।-]/u.test(text)) return false;

  const dishWords = new Set(dishes.flatMap((name) => wordsOf(name.toLowerCase())));
  const isDishWord = (word: string) => dishWords.has(word) && !ONLY_WITHOUT_A_DISH.has(word);
  const words = wordsOf(text);
  const hasDish = hasFullName || words.some(isDishWord);
  return words.every(
    (word) =>
      HARMLESS.has(word) ||
      isDishWord(word) ||
      (hasDish && ONLY_WITH_A_DISH.has(word)) ||
      (isAsked && ONLY_IN_QUESTIONS.has(word)) ||
      (isAsked && !hasDish && ONLY_WITHOUT_A_DISH.has(word)),
  );
}

const SENTENCE = /^(?:[^\n]*?[.!?।]+["'”’)]*\s+|[^\n]*\n+)/;

interface Speech {
  /** Takes the next piece of the model's text and returns what can be shown now. */
  hear(delta: string): string;
  /** A step of the model ended, so what is left is a whole sentence. */
  pause(): string;
  /** What was kept back: the model's questions and everything after them. */
  end(hasPreview: boolean): string;
  /** Sentences that code could not vouch for. */
  readonly leftOut: string[];
}

/**
 * Passes the model's harmless sentences on, one by one. When the user asked something, code gives
 * the answer: "Great choice!" would sound like a yes to "Is it safe for me?". The model's own
 * questions wait until the end, and are dropped when a preview follows: then a "yes" can only mean
 * the preview.
 */
export function createSpeech(known: () => readonly Named[], userAsks: boolean): Speech {
  let unfinished = "";
  const kept: string[] = [];
  const leftOut: string[] = [];

  function decide(sentence: string): string {
    const isAnswer = userAsks && /\S/.test(sentence) && !isQuestion(sentence);
    if (isAnswer || !isHarmless(sentence, known())) {
      leftOut.push(sentence.trim());
      return "";
    }
    if (kept.length === 0 && !isQuestion(sentence)) return sentence;
    kept.push(sentence);
    return "";
  }

  return {
    leftOut,
    hear(delta) {
      unfinished += delta;
      let ready = "";
      for (let found = SENTENCE.exec(unfinished); found; found = SENTENCE.exec(unfinished)) {
        unfinished = unfinished.slice(found[0].length);
        ready += decide(found[0]);
      }
      return ready;
    },
    pause() {
      const rest = unfinished;
      unfinished = "";
      return rest ? decide(rest) : "";
    },
    end: (hasPreview) =>
      kept
        .filter((sentence) => !(hasPreview && isQuestion(sentence)))
        .join("")
        .trim(),
  };
}

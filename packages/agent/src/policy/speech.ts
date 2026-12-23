import { hindiToLatin } from "@twiggy/core";

/**
 * "The AI chooses and asks, code tells." A sentence of the model is shown only when every word in
 * it is harmless: on the lists below, or part of a name from real results. The lists have no
 * number, no order state, no promise and no "no". So a wrong price, a wrong time or an order that
 * does not exist cannot be said, in words that nobody thought of either. Code adds the facts.
 *
 * Before a word joins a list, ask what a false sentence could do with it.
 */
const wordList = (words: string) => new Set(words.trim().split(/\s+/));

const HARMLESS = wordList(`
  a an the this that these those it its is are i im you your we our me my and or but so too as well
  very really quite also here of in on from like let know tell look see try want prefer would might
  hi hello hey namaste welcome thanks thank sorry please enjoy hope okay sure
  good great nice lovely tasty yummy delicious classic comforting hearty simple
  choice pick idea one dish meal food lunch dinner breakfast snack treat dessert taste flavour
  mood morning afternoon evening day south north indian chinese style kind type
  yeh ye woh hai hain ka ki ke aur bhi ek accha acchi achha badhiya mast swaad swadisht khana
  aap aapka aapko shukriya swagat maaf kijiye bataiye batao kripya
  नमस्ते स्वागत स्वादिष्ट बढ़िया आप आपको आपका माफ़ कीजिए बताइए`);

/** "Would you like something else?" says nothing. "It is something else" could. */
const ONLY_IN_QUESTIONS = wordList(`
  which what who how about do does should shall could something anything else other another instead
  eat hungry more many much enough plate plates look search find choose add remove replace swap change cart
  restaurant cuisine drink starter main price time limit budget raise to for at them they any
  kya kaun kaunsa kaunsi sa si wala wali chahiye chahenge pasand kaisa kuch doosra ya karu karun
  doon hatau badlu dhundhu dekhu
  क्या कौन कैसा कैसी सा सी पसंद करूं दूं और कुछ दूसरा या चाहेंगे हटा बदल ढूंढूं`);

/** "Spicy or mild?" is a question. "Would you like the mild dosa?" says something about a dish. */
const NOT_BESIDE_A_DISH = wordList(`
  spicy mild light cheaper higher longer sasta teekha halka`);

/** Names from real results. Nothing else can put a new word into the model's mouth. */
export interface Names {
  dishes: string[];
  restaurants: string[];
}

const wordsOf = (text: string) => text.replaceAll("'", "").match(/[\p{L}\p{M}]+/gu) ?? [];
const isQuestion = (sentence: string) => /\?["'”’)\s]*$/.test(sentence);

export function isHarmless(sentence: string, { dishes, restaurants }: Names): boolean {
  let text = hindiToLatin(sentence).toLowerCase().replaceAll("’", "'");
  const cut = (names: string[]) => {
    const before = text;
    const longestFirst = names.toSorted((a, b) => b.length - a.length);
    for (const name of longestFirst) text = text.replaceAll(name.toLowerCase(), " ");
    return text !== before;
  };
  cut(restaurants);
  const hasFullName = cut(dishes);
  // What is left has no digits, prices, stars or signs, only words and full stops.
  if (/[^\p{L}\p{M}\s.,!?'"“”।-]/u.test(text)) return false;

  const dishWords = new Set(dishes.flatMap((name) => wordsOf(name.toLowerCase())));
  const isDishWord = (word: string) => dishWords.has(word) && !NOT_BESIDE_A_DISH.has(word);
  const words = wordsOf(text);
  const mayDescribe = !hasFullName && !words.some(isDishWord);
  const isAsked = isQuestion(sentence);
  return words.every(
    (word) =>
      HARMLESS.has(word) ||
      isDishWord(word) ||
      (isAsked && ONLY_IN_QUESTIONS.has(word)) ||
      (isAsked && mayDescribe && NOT_BESIDE_A_DISH.has(word)),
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
 * Passes the model's harmless sentences on, one by one. Questions wait until the end, and are
 * dropped when a preview follows: then a "yes" can only mean the preview.
 */
export function createSpeech(names: () => Names): Speech {
  let unfinished = "";
  const kept: string[] = [];
  const leftOut: string[] = [];

  function decide(sentence: string): string {
    if (!isHarmless(sentence, names())) {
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

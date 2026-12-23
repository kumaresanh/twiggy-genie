import { hindiToLatin } from "@twiggy/core";

const DONE = "(?:placed|confirmed|booked|ordered|cancell?ed)";
/** Results that only code may announce, because only code knows that they happened. */
const CLAIM = new RegExp(
  [
    // "Your order is placed", "I've gone ahead and placed it", "It has been successfully cancelled"
    String.raw`(?:\b(?:is|was|are|been|has|have|had|just|now|successfully|and|i|we)|['’](?:s|ve))\s+(?:\w+\s+){0,3}${DONE}\b`,
    String.raw`^\W*(?:(?:all|your)\s+)?(?:order\s+)?(?:#?\w*\d\w*\s+)?${DONE}\b`,
    // "Order ho gaya", "cancel kar diya"
    String.raw`\b(?:order|cancel|book|place|confirm)\w*\s+(?:ho\s+|kar\s+|kiya\s+)*(?:ga[yi]\w*|di(?:ya)?|chuk\w*|kiya)\b`,
  ].join("|"),
  "i",
);
/** "Once it is confirmed", "nothing is ordered yet" and "you ordered this before" claim nothing. */
const NO_CLAIM =
  /\b(?:once|when|after|until|unless|if|before|nothing|not|never|no|most|often|usually|you\s+(?:have\s+)?(?:last\s+)?ordered)\b|n['’]t\b|\byou['’]ve\b/i;

/** What a sentence says has happened to an order, or null. */
function claimIn(sentence: string): "placed" | "cancelled" | null {
  const latin = hindiToLatin(sentence);
  if (!CLAIM.test(latin) || NO_CLAIM.test(latin)) return null;
  return /cancel/i.test(latin) ? "cancelled" : "placed";
}

const SENTENCE = /^(?:[^\n]*?[.!?।]+["'”’)]*\s+|[^\n]*\n+)/;

const isQuestion = (sentence: string) => /\?["'”’)\s]*$/.test(sentence);

interface Speech {
  /** Takes the next piece of the model's text and returns what can be shown now. */
  hear(delta: string): string;
  /** A step of the model ended, so what is left is a whole sentence. */
  pause(): string;
  /** What was kept back: the model's questions and everything after them. */
  end(hasPreview: boolean): string;
}

/**
 * Passes the model's text on sentence by sentence. Claims about orders are dropped. Questions wait
 * until the end, and are dropped when a preview follows: then a "yes" can only mean the preview.
 */
export function createSpeech(mayClaim: (what: "placed" | "cancelled") => boolean): Speech {
  let unfinished = "";
  const kept: string[] = [];

  function decide(sentence: string): string {
    const claim = claimIn(sentence);
    if (claim && !mayClaim(claim)) return "";
    if (kept.length === 0 && !isQuestion(sentence)) return sentence;
    kept.push(sentence);
    return "";
  }

  return {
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

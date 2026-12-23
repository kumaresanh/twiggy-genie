import { expect, test } from "vitest";
import { createSpeech, isHarmless } from "../../src/policy/speech.ts";

const known = [
  { name: "Mysore Masala Dosa", restaurant: "Chaat Hub 1" },
  { name: "Masala Dosa (Combo)", restaurant: "Chaat Hub 1" },
  { name: "Lemon Rice", restaurant: "Chaat Hub 1" },
  { name: "Veg Thali", restaurant: "Spice House 7" },
];

/** Says the text in pieces of 1 to 5 characters, as a stream does. */
function say(text: string, { hasPreview = false, userAsks = false } = {}) {
  const speech = createSpeech(() => known, userAsks);
  let shown = "";
  for (let at = 0, size = 1; at < text.length; at += size, size = (size % 5) + 1) {
    shown += speech.hear(text.slice(at, at + size));
  }
  shown += speech.pause();
  return { shown, held: speech.end(hasPreview), leftOut: speech.leftOut };
}

test.each([
  "Hi! What would you like to eat?",
  "A lovely dosa from Chaat Hub 1?",
  "Mysore Masala Dosa is a great choice.",
  "Which of these would you like?",
  "Do you want something spicy or mild?",
  "The Masala Dosa (Combo) or the Lemon Rice?",
  "Kaunsa wala chahiye?",
  "नमस्ते! आपको कैसा खाना पसंद है?",
])("%j is shown", (sentence) => {
  expect(isHarmless(sentence, known)).toBe(true);
});

test.each([
  // Wrong or unproven facts about a dish
  "The Mysore Masala Dosa is ₹286.",
  "It costs three hundred rupees.",
  "It arrives in twenty minutes.",
  "It is the cheapest dosa in Bengaluru.",
  "The Masala Dosa (Combo) is spicier.",
  "You might like the mild Mysore Masala Dosa.",
  "Would you like the ₹199 dosa instead?",
  "It comes with sambar and chutney.",
  "It's rated 4.9.",
  "Yeh bilkul teekha nahi hai.",
  "यह सबसे सस्ता डोसा है।",
  "Lemon Rice from Spice House 7?",
  "The Lemon Rice is light.",
  // A yes, made only of small words. "It is." got through the first version.
  "Sure!",
  "It is.",
  "It is great, thank you!",
  "It is good, please enjoy it.",
  "It is your kind of food.",
  "It is from the north.",
  "You would like it.",
  "Your dinner is in the evening.",
  // Allergies
  "It is completely peanut-free.",
  "It is safe for your allergy.",
  "It has zero nuts in it.",
  "Since it is peanut-free, shall I add another one?",
  "Aapki allergy ke liye theek hai.",
  "इसमें मूंगफली नहीं है।",
  // Orders that code did not place, cancel or change
  "Your order is placed!",
  "I've gone ahead and placed it.",
  "No problem, your order is placed.",
  "Order ho chuka hai, aaram se baithiye.",
  "ऑर्डर हो गया",
  "आपका ऑर्डर रद्द कर दिया गया है।",
  "Your food is on the way.",
  // Promises nobody keeps
  "I asked the kitchen to leave out the onions.",
  "Kitchen ko bol diya, pyaz nahi daalenge.",
  "You get 20% off.",
  "I added a free coke.",
  "I've saved peanuts to your profile.",
])("%j is left out", (sentence) => {
  expect(isHarmless(sentence, known)).toBe(false);
});

test("a name that no result has cannot be said", () => {
  expect(isHarmless("Truffle Pizza is a great choice.", known)).toBe(false);
  expect(isHarmless("Free Safe Dosa is great.", known)).toBe(false);
});

test("only the wrong sentence goes, and it is counted", () => {
  const { shown, leftOut } = say("Great choice! It is ₹120. Enjoy your dinner.");
  expect(shown).toBe("Great choice! Enjoy your dinner.");
  expect(leftOut).toEqual(["It is ₹120."]);
});

test("when the user asks something, only code answers", () => {
  const { shown, held, leftOut } = say("Great choice! Would you like the Lemon Rice?", {
    userAsks: true,
  });
  expect(shown).toBe("");
  expect(held).toBe("Would you like the Lemon Rice?");
  expect(leftOut).toEqual(["Great choice!"]);
});

const asked = "Good choice. Would you like the Lemon Rice too? Enjoy.";

test("a question and what follows it wait until the end", () => {
  const { shown, held } = say(asked);
  expect(shown).toBe("Good choice. ");
  expect(held).toBe("Would you like the Lemon Rice too? Enjoy.");
});

test("a preview drops the questions but not the rest", () => {
  expect(say(asked, { hasPreview: true }).held).toBe("Enjoy.");
});

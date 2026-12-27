import {
  type AllergenProfile,
  type CartView,
  dishFamily,
  explainReconfirmation,
  GUIDE,
  hindiToLatin,
  type Language,
  type Moment,
  momentIn,
  type Nearest,
  NO_LABEL,
  nearestSentence,
  type OrderView,
  type PlaceOrderView,
  rupees,
  SEARCH_ONE_DISH,
  type SearchView,
} from "@twiggy/core";
import type { KnownDish } from "../memory/state.ts";
import type { Unclear } from "../policy/clarify.ts";

/** Sentences written by code, for moments that must be right every time. */

/** The page lists this many search results. */
export const ON_SCREEN = 3;

export const BROKEN =
  "Something went wrong on our side. Please look at your cart and orders, then try again.";
export const CUT_OFF = "Sorry, I was cut off there. Ask me again if something is missing.";
export const CHECK_ORDERS =
  "I could not confirm that order. Please look at your orders before trying again.";
export const NOT_ORDERED: Record<Language, string> = {
  english: "Okay, nothing was ordered. Your cart is still here if you want to change it.",
  hinglish: "Theek hai, kuch order nahi hua. Badalna ho to aapka cart yahin hai.",
  hindi: "ठीक है, कुछ ऑर्डर नहीं हुआ। बदलना हो तो आपका कार्ट यहीं है।",
};
export const NOT_ORDERED_YET = 'Nothing is ordered yet. Say "place the order" to see it again.';
export const SEE_ABOVE = "Here is what I found.";
export const WHICH_ONE = "Tell me which one you want.";
export const LIST: Record<Language, string> = {
  english: `${SEE_ABOVE} ${WHICH_ONE}`,
  hinglish: "Yeh mila. Kaunsa chahiye?",
  hindi: "यह मिला। कौन सा चाहिए?",
};

/** The search says itself what is missing, closed or close to fitting. */
export function found({ match, notes }: SearchView, said?: string): string {
  const latin = said === undefined ? null : hindiToLatin(said).toLowerCase();
  // With `said` a model has searched, maybe for a word that the user never said. Its absence is no news.
  const isTheirs = (note: string) =>
    latin === null ||
    match !== "alternatives" ||
    !note.includes("“") ||
    [...note.matchAll(/“([^“”]+)”/g)].some(([, word = ""]) =>
      // The note has "berry" where the user wrote "berries".
      latin.includes(word.slice(0, 4)),
    );
  const forPeople = notes.filter((note) => note !== SEARCH_ONE_DISH && isTheirs(note));
  if (match === "alternatives") forPeople.push("These dishes fit your diet and limits.");
  return forPeople.join(" ");
}
/** What the user can do after that. Left out when the model asks something itself. */
export const nextStep = ({ match }: SearchView) =>
  match === "none" ? "Try another dish, a higher price or a longer time." : WHICH_ONE;

export const QUESTION: Record<Unclear, Record<Language, string>> = {
  vague: {
    english:
      "What are you in the mood for: something spicy, something light, or a cuisine like Chinese or South Indian?",
    hinglish:
      "Kya khane ka mann hai: kuch teekha, kuch halka, ya Chinese ya South Indian jaisa kuch?",
    hindi: "क्या खाने का मन है: कुछ तीखा, कुछ हल्का, या चाइनीज़ या साउथ इंडियन जैसा कुछ?",
  },
  nothing_to_change: {
    english: "Your cart is empty, so I am not sure what to change. Which dish would you like?",
    hinglish: "Aapka cart khaali hai, to badalne ke liye kuch nahi hai. Kaunsi dish chahiye?",
    hindi: "आपका कार्ट खाली है, तो बदलने के लिए कुछ नहीं है। कौन सी डिश चाहिए?",
  },
};
/** The city shows that the weather is real. When the user named the meal, the hour says nothing. */
export function idea(moment: Moment, city: string | null, language: Language): string {
  if (!city) {
    const { meal } = moment;
    return {
      english: `My idea for ${meal}:`,
      hinglish: `Mera idea, ${meal} ke liye:`,
      hindi: "मेरा सुझाव:",
    }[language];
  }
  const when = momentIn(moment, language);
  return {
    english: `My idea for this ${when} in ${city}:`,
    hinglish: `Mera idea, ${city} ki ${when} ke liye:`,
    hindi: `${city} की ${when} के लिए मेरा सुझाव:`,
  }[language];
}
export function whatKind(dish: KnownDish, moment: Moment, language: Language): string {
  const when = momentIn(moment, language);
  const name = dishFamily(dish.name);
  return {
    english: `What are you in the mood for: ${name} for this ${when}, something spicy, something light, or a cuisine like Chinese or South Indian?`,
    hinglish: `Kya khane ka mann hai: is ${when} mein ${name}, kuch teekha, kuch halka, ya Chinese ya South Indian jaisa kuch?`,
    hindi: `क्या खाने का मन है: इस ${when} में ${name}, कुछ तीखा, कुछ हल्का, या चाइनीज़ या साउथ इंडियन जैसा कुछ?`,
  }[language];
}
export const WHICH_ALLERGY =
  "I want to get your allergy right. Which food should I leave out? If there is none, say none.";

const listOf = (foods: string[]) => foods.join(", ").replaceAll("_", " ");

/** Said back at once, so a misunderstanding shows before anything is in the cart. */
export function leavingOut({ known, unverified }: AllergenProfile, language: Language): string {
  const foods = [...known, ...unverified];
  const [avoided, unsure] = [listOf(foods), unverified.join(", ")];
  const undo = `"${listOf(foods.slice(0, 1))} is fine"`;
  const { got, limit, wrong } = {
    english: {
      got: `Got it, I will leave out ${avoided}.`,
      limit: ` ${NO_LABEL} ${unsure}, so I can only check dish names. Please ask the restaurant too.`,
      wrong: ` If that is wrong, say ${undo}.`,
    },
    hinglish: {
      got: `Theek hai, ${avoided} nahi doonga.`,
      limit: ` Menu mein ${unsure} ka label nahi hota, main sirf dish ka naam dekh sakta hoon. Restaurant se bhi poochiye.`,
      wrong: ` Agar yeh galat hai to boliye ${undo}.`,
    },
    hindi: {
      got: `ठीक है, ${avoided} नहीं दूँगा।`,
      limit: ` मेन्यू में ${unsure} का लेबल नहीं होता, मैं सिर्फ़ डिश का नाम देख सकता हूँ। रेस्टोरेंट से भी पूछिए।`,
      wrong: ` अगर यह ग़लत है तो बोलिए ${undo}।`,
    },
  }[language];
  return `${got}${unsure && limit}${wrong}`;
}

export const stillLeavingOut = ({ known, unverified }: AllergenProfile) =>
  `I still leave out ${listOf([...known, ...unverified])}.`;

/** `saved` foods are also in the profile, and a chat never changes that. */
export function allowedAgain(foods: string[], saved: string[]): string {
  return [
    foods.length > 0 && `Okay, I no longer leave out ${listOf(foods)} in this chat.`,
    saved.length > 0 && `Your saved profile still leaves out ${listOf(saved)}.`,
  ]
    .filter(Boolean)
    .join(" ");
}
export const NO_PRICE_LIMIT = "Okay, I dropped your price limit.";

export const STALE = {
  CONFIRMATION_EXPIRED: "That preview was more than 5 minutes old, so nothing was ordered.",
  CART_CHANGED: "The order changed after that preview, so nothing was ordered.",
} as const;

const listPlates = (items: CartView["items"]) =>
  items.map(({ name, quantity }) => `${quantity} × ${name}`).join(", ");
/** The host's yes also covers what friends added, so it is always said. */
const platesOf = ({ items, friends }: Pick<CartView, "items" | "friends">) =>
  [listPlates(items), ...friends.map((one) => `${one.name}: ${listPlates(one.items)}`)].join("; ");

/** Stands under every preview, so the question and the total are also there in words. */
export function askToOrder(cart: CartView, language: Language): string {
  const [plates, place, cost] = [platesOf(cart), cart.restaurant?.name, rupees(cart.total)];
  return {
    english: `Shall I order ${plates} from ${place} for ${cost}?`,
    hinglish: `${place} se ${plates}, total ${cost}. Order kar doon?`,
    hindi: `${place} से ${plates}, कुल ${cost}। ऑर्डर कर दूँ?`,
  }[language];
}

export function placed(order: OrderView, language: Language): string {
  const { items, restaurant, total, eta_minutes: eta, split } = order;
  const [plates, cost] = [listPlates(items), rupees(total)];
  const shares = split.map((one) => ` ${one.name}: ${rupees(one.total)}.`).join("");
  return {
    english: `Order placed: ${plates} from ${restaurant.name}, ${cost}. It should arrive in about ${eta} minutes. I will post updates here.${shares}`,
    hinglish: `Order ho gaya: ${restaurant.name} se ${plates}, ${cost}. Lagbhag ${eta} minute mein aayega. Updates yahin doonga.${shares}`,
    hindi: `ऑर्डर हो गया: ${restaurant.name} से ${plates}, ${cost}। लगभग ${eta} मिनट में आएगा। अपडेट यहीं दूँगा।${shares}`,
  }[language];
}

/** Why a second yes is needed stays in the words that the website shows beside it. */
export const askAgain = (
  second: NonNullable<PlaceOrderView["second_confirmation"]>,
  language: Language,
) =>
  ({
    english: `Nothing is ordered yet. ${explainReconfirmation(second)} Shall I still place it?`,
    hinglish: `Abhi order nahi hua. ${explainReconfirmation(second)} Phir bhi order kar doon?`,
    hindi: `अभी ऑर्डर नहीं हुआ। ${explainReconfirmation(second)} फिर भी ऑर्डर कर दूँ?`,
  })[language];

export const notPlaced = (reason: string) => `Nothing was ordered. ${reason}`;
export const notReady = (reason: string) => `This cart cannot be ordered yet. ${reason}`;

export const quantityChanged = (name: string, quantity: number, language: Language) =>
  ({
    english: `Done, ${quantity} × ${name} now.`,
    hinglish: `Ho gaya, ab ${quantity} × ${name}.`,
    hindi: `हो गया, अब ${quantity} × ${name}।`,
  })[language];

const either = (dishes: { name: string }[]) => dishes.map(({ name }) => name).join(" or ");
const namesOf = (dishes: { name: string }[]) => dishes.map(({ name }) => name).join(", ");
export const removed = (dishes: { name: string }[], language: Language) =>
  ({
    english: `Removed ${namesOf(dishes)}.`,
    hinglish: `${namesOf(dishes)} hata diya.`,
    hindi: `${namesOf(dishes)} हटा दिया।`,
  })[language];
export const whichLine = (dishes: { name: string }[], language: Language) =>
  ({
    english: `Which one do you mean: ${either(dishes)}?`,
    hinglish: `Kaunsi dish: ${namesOf(dishes)}?`,
    hindi: `कौन सी डिश: ${namesOf(dishes)}?`,
  })[language];
/** The facts of the new dish follow the name of the old one, so the user sees what changed. */
export const swapped = (old: string, dish: KnownDish, language: Language) =>
  `${removed([{ name: old }], language)} ${chosen(dish, language)}`;
export const nothingToSwap = (old: string, restaurant: string, language: Language) =>
  ({
    english: `${restaurant} has nothing like that for you, so ${old} stays.`,
    hinglish: `${restaurant} mein aisa kuch nahi hai, isliye ${old} rehne diya.`,
    hindi: `${restaurant} में ऐसा कुछ नहीं है, इसलिए ${old} रहने दिया।`,
  })[language];

/** What Twiggy knows about a dish. The model never says these facts, so it cannot get them wrong. */
export function chosen(dish: KnownDish, language: Language): string {
  const { name, restaurant, price, eta_minutes: eta, spice_level: spice, rating, allergens } = dish;
  const cost = rupees(price);
  const has = allergens && listOf(allergens);
  const facts = {
    english: [
      `${name} from ${restaurant}: ${cost}`,
      eta !== null && `, about ${eta} minutes`,
      spice !== null && `, spice ${spice} of 5`,
      rating !== undefined && `, rated ${rating} of 5`,
      ".",
      has && ` The menu lists ${has}.`,
      has === "" && " The menu lists no allergens, but only the restaurant can confirm that.",
    ],
    hinglish: [
      `${restaurant} se ${name}: ${cost}`,
      eta !== null && `, lagbhag ${eta} minute`,
      spice !== null && `, teekhapan 5 mein se ${spice}`,
      rating !== undefined && `, rating 5 mein se ${rating}`,
      ".",
      has && ` Menu mein ${has} likha hai.`,
      has === "" && " Menu mein koi allergen nahi likha, par pakka restaurant hi bata sakta hai.",
    ],
    hindi: [
      `${restaurant} से ${name}: ${cost}`,
      eta !== null && `, लगभग ${eta} मिनट`,
      spice !== null && `, तीखापन 5 में से ${spice}`,
      rating !== undefined && `, रेटिंग 5 में से ${rating}`,
      "।",
      has && ` मेन्यू में ${has} लिखा है।`,
      has === "" && " मेन्यू में कोई एलर्जन नहीं लिखा है, पर पक्का रेस्टोरेंट ही बता सकता है।",
    ],
  };
  return facts[language].filter(Boolean).join("");
}

/** "None is rated higher" stays true when two are equal. */
export const myPick = ({ name }: KnownDish, language: Language) =>
  ({
    english: `My pick is ${name}, because none of these is rated higher.`,
    hinglish: `Main ${name} chununga, kyunki inmein se kisi ki rating isse zyada nahi hai.`,
    hindi: `मैं ${name} चुनूँगा, क्योंकि इनमें से किसी की रेटिंग इससे ज़्यादा नहीं है।`,
  })[language];
export const ADD_IT: Record<Language, string> = {
  english: "Shall I add it?",
  hinglish: "Cart mein daal doon?",
  hindi: "कार्ट में डाल दूँ?",
};

export const ONLY_FACTS =
  "I can only tell you what Twiggy's menus and your orders say, and they do not answer that. Tell me a dish, a taste or a price, and I will look.";

export const NOT_FOOD: Record<Language, string> = {
  english: "I found nothing about that on any menu here, and food is all I can help with.",
  hinglish:
    "Iske baare mein kisi menu par kuch nahi mila, aur main sirf khane mein madad karta hoon.",
  hindi: "इसके बारे में किसी मेन्यू पर कुछ नहीं मिला, और मैं सिर्फ़ खाने में मदद करता हूँ।",
};

export const takeNearest = (nearest: Nearest) => `${nearestSentence(nearest)} Shall I take it?`;
export const replaceCart = ({ restaurant, items }: CartView, dish: KnownDish) =>
  `One order comes from one restaurant. Shall I replace ${namesOf(items)} from ${restaurant?.name} with ${dish.name} from ${dish.restaurant} (${rupees(dish.price)})?`;

export const usual = (restaurant: string) => `Your usual from ${restaurant}.`;
export const lastTime = ({ restaurant }: OrderView) => `Your last order from ${restaurant.name}.`;

const PROGRESS: Record<OrderView["status"], string> = {
  PLACED: "is waiting for the restaurant",
  ACCEPTED: "was accepted by the restaurant",
  PREPARING: "is being cooked",
  OUT_FOR_DELIVERY: "is on the way",
  DELIVERED: "was delivered",
  CANCELLED: "is cancelled",
};
export function statusOf({ restaurant, status, minutes_left }: OrderView): string {
  const left = minutes_left > 0 ? ` About ${minutes_left} minutes left.` : "";
  return `Your order from ${restaurant.name} ${PROGRESS[status]}.${left}`;
}

export const contentsOf = (order: OrderView) =>
  `Your latest order: ${listPlates(order.items)}, ${rupees(order.total)}. ${statusOf(order)}`;

export const NO_ORDERS = "You have no orders yet. Tell me what you would like to eat.";

export const HOW_TO_CANCEL = `${GUIDE.cancelling} To cancel yours, say: cancel my order.`;
export const NO_ORDER_TO_CANCEL = "There is no order that can be cancelled.";
export const NOTHING_CANCELLED = "Okay, I cancelled nothing.";
export function tooLate(order: OrderView): string {
  return `${statusOf(order)}${order.status === "CANCELLED" ? "" : ` ${GUIDE.cancelling}`}`;
}
export const earlierOrderStays = ({ restaurant }: OrderView) =>
  `Nothing new was ordered. Your earlier order from ${restaurant.name} stays. To cancel that one, say: cancel my order from ${restaurant.name}.`;
/** Oldest first, so that "the last one" on the list is also the latest order. */
export function whichOrder(newestFirst: OrderView[]): string {
  const orders = newestFirst
    .toReversed()
    .map(({ restaurant, total }) => `${restaurant.name} (${rupees(total)})`);
  return orders.length === 1
    ? `Should I cancel your order from ${orders[0]}?`
    : `Which order should I cancel: ${orders.join(" or ")}?`;
}

export function cart(view: CartView): string {
  const { restaurant, items, total, group } = view;
  if (!restaurant || items.length === 0) return "Your cart is empty. What would you like to eat?";
  const next =
    group?.role === "friend"
      ? `${group.host} places the order.`
      : 'Say "place the order" when you are ready.';
  return `Your cart from ${restaurant.name}: ${platesOf(view)}. The total is ${rupees(total)}. ${next}`;
}

/** The link stands alone at the end, so that it can be copied and opened. */
export const groupLink = (link: string, language: Language) =>
  ({
    english: `Send this link to your friends. They add their own dishes, checked for their own diet and allergies. When everybody is done, say "place the order". Only you can place it.\n${link}`,
    hinglish: `Yeh link doston ko bhejiye. Woh apni dish khud chunenge, apni diet aur allergy ke hisaab se. Sab ho jaye to boliye "order kar do". Order sirf aap kar sakte hain.\n${link}`,
    hindi: `यह लिंक दोस्तों को भेजिए। वे अपनी डिश ख़ुद चुनेंगे, अपनी डाइट और एलर्जी के हिसाब से। सब हो जाए तो बोलिए "ऑर्डर कर दो"। ऑर्डर सिर्फ़ आप कर सकते हैं।\n${link}`,
  })[language];

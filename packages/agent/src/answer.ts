import type { LanguageModelV4 } from "@ai-sdk/provider";
import {
  hindiToLatin,
  languageOf,
  mentionsUnknownAllergy,
  parseAllergens,
  takeAvoided,
} from "@twiggy/core";
import { advise } from "./actions/advise.ts";
import { cancelOrders } from "./actions/cancel.ts";
import { takeOffer } from "./actions/cart.ts";
import { changeCart } from "./actions/change.ts";
import { preview } from "./actions/checkout.ts";
import { type Work, write } from "./actions/step.ts";
import { askWhatKind, suggest } from "./actions/suggest.ts";
import { leftAfter, talk } from "./actions/talk.ts";
import { tellFacts } from "./actions/tell.ts";
import { shareCart } from "./actions/together.ts";
import { askModel, textOf, type Usage } from "./ask-model.ts";
import type { GenieRequest } from "./genie.ts";
import { dishesInOrder, type OpenQuestion, remember } from "./memory/state.ts";
import { usualOrder } from "./memory/usual.ts";
import { hasNothingToAvoid, isGreeting, whatIsUnclear } from "./policy/clarify.ts";
import { asksToOrder, asksToOrderCart, readConsent } from "./policy/consent.ts";
import { addAvoid, addWishes, hasWish, type MessageLimits, readLimits } from "./policy/limits.ts";
import { platesOffered } from "./policy/offer.ts";
import { asksSomething } from "./policy/speech.ts";
import { takeTalk } from "./policy/topics.ts";
import type { GenieCustomer } from "./prompts/facts.ts";
import * as replies from "./prompts/replies.ts";
import { GREETING } from "./prompts/talk.ts";
import { hasPreview, type Turn } from "./tools/toolbox.ts";
import { answerClearly, answerWithoutModel, pickedDish } from "./without-model.ts";

interface Asking {
  model: LanguageModelV4;
  codeFirst: boolean;
  now: Date;
  giveUp: AbortSignal;
  usage: Usage;
}

/** Everything that is not a yes or a no to a preview. Code goes first, and the model gets the rest. */
export async function answer(
  work: Work,
  open: OpenQuestion | null,
  request: GenieRequest,
  asking: Asking,
): Promise<void> {
  const { text, state, twiggy, writer } = work;
  const said = takeTalk(text);
  if (said.topic && !work.talkedAbout) {
    const rest = leftAfter(said);
    await talk(work, said.topic, { open, isDone: !rest });
    if (!rest) return;
    return answer({ ...work, text: rest, talkedAbout: said.topic }, open, request, asking);
  }
  const { limits, allergyIsUnknown } = noteLimits(work, open, request.customer);
  const [cart, { orders }] = await Promise.all([
    twiggy.call("view_cart", {}),
    twiggy.call("get_past_orders", {}),
  ]);
  // Cancelling is possible only for a short time, so it comes before every question.
  const rest = await cancelOrders(work, { cart, orders }, open);
  if (allergyIsUnknown && !state.open) {
    state.open = { about: "allergy" };
    return write(writer, replies.WHICH_ALLERGY);
  }
  if (!rest) return;
  if (rest !== text) return answer({ ...work, text: rest }, null, request, asking);

  const meansCart = cart.items.length > 0 && asksToOrderCart(text);
  const quantity = open?.about === "offer" && !meansCart && platesOffered(text, open.offer);
  if (quantity) return takeOffer(work, cart, { ...open.offer, quantity });
  if (await shareCart(work, cart)) return;
  if (await advise(work, cart)) return;
  const lastReply = request.history.findLast(({ role }) => role === "assistant");
  // A "yes" that answers no question means the cart, and must not end in "Enjoy your meal!".
  const agrees = readConsent(text) === "yes" && !(lastReply && /\?\s*$/.test(textOf(lastReply)));
  if (cart.items.length > 0 && (asksToOrder(limits.rest) || agrees)) return preview(work);
  const outside = { now: asking.now, weather: request.weather, city: request.customer.city };
  if (await suggest(work, { cart, rest: limits.rest, outside })) return;
  const asked = open?.about === "line" ? open.change : undefined;
  if (await changeCart(work, { cart, rest: limits.rest, asked })) return;

  const language = languageOf(text);
  if (cart.items.length === 0 && isGreeting(text)) {
    write(writer, GREETING[language]);
    return write(writer, replies.QUESTION.vague[language]);
  }

  const { history, customer } = request;
  const unclear = whatIsUnclear(text, {
    earlier: history.filter(({ role }) => role === "user").map(textOf),
    hasLimits: hasWish(limits.wishes) || limits.avoid.diet !== null,
    hasDishes: cart.items.length > 0,
  });
  const usual = usualOrder(orders);
  const isWaiting = open?.about === "preview" && cart.items.length > 0;
  const known = { rest: limits.rest, wishes: limits.wishes, cart, orders, usual, isWaiting };
  if (asking.codeFirst) {
    if (unclear === "vague") return askWhatKind(work, outside);
    if (unclear) return write(writer, replies.QUESTION[unclear][language]);
    if (await answerClearly(work, known)) return;
  }
  state.known = remember(state.known, [
    ...(usual ? dishesInOrder(usual.order) : []),
    ...dishesInOrder(cart),
  ]);
  const turn: Turn = {
    text,
    state,
    wishes: state.wishes,
    cartBefore: cart,
    cart,
    needsPreview: false,
    question: null,
    tell: null,
    topic: null,
    next: null,
    outcome: null,
  };
  const latestOrder = orders[0] ?? null;
  const facts = { history, customer, usual, latestOrder, unclear };
  const spoken = await askModel(work, turn, { ...asking, ...facts });

  if (turn.topic) {
    const goesOn = hasPreview(turn) || turn.question || turn.tell || spoken.question;
    await talk(work, turn.topic, { open, isDone: !goesOn });
    if (!goesOn) return;
  }

  const removed = cart.items.filter(
    ({ dish_id }) => !turn.cart.items.some((item) => item.dish_id === dish_id),
  );
  if (removed.length > 0) write(writer, replies.removed(removed, language));
  const isTold = tellFacts(work, turn, spoken, { cart, orders }) || removed.length > 0;
  if (turn.needsPreview) return preview(work, turn.wishes);
  if (hasPreview(turn)) return write(writer, replies.askToOrder(turn.cart, language));
  if (turn.question) return write(writer, turn.question);

  const hasAnswer = isTold || spoken.isShown || turn.topic !== null;
  if (isWaiting && turn.cart.items.length > 0 && (hasAnswer || spoken.question))
    write(writer, replies.NOT_ORDERED_YET);
  // One question at most, and always at the end.
  const question = spoken.question || (unclear && replies.QUESTION[unclear][language]) || turn.next;
  if (question) write(writer, question);
  else if (hasAnswer) return;
  else if (turn.outcome) write(writer, turn.outcome);
  else if (!spoken.text || pickedDish(text, state) || (work.wantsFood && !asksSomething(text))) {
    // No model answered, or it did nothing about "pizza and dosa" or "I'll take the first one".
    if (asking.codeFirst || !(await answerClearly(work, known)))
      await answerWithoutModel(work, known);
  } else {
    const avoided = parseAllergens([...customer.allergens, ...state.avoid.allergens]);
    // "Add the peanut chikki" from someone who avoids peanut needs the reason, not a new question.
    const namesIt = parseAllergens([text]).known.some((food) => avoided.known.includes(food));
    if (namesIt) write(writer, replies.stillLeavingOut(avoided));
    write(
      writer,
      asksSomething(text) && !namesIt ? replies.ONLY_FACTS : replies.QUESTION.vague[language],
    );
  }
}

/** Keeps what the message rules out, wishes for or takes back, and says it back. */
function noteLimits(
  { text, state, writer }: Work,
  open: OpenQuestion | null,
  customer: GenieCustomer,
): { limits: MessageLimits; allergyIsUnknown: boolean } {
  const wasAsked = open?.about === "allergy";
  // "Mustard" alone answers the question which food to leave out. "Yes" and "order it" do not.
  const isAnswer = wasAsked && readConsent(text) === "neither" && !asksToOrder(text);
  const limits = readLimits(isAnswer ? asAllergy(text) : text);
  const { avoid, wishes } = state;
  state.avoid = addAvoid(avoid, limits);
  state.wishes = addWishes(wishes, limits);

  const isIn = (foods: string[]) => (food: string) => foods.includes(food);
  const news = state.avoid.allergens.filter((food) => !isIn(avoid.allergens)(food));
  if (news.length > 0) write(writer, replies.leavingOut(parseAllergens(news), languageOf(text)));
  const takenBack = avoid.allergens.filter((food) => !isIn(state.avoid.allergens)(food));
  const saved = customer.allergens.filter(
    (food) => limits.allows === "all" || isIn(limits.allows)(food),
  );
  if (takenBack.length + saved.length > 0) write(writer, replies.allowedAgain(takenBack, saved));
  if (limits.forgetsPrice && wishes.max_price) write(writer, replies.NO_PRICE_LIMIT);

  const known = parseAllergens([...customer.allergens, ...state.avoid.allergens]);
  const knowsSome = known.known.length + known.unverified.length > 0;
  const isReminder = limits.isReminder && news.length === 0 && limits.allows !== "all" && knowsSome;
  if (isReminder) write(writer, replies.stillLeavingOut(known));

  const allergyIsUnknown = wasAsked
    ? limits.avoid.allergens.length === 0 && !hasNothingToAvoid(text)
    : mentionsUnknownAllergy(isReminder ? limits.rest : text);
  return { limits, allergyIsUnknown };
}

const asAllergy = (text: string) =>
  takeAvoided(hindiToLatin(text)).avoided.length > 0 ? text : `allergic to ${text}`;

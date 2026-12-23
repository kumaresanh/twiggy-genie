import type { LanguageModelV4 } from "@ai-sdk/provider";
import { hindiToLatin, mentionsUnknownAllergy, parseAllergens, takeAvoided } from "@twiggy/core";
import { cancelOrders } from "./actions/cancel.ts";
import { changeQuantity, takeOffer } from "./actions/cart.ts";
import { preview } from "./actions/checkout.ts";
import { type Work, write } from "./actions/step.ts";
import { tellFacts } from "./actions/tell.ts";
import { askModel, textOf, type Usage } from "./ask-model.ts";
import type { GenieRequest } from "./genie.ts";
import { dishesInOrder, type OpenQuestion, remember } from "./memory/state.ts";
import { usualOrder } from "./memory/usual.ts";
import { hasNothingToAvoid, whatIsUnclear } from "./policy/clarify.ts";
import { asksToOrder, readConsent } from "./policy/consent.ts";
import { addAvoid, addWishes, type MessageLimits, readLimits } from "./policy/limits.ts";
import { acceptsOffer } from "./policy/offer.ts";
import type { GenieCustomer } from "./prompts/facts.ts";
import * as replies from "./prompts/replies.ts";
import type { Turn } from "./tools/toolbox.ts";
import { answerWithoutModel } from "./without-model.ts";

interface Asking {
  model: LanguageModelV4;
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

  if (open?.about === "offer" && acceptsOffer(text, open.offer)) {
    return takeOffer(work, cart, open.offer);
  }
  if (cart.items.length > 0 && asksToOrder(limits.rest)) {
    await preview(work);
    return;
  }
  if (await changeQuantity(work, cart)) return;

  const { history, customer } = request;
  const unclear = whatIsUnclear(text, {
    earlier: history.filter(({ role }) => role === "user").map(textOf),
    hasLimits: Object.keys(limits.wishes).length > 0 || limits.avoid.diet !== null,
    hasDishes: cart.items.length > 0,
  });
  const usual = usualOrder(orders);
  state.known = remember(state.known, [
    ...(usual ? dishesInOrder(usual.order) : []),
    ...dishesInOrder(cart),
  ]);
  const turn: Turn = {
    state,
    wishes: state.wishes,
    cartBefore: cart,
    cart,
    needsPreview: false,
    question: null,
    tell: null,
    outcome: null,
  };
  const latestOrder = orders[0] ?? null;
  const facts = { history, customer, usual, latestOrder, unclear };
  const said = await askModel(work, turn, { ...asking, ...facts });

  const removed = cart.items.filter(
    ({ dish_id }) => !turn.cart.items.some((item) => item.dish_id === dish_id),
  );
  if (removed.length > 0) write(writer, replies.removed(removed));
  const isTold = tellFacts(work, turn, said, { cart, orders });
  if (turn.needsPreview) await preview(work, turn.wishes);
  else if (turn.question) write(writer, turn.question);
  else if (isTold || said.isShown) {
    const isWaiting = open?.about === "preview" && !state.open && turn.cart.items.length > 0;
    if (isWaiting) write(writer, replies.NOT_ORDERED_YET);
  } else if (unclear) write(writer, replies.QUESTION[unclear]);
  else if (turn.outcome) write(writer, turn.outcome);
  else if (said.text) write(writer, replies.ONLY_FACTS);
  else await answerWithoutModel(work, { cart, orders, usual });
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
  if (news.length > 0) write(writer, replies.leavingOut(parseAllergens(news)));
  const takenBack = avoid.allergens.filter((food) => !isIn(state.avoid.allergens)(food));
  const saved = customer.allergens.filter(
    (food) => limits.allows === "all" || isIn(limits.allows)(food),
  );
  if (takenBack.length + saved.length > 0) write(writer, replies.allowedAgain(takenBack, saved));
  if (limits.forgetsPrice && wishes.max_price) write(writer, replies.NO_PRICE_LIMIT);

  const allergyIsUnknown = wasAsked
    ? limits.avoid.allergens.length === 0 && !hasNothingToAvoid(text)
    : mentionsUnknownAllergy(text);
  return { limits, allergyIsUnknown };
}

const asAllergy = (text: string) =>
  takeAvoided(hindiToLatin(text)).avoided.length > 0 ? text : `allergic to ${text}`;

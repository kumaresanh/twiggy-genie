import { CITIES } from "./delivery/cities.ts";
import { RIDER_SPEED_KMH } from "./delivery/eta.ts";
import {
  HIGH_VALUE_RUPEES,
  MAX_QUANTITY,
  REPEAT_WINDOW_MINUTES,
  rupees,
} from "./ordering/pricing.ts";

/**
 * How Twiggy works, once and in plain words. Genie answers with these sentences, and other assistants
 * read them over MCP. The numbers come from the rules themselves, so a text cannot get old alone.
 */
export const GUIDE = {
  payment:
    "Twiggy is a demo, so you pay nothing and no real food arrives. Everything before that works like a real order.",
  fees: "There is no delivery fee, no packing or platform charge, and no tax on top. The total is the menu prices added up, and you see it before you say yes.",
  time: `The time is the cooking time of the slowest dish plus the way to you. The way is worked out from the distance at ${RIDER_SPEED_KMH} km an hour, so traffic is not in it.`,
  second_yes: `Twiggy asks for a second yes when the total is above ${rupees(HIGH_VALUE_RUPEES)} or above your budget, and when you ordered exactly the same in the last ${REPEAT_WINDOW_MINUTES} minutes.`,
  amounts: `There is no minimum order. You can take up to ${MAX_QUANTITY} of one dish, and one order comes from one restaurant.`,
  hours:
    "Twiggy delivers now and cannot plan an order for later. Each restaurant has its own hours, and only open ones take orders.",
  cancelling: "An order can be cancelled until cooking starts.",
  friends:
    "Friends can add their own dishes to one order through a link. Each dish is checked for the friend who eats it, and only the person who shared the link can place the order.",
  allergies:
    "Twiggy compares the labels and the name of each dish with the foods you avoid, and leaves out what matches. When menus have no label for a food, it says so. A menu can miss something, and nobody here sees the kitchen, so please ask the restaurant too.",
  assistants:
    "Assistants that can use an MCP server with a token, such as Claude and Cursor, can order here for you. Open “Connect your assistant” at the bottom of the page. You decide whether it may order, and how much it may spend.",
  data: "Your profile, orders and chats are kept in your account. Friends in a group order see your dishes and your name there, and other customers see nothing. Genie’s AI gets your messages, orders, city, diet, foods to avoid and budget, but not the name, email or address in your account.",
  cities: `Twiggy is in ${CITIES.join(", ")}. You can change your city in your profile.`,
} as const;

/** One page for assistants that connect from outside. */
export const GUIDE_PAGE = [
  "# How Twiggy works",
  ...Object.entries(GUIDE).map(([name, text]) => {
    const title = name.replace("_", " ");
    return `## ${title.charAt(0).toUpperCase()}${title.slice(1)}\n\n${text}`;
  }),
].join("\n\n");

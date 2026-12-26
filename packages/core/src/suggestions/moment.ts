import { hindiToLatin } from "../language/hindi.ts";
import type { Language } from "../language/language.ts";

/** What suits the time of day and the weather. The menus do not say it, so these lists are ours. */

export interface Weather {
  /** In degrees Celsius. */
  temperature: number;
  isRaining: boolean;
}

const MEALS = {
  breakfast: ["Idli Sambar", "Masala Dosa", "Aloo Paratha", "Rava Upma"],
  lunch: ["Veg Thali", "Paneer Butter Masala", "Lemon Rice", "Jeera Rice"],
  snack: ["Vada Pav", "Pani Puri", "Bhel Puri", "Medu Vada", "Sprouts Chaat"],
  dinner: ["Paneer Butter Masala", "Dal Makhani", "Masala Dosa", "Millet Khichdi"],
  night: ["Gulab Jamun", "Chocolate Brownie", "Rasmalai", "Fruit Custard"],
};
const MOODS = {
  rainy: ["Pav Bhaji", "Vada Pav", "Veg Manchurian", "Medu Vada"],
  hot: ["Quinoa Salad", "Bhel Puri", "Lemon Rice", "Sprouts Chaat"],
  cold: ["Dal Makhani", "Aloo Paratha", "Veg Manchurian", "Millet Khichdi"],
  festive: ["Hyderabadi Chicken Biryani", "Paneer Biryani", "Veg Dum Biryani", "Veg Thali"],
  cosy: ["Dal Makhani", "Millet Khichdi", "Butter Chicken", "Paneer Butter Masala"],
};
export type Meal = keyof typeof MEALS;
export type Mood = keyof typeof MOODS;

export interface Moment {
  meal: Meal;
  mood: Mood | null;
}

const HOT_FROM = 32;
const COLD_UP_TO = 18;

/** All six cities share one time zone. */
const hourInIndia = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  hourCycle: "h23",
  hour: "numeric",
});

function mealAt(now: Date): Meal {
  const hour = Number(hourInIndia.format(now));
  if (hour < 5 || hour >= 22) return "night";
  if (hour < 11) return "breakfast";
  if (hour < 16) return "lunch";
  return hour < 19 ? "snack" : "dinner";
}

function moodIn({ temperature, isRaining }: Weather): Mood | null {
  if (isRaining) return "rainy";
  if (temperature >= HOT_FROM) return "hot";
  return temperature <= COLD_UP_TO ? "cold" : null;
}

export const momentAt = (now: Date, weather: Weather | null): Moment => ({
  meal: mealAt(now),
  mood: weather && moodIn(weather),
});

/** The best idea first. Nobody wants pav bhaji for breakfast, not even in the rain. */
export const dishesFor = ({ meal, mood }: Moment): string[] => [
  ...new Set([...(mood && meal !== "breakfast" ? MOODS[mood] : []), ...MEALS[meal]]),
];

const HOURS: Record<Meal, Record<Language, string>> = {
  breakfast: { english: "morning", hinglish: "subah", hindi: "सुबह" },
  lunch: { english: "afternoon", hinglish: "dopahar", hindi: "दोपहर" },
  snack: { english: "evening", hinglish: "shaam", hindi: "शाम" },
  dinner: { english: "evening", hinglish: "shaam", hindi: "शाम" },
  night: { english: "late night", hinglish: "raat", hindi: "रात" },
};
const WEATHERS: Record<Mood, Record<Language, string>> = {
  rainy: { english: "rainy ", hinglish: "baarish wali ", hindi: "बारिश वाली " },
  hot: { english: "hot ", hinglish: "garam ", hindi: "गरम " },
  cold: { english: "cold ", hinglish: "thandi ", hindi: "ठंडी " },
  festive: { english: "festive ", hinglish: "khaas ", hindi: "ख़ास " },
  cosy: { english: "cosy ", hinglish: "sukoon wali ", hindi: "सुकून वाली " },
};
/** "rainy evening", in the language of the reply. */
export const momentIn = ({ meal, mood }: Moment, language: Language) =>
  `${mood ? WEATHERS[mood][language] : ""}${HOURS[meal][language]}`;

const SAYS_MOOD: [Mood, RegExp][] = [
  ["rainy", /\b(?:rain\w*|monsoon|baa?rish)\b/gi],
  ["hot", /\b(?:summer|garmi|(?:hot|sunny)\s+(?:day|weather|afternoon|evening|outside))\b/gi],
  ["cold", /\b(?:winter|chilly|thand[ai]?|sardi|cold(?:\s+(?:day|weather|outside))?)\b/gi],
  ["festive", /\b(?:birthday|party|celebrat\w*|anniversary|hosting)\b/gi],
  [
    "cosy",
    /\b(?:comfort(?:ing)?|co[sz]y|homely|home-?\s?style|ghar\s*(?:ka|jaisa|wala)|homemade)\b/gi,
  ],
];
const SAYS_MEAL: [Meal, RegExp][] = [
  ["breakfast", /\b(?:breakfast|nashta|naashta)\b/gi],
  ["lunch", /\blunch\b/gi],
  ["snack", /\b(?:snacks?|tea\s*time|chai\s+ke\s+saath)\b/gi],
  ["dinner", /\b(?:dinner|tonight)\b/gi],
  ["night", /\b(?:midnight|late\s+night)\b/gi],
];
const ABOUT_WEATHER = /\b(?:weather|mausam)\b/gi;
/** "Baarish ho rahi hai", "bahut garmi hai", "it is raining outside". */
const AROUND_IT = /\b(?:ho\s+rah[aei]|rah[aei]|bahut|itn[aei]|outside|bahar|food|meals?)\b/gi;

/**
 * "Something for a rainy evening" says more than the clock and the forecast. `rest` is the message
 * without these words, and `isNamed` tells whether there were any.
 */
export function readMoment(text: string, now: Moment) {
  let rest = hindiToLatin(text).replace(ABOUT_WEATHER, " ");
  let isNamed = rest !== hindiToLatin(text);
  const pick = <Name>(words: [Name, RegExp][]): Name | undefined => {
    const found = words.find(([, pattern]) => rest.search(pattern) >= 0);
    if (!found) return undefined;
    // "Bahut garmi hai, kuch thanda": one wish, although it has two of these words.
    for (const [, pattern] of words) rest = rest.replace(pattern, " ");
    isNamed = true;
    return found[0];
  };
  const mood = pick(SAYS_MOOD);
  const meal = pick(SAYS_MEAL);
  // Who asks for lunch wants lunch, whatever the weather is.
  const moment: Moment = { meal: meal ?? now.meal, mood: mood ?? (meal ? null : now.mood) };
  if (isNamed) rest = rest.replace(AROUND_IT, " ");
  return { moment, rest, isNamed, namesMeal: meal !== undefined };
}

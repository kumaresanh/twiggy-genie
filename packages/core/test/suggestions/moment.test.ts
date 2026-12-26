import { expect, test } from "vitest";
import { dishesFor, momentAt, readMoment } from "../../src/suggestions/moment.ts";
import { dishes } from "../dataset.ts";

const at = (india: string) => new Date(`2026-07-10T${india}:00+05:30`);

test.each([
  ["04:59", "night"],
  ["05:00", "breakfast"],
  ["11:00", "lunch"],
  ["16:00", "snack"],
  ["19:00", "dinner"],
  ["22:00", "night"],
])("%s in India is time for %s", (time, meal) => {
  expect(momentAt(at(time), null)).toEqual({ meal, mood: null });
});

test.each([
  [{ temperature: 35, isRaining: true }, "rainy"],
  [{ temperature: 32, isRaining: false }, "hot"],
  [{ temperature: 18, isRaining: false }, "cold"],
  [{ temperature: 25, isRaining: false }, null],
])("%j feels %s", (weather, mood) => {
  expect(momentAt(at("20:00"), weather).mood).toBe(mood);
});

test("rain changes the idea for dinner but not for breakfast", () => {
  expect(dishesFor({ meal: "dinner", mood: "rainy" })[0]).toBe("Pav Bhaji");
  expect(dishesFor({ meal: "breakfast", mood: "rainy" })[0]).toBe("Idli Sambar");
});

const now = { meal: "dinner", mood: "hot" } as const;
test.each([
  ["it is raining, what should I eat?", { meal: "dinner", mood: "rainy" }, true],
  ["suggest something for breakfast", { meal: "breakfast", mood: null }, true],
  ["baarish mein kya khaun", { meal: "dinner", mood: "rainy" }, true],
  ["ghar ka khana", { meal: "dinner", mood: "cosy" }, true],
  ["surprise me", now, false],
])("%j means %j", (text, moment, isNamed) => {
  expect(readMoment(text, now)).toMatchObject({ moment, isNamed });
});

test("every idea is on a menu", () => {
  const names = dishes.map(({ name }) => name);
  for (const meal of ["breakfast", "lunch", "snack", "dinner", "night"] as const) {
    for (const mood of ["rainy", "hot", "cold", "festive", "cosy"] as const) {
      for (const idea of dishesFor({ meal, mood })) {
        expect(names.some((name) => name.startsWith(idea))).toBe(true);
      }
    }
  }
});

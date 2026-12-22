import { describe, expect, test } from "vitest";
import { type Diet, fitsDiet, parseDiet, stricterDiet } from "../../src/index.ts";

const veg = { veg_type: "veg", jain_friendly: false } as const;
const jain = { veg_type: "veg", jain_friendly: true } as const;
const egg = { veg_type: "egg", jain_friendly: false } as const;
const meat = { veg_type: "nonveg", jain_friendly: false } as const;

describe("fitsDiet", () => {
  test.each<[Diet, boolean[]]>([
    ["jain", [true, false, false, false]],
    ["veg", [true, true, false, false]],
    ["eggetarian", [true, true, true, false]],
    ["nonveg", [true, true, true, true]],
  ])("%s", (diet, expected) => {
    expect([jain, veg, egg, meat].map((dish) => fitsDiet(dish, diet))).toEqual(expected);
  });

  test("a mislabelled Jain dish with egg is still refused", () => {
    expect(fitsDiet({ veg_type: "egg", jain_friendly: true }, "jain")).toBe(false);
  });
});

test("parseDiet accepts common spellings and rejects the rest", () => {
  expect(["Veg", "vegetarian", "Non-Veg", "non vegetarian", "JAIN", "keto"].map(parseDiet)).toEqual(
    ["veg", "veg", "nonveg", "nonveg", "jain", null],
  );
});

test("stricterDiet never loosens a diet", () => {
  expect(stricterDiet("veg", "nonveg")).toBe("veg");
  expect(stricterDiet("nonveg", "jain")).toBe("jain");
  expect(stricterDiet("eggetarian", "eggetarian")).toBe("eggetarian");
});

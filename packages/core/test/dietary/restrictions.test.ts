import { expect, test } from "vitest";
import {
  ALLERGENS,
  allergensIn,
  DIETS,
  parseAllergens,
  restrictionProblem,
} from "../../src/index.ts";
import { dishes } from "../dataset.ts";

const pavBhaji = {
  name: "Pav Bhaji",
  veg_type: "veg",
  jain_friendly: false,
  allergens: ["dairy", "gluten"],
} as const;
const dish = { ...pavBhaji, allergens: [...pavBhaji.allergens] };

test("explains which allergen blocks a dish", () => {
  const problem = restrictionProblem(dish, { diet: "veg", allergens: parseAllergens(["milk"]) });
  expect(problem).toMatchObject({
    code: "ALLERGEN_BLOCKED",
    message: "Pav Bhaji contains dairy.",
  });
});

test("blocks a dish that breaks the diet", () => {
  const problem = restrictionProblem(dish, { diet: "jain", allergens: parseAllergens([]) });
  expect(problem?.code).toBe("DIET_BLOCKED");
});

test("an unrecognised allergen is matched against the dish name", () => {
  const allergens = parseAllergens(["bhaji"]);
  expect(restrictionProblem(dish, { diet: "veg", allergens })?.code).toBe("ALLERGEN_BLOCKED");
});

test.each([
  ["Rogan Josh", "mutton"],
  ["Egg Biryani", "rice"],
  ["Grilled Chicken Bowl", "chicken"],
  ["Pav Bhaji", "constructor"],
])("%s and a person who avoids %s", (name, food) => {
  const allergens = parseAllergens([food]);
  const problem = restrictionProblem({ ...dish, name }, { diet: "nonveg", allergens });
  expect(problem?.message ?? null).toBe(
    food === "constructor" ? null : `${name} contains ${food}.`,
  );
});

test("no dish gets past any diet and allergen combination it breaks", () => {
  const unsafe: string[] = [];
  let allowed = 0;
  for (const diet of DIETS) {
    for (const allergen of ALLERGENS) {
      const restrictions = { diet, allergens: { known: [allergen], unverified: [] } };
      for (const item of dishes) {
        if (restrictionProblem(item, restrictions)) continue;
        allowed += 1;
        // Written out separately from the code under test on purpose.
        const dietOk =
          diet === "nonveg" ||
          item.veg_type === "veg" ||
          (diet === "eggetarian" && item.veg_type === "egg");
        const jainOk = diet !== "jain" || item.jain_friendly;
        const labelled = (item.allergens as string[]).includes(allergen);
        const fishy = allergen === "fish" && /fish/i.test(item.name);
        if (!dietOk || !jainOk || labelled || fishy) unsafe.push(`${item.id} ${diet} ${allergen}`);
      }
    }
  }
  expect(unsafe).toEqual([]);
  expect(allowed).toBeGreaterThan(0);
});

test("a dish without the allergen is not blocked by mistake", () => {
  const safe = dishes.filter((item) => item.veg_type === "veg" && allergensIn(item).size === 0);
  const restrictions = { diet: "veg", allergens: parseAllergens([...ALLERGENS]) } as const;
  expect(safe.length).toBeGreaterThan(0);
  expect(safe.filter((item) => restrictionProblem(item, restrictions))).toEqual([]);
});

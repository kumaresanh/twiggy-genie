import type { Diet, ProfileInput } from "@twiggy/core";
export const diets: Record<Diet, string> = {
  nonveg: "Everything",
  eggetarian: "Vegetarian and egg",
  veg: "Vegetarian",
  jain: "Jain",
};
export const spice = ["Not spicy", "Very mild", "Mild", "Medium", "Spicy", "Very spicy"];

export function describe(person: Pick<ProfileInput, "diet" | "allergens"> | null) {
  if (!person) return "No limits set";
  const avoid = person.allergens.join(", ").replaceAll("_", " ");
  return (
    [person.diet !== "nonveg" && diets[person.diet], avoid && `no ${avoid}`]
      .filter(Boolean)
      .join(", ") || "No limits set"
  );
}

export function price(amount: number) {
  return `₹${amount.toLocaleString("en-IN")}`;
}

export function baseName(name: string) {
  return name.split(" (")[0] ?? name;
}

/** The rest of the name: "Coastal, Special" for "Veg Thali (Coastal) (Special)". */
export function versionOf(name: string) {
  const [, ...labels] = name.split(" (");
  return labels.map((label) => label.replace(")", "")).join(", ") || "Standard";
}

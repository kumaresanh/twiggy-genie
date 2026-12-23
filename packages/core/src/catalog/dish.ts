/** Only portion labels vary. Parentheses can also be part of the name, as in Veg Thali (Coastal). */
export function dishFamily(name: string): string {
  return name.replace(/ \((?:Regular|Large|Combo|Special)\)$/, "");
}

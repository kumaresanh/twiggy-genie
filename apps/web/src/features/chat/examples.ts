const hourInIndia = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  hourCycle: "h23",
  hour: "numeric",
});

/** Four things to say to Genie. The first one fits the time of day in India. */
export function examples(now: Date): string[] {
  const hour = Number(hourInIndia.format(now));
  const meal =
    hour >= 5 && hour < 11
      ? "Idli for breakfast"
      : hour >= 11 && hour < 16
        ? "A thali for lunch"
        : hour >= 16 && hour < 21
          ? "Dosa for dinner"
          : "A dessert under ₹200";
  return [meal, "Something spicy under ₹300", "Kam teekha noodles", "My usual"];
}

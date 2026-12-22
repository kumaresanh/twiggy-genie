export const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"] as const;

export type City = (typeof CITIES)[number];

export interface Coordinates {
  lat: number;
  lng: number;
}

/** Delivery point for a user who has given a city but no address yet. */
export const CITY_CENTRES: Record<City, Coordinates> = {
  Bengaluru: { lat: 12.9716, lng: 77.5946 },
  Mumbai: { lat: 19.076, lng: 72.8777 },
  Delhi: { lat: 28.6139, lng: 77.209 },
  Hyderabad: { lat: 17.385, lng: 78.4867 },
  Chennai: { lat: 13.0827, lng: 80.2707 },
  Pune: { lat: 18.5204, lng: 73.8567 },
};

const ALIASES = new Map<string, City>([
  ["bangalore", "Bengaluru"],
  ["bombay", "Mumbai"],
  ["new delhi", "Delhi"],
  ["madras", "Chennai"],
  ["poona", "Pune"],
]);

export function parseCity(input: string): City | null {
  const name = input.trim().toLowerCase();
  return CITIES.find((city) => city.toLowerCase() === name) ?? ALIASES.get(name) ?? null;
}

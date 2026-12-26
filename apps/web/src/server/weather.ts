import { CITY_CENTRES, type City, momentAt, type Weather } from "@twiggy/core";
import { z } from "zod";

/**
 * Open-Meteo needs no key. It gets the centre of a city and nothing about the user. Its data is
 * under CC BY 4.0, so the pages name it.
 */
const FORECAST = "https://api.open-meteo.com/v1/forecast";
const HALF_AN_HOUR = 30 * 60;
const LONGEST_WAIT_MS = 1_500;

const forecast = z.object({
  current: z.object({ temperature_2m: z.number(), precipitation: z.number() }),
});

/** Null when the service is slow or away. An idea for dinner must never hold up a dinner. */
export async function weatherIn(city: City): Promise<Weather | null> {
  const { lat, lng } = CITY_CENTRES[city];
  const query = `latitude=${lat}&longitude=${lng}&current=temperature_2m,precipitation`;
  try {
    const response = await fetch(`${FORECAST}?${query}`, {
      next: { revalidate: HALF_AN_HOUR },
      signal: AbortSignal.timeout(LONGEST_WAIT_MS),
    });
    const { current } = forecast.parse(await response.json());
    return { temperature: current.temperature_2m, isRaining: current.precipitation > 0 };
  } catch {
    return null;
  }
}

export const momentOf = async (city: City) => momentAt(new Date(), await weatherIn(city));

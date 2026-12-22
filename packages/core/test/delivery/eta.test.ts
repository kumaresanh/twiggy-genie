import { expect, test } from "vitest";
import {
  CITIES,
  CITY_CENTRES,
  deliveryEtaMinutes,
  distanceKm,
  isDeliverable,
  parseCity,
  travelMinutes,
} from "../../src/index.ts";
import { restaurants } from "../dataset.ts";

test("distance matches a known pair of cities", () => {
  const km = distanceKm(CITY_CENTRES.Mumbai, CITY_CENTRES.Pune);
  expect(km).toBeGreaterThan(115);
  expect(km).toBeLessThan(125);
});

test("ETA is the slowest dish plus travel", () => {
  const address = CITY_CENTRES.Delhi;
  const restaurant = { lat: address.lat + 0.045, lng: address.lng }; // about 5 km away
  expect(travelMinutes(restaurant, address)).toBe(16);
  expect(deliveryEtaMinutes([10, 25, 15], restaurant, address)).toBe(41);
  expect(deliveryEtaMinutes([10], address, address)).toBe(10);
});

test("every restaurant delivers inside its own city and nowhere else", () => {
  for (const restaurant of restaurants) {
    const reachable = CITIES.filter((city) => isDeliverable(restaurant, CITY_CENTRES[city]));
    expect(reachable).toEqual([restaurant.city]);
  }
});

test("parseCity accepts old names and rejects unknown cities", () => {
  expect(["bengaluru", " Bangalore ", "Bombay", "Kochi", "constructor"].map(parseCity)).toEqual([
    // Unknown names give null, even names of built-in object properties.
    "Bengaluru",
    "Bengaluru",
    "Mumbai",
    null,
    null,
  ]);
});

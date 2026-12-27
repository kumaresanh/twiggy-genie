import type { Coordinates } from "./cities.ts";

const EARTH_DIAMETER_KM = 12_742;
/** Roads are longer than the straight line between two points. */
const ROAD_FACTOR = 1.3;
export const RIDER_SPEED_KMH = 25;
/** Large enough to cross any of our cities, far too small to reach another one. */
const MAX_DELIVERY_KM = 30;

/** Straight-line distance (haversine). */
export function distanceKm(from: Coordinates, to: Coordinates): number {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const latitudeTerm = Math.sin(radians(to.lat - from.lat) / 2) ** 2;
  const longitudeTerm = Math.sin(radians(to.lng - from.lng) / 2) ** 2;
  const h = latitudeTerm + Math.cos(radians(from.lat)) * Math.cos(radians(to.lat)) * longitudeTerm;
  return EARTH_DIAMETER_KM * Math.asin(Math.sqrt(h));
}

export function travelMinutes(from: Coordinates, to: Coordinates): number {
  return Math.ceil(((distanceKm(from, to) * ROAD_FACTOR) / RIDER_SPEED_KMH) * 60);
}

/** Dishes are cooked side by side, so the slowest one decides the prep time. */
export function deliveryEtaMinutes(
  prepMinutes: readonly number[],
  restaurant: Coordinates,
  address: Coordinates,
): number {
  return Math.max(0, ...prepMinutes) + travelMinutes(restaurant, address);
}

export function isDeliverable(restaurant: Coordinates, address: Coordinates): boolean {
  return distanceKm(restaurant, address) <= MAX_DELIVERY_KM;
}

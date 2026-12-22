import { readFileSync } from "node:fs";
import { z } from "zod";
import { dishSchema, restaurantSchema } from "../src/index.ts";

function load(file: string): unknown {
  const url = new URL(`../../../data/twiggy_genie_v1/${file}`, import.meta.url);
  return JSON.parse(readFileSync(url, "utf8"));
}

export const restaurants = z.array(restaurantSchema).parse(load("restaurants.json"));
export const dishes = z.array(dishSchema).parse(load("dishes.json"));

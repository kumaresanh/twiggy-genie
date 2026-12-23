import type { Dish, Restaurant } from "@twiggy/core";
import { boolean, doublePrecision, index, integer, pgTable, text } from "drizzle-orm/pg-core";

export const restaurants = pgTable("restaurants", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  city: text("city").$type<Restaurant["city"]>().notNull(),
  cuisine: text("cuisine").notNull(),
  /** Raw and untrusted. It is cleaned when the catalogue is loaded. */
  description: text("description").notNull(),
  lat: doublePrecision("lat").notNull(),
  lng: doublePrecision("lng").notNull(),
  rating: doublePrecision("rating").notNull(),
  open_hours: text("open_hours").notNull(),
  is_open: boolean("is_open").notNull(),
  price_band: integer("price_band").notNull(),
});

export const dishes = pgTable(
  "dishes",
  {
    id: text("id").primaryKey(),
    restaurant_id: text("restaurant_id")
      .notNull()
      .references(() => restaurants.id),
    name: text("name").notNull(),
    veg_type: text("veg_type").$type<Dish["veg_type"]>().notNull(),
    jain_friendly: boolean("jain_friendly").notNull(),
    spice_level: integer("spice_level").notNull(),
    allergens: text("allergens").array().$type<Dish["allergens"]>().notNull(),
    price: integer("price").notNull(),
    prep_minutes: integer("prep_minutes").notNull(),
    rating: doublePrecision("rating").notNull(),
  },
  (table) => [index("dishes_restaurant_idx").on(table.restaurant_id)],
);

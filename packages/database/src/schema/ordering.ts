import type { Approval, City, Diet } from "@twiggy/core";
import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import { accessTokens, userReference } from "./auth.ts";
import { dishes, restaurants } from "./catalog.ts";

export const profiles = pgTable("profiles", {
  userId: userReference().primaryKey(),
  diet: text("diet").$type<Diet>().notNull(),
  /** The user's own words. They are interpreted by @twiggy/core. */
  allergens: text("allergens").array().notNull(),
  city: text("city").$type<City>().notNull(),
  address: text("address"),
  lat: doublePrecision("lat").notNull(),
  lng: doublePrecision("lng").notNull(),
  budget: integer("budget"),
});

/** One cart per user. `version` changes on every edit, which voids earlier previews. */
export const carts = pgTable("carts", {
  id: text("id").primaryKey(),
  userId: userReference().unique(),
  restaurantId: text("restaurant_id").references(() => restaurants.id),
  version: integer("version").notNull().default(0),
  /** The secret in the link of a group order. Who has the link can join. */
  shareId: text("share_id").unique(),
  /** Set in a friend's cart: its dishes belong to the order of this cart. */
  hostCartId: text("host_cart_id").references((): AnyPgColumn => carts.id, {
    onDelete: "set null",
  }),
  /** The name a friend chose for the group. */
  nickname: text("nickname"),
});

const dishReference = () =>
  text("dish_id")
    .notNull()
    .references(() => dishes.id);

export const cartItems = pgTable(
  "cart_items",
  {
    cartId: text("cart_id")
      .notNull()
      .references(() => carts.id, { onDelete: "cascade" }),
    dishId: dishReference(),
    quantity: integer("quantity").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.cartId, table.dishId] }),
    check("cart_items_quantity_positive", sql`${table.quantity} > 0`),
  ],
);

export const orderConfirmations = pgTable("order_confirmations", {
  id: text("id").primaryKey(),
  userId: userReference(),
  cartId: text("cart_id")
    .notNull()
    .references(() => carts.id, { onDelete: "cascade" }),
  cartVersion: integer("cart_version").notNull(),
  total: integer("total").notNull(),
  address: text("address").notNull(),
  // Confirmations issued before locations were recorded have neither coordinate.
  lat: doublePrecision("lat"),
  lng: doublePrecision("lng"),
  /** Limits for this order on top of the profile. They are checked again when it is placed. */
  diet: text("diet").$type<Diet>(),
  allergens: text("allergens").array(),
  isSecondAsk: boolean("is_second_ask").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
});

export const orders = pgTable(
  "orders",
  {
    id: text("id").primaryKey(),
    userId: userReference(),
    restaurantId: text("restaurant_id")
      .notNull()
      .references(() => restaurants.id),
    /** Unique, so the database itself refuses a second order for one confirmation. */
    confirmationId: text("confirmation_id")
      .notNull()
      .unique()
      .references(() => orderConfirmations.id),
    total: integer("total").notNull(),
    address: text("address").notNull(),
    etaMinutes: integer("eta_minutes").notNull(),
    placedAt: timestamp("placed_at", { withTimezone: true }).notNull(),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    /** The link of the group that ordered this, so that friends can follow it. */
    shareId: text("share_id").unique(),
    /** Who passed on the yes. Null in orders from before this was kept. */
    approvedVia: text("approved_via").$type<Approval["via"]>(),
    askedTwiceBecause: text("asked_twice_because").array().$type<Approval["asked_twice_because"]>(),
    /** The name of the token stays with the order when the token is gone. */
    assistant: text("assistant"),
    accessTokenId: text("access_token_id").references(() => accessTokens.id, {
      onDelete: "set null",
    }),
  },
  (table) => [index("orders_user_placed_idx").on(table.userId, table.placedAt)],
);

/** Who pays what in a group order. */
export const orderShares = pgTable(
  "order_shares",
  {
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    userId: userReference(),
    name: text("name").notNull(),
    total: integer("total").notNull(),
  },
  (table) => [primaryKey({ columns: [table.orderId, table.userId] })],
);

/** Name and price are copied so past orders never change with the menu. */
export const orderItems = pgTable(
  "order_items",
  {
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    dishId: dishReference(),
    name: text("name").notNull(),
    price: integer("price").notNull(),
    quantity: integer("quantity").notNull(),
  },
  (table) => [primaryKey({ columns: [table.orderId, table.dishId] })],
);
